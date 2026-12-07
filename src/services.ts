import {
  buildFlightAffiliateLinks,
  buildHotelAffiliateLinks,
  type AffiliateBookingLinks,
} from "./affiliate.js";
import {
  GLOBAL_AIRPORTS,
  getAirportByIata,
  haversineDistanceKm,
  kmToMiles,
  resolveAirports,
  type AirportMatch,
} from "./airports.js";
import type { AffiliateConfig, UpstreamConfig } from "./config.js";
import {
  computeSha256Attestation,
  type AirportResolveRequest,
  type CabinClass,
  type CheapestDatesRequest,
  type FlightDealScoreRequest,
  type FlightSearchRequest,
  type HotelDealsRequest,
  type Sha256Attestation,
} from "./schemas.js";

export class UpstreamDataUnavailableError extends Error {
  public readonly code = "UPSTREAM_DATA_UNAVAILABLE";
  public readonly providersAttempted: string[];

  constructor(message: string, providersAttempted: string[] = []) {
    super(message);
    this.name = "UpstreamDataUnavailableError";
    this.providersAttempted = providersAttempted;
  }
}

export class UnknownAirportError extends Error {
  public readonly code = "UNKNOWN_AIRPORT_IATA";
  public readonly missingIata: string[];

  constructor(missingIata: string[]) {
    super(`Unknown IATA airport code(s): ${missingIata.join(", ")}. Resolve valid codes via POST /api/v1/airport-resolve.`);
    this.name = "UnknownAirportError";
    this.missingIata = missingIata;
  }
}

export type DealGrade = "STEAL" | "GREAT_DEAL" | "FAIR" | "OVERPRICED";

export interface ServiceDeps {
  affiliate: AffiliateConfig;
  upstream: UpstreamConfig;
  fetchImpl?: typeof fetch;
}

// ---------------------------------------------------------------------------
// In-Memory Amadeus OAuth2 Token Cache
// ---------------------------------------------------------------------------
interface CachedAmadeusToken {
  accessToken: string;
  expiresAtMs: number;
  env: "test" | "production";
  clientId: string;
}

let cachedAmadeusToken: CachedAmadeusToken | null = null;

export function clearAmadeusTokenCache(): void {
  cachedAmadeusToken = null;
}

function getAmadeusBaseUrl(env: "test" | "production"): string {
  return env === "production" ? "https://api.amadeus.com" : "https://test.api.amadeus.com";
}

async function getAmadeusAccessToken(
  upstream: UpstreamConfig,
  fetchImpl: typeof fetch
): Promise<string | null> {
  if (!upstream.amadeusClientId || !upstream.amadeusClientSecret) {
    return null;
  }

  const now = Date.now();
  if (
    cachedAmadeusToken &&
    cachedAmadeusToken.env === upstream.amadeusEnv &&
    cachedAmadeusToken.clientId === upstream.amadeusClientId &&
    cachedAmadeusToken.expiresAtMs > now + 30_000
  ) {
    return cachedAmadeusToken.accessToken;
  }

  const baseUrl = getAmadeusBaseUrl(upstream.amadeusEnv);
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: upstream.amadeusClientId,
    client_secret: upstream.amadeusClientSecret,
  });

  const res = await fetchImpl(`${baseUrl}/v1/security/oauth2/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) {
    return null;
  }

  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    return null;
  }

  const expiresInSec = typeof data.expires_in === "number" && data.expires_in > 60 ? data.expires_in : 1700;
  cachedAmadeusToken = {
    accessToken: data.access_token,
    expiresAtMs: now + expiresInSec * 1000,
    env: upstream.amadeusEnv,
    clientId: upstream.amadeusClientId,
  };
  return data.access_token;
}

// ---------------------------------------------------------------------------
// Core Deal Scoring Math (100% deterministic, zero API keys)
// ---------------------------------------------------------------------------
const CABIN_MULTIPLIER: Record<CabinClass, number> = {
  economy: 1.0,
  premium_economy: 1.65,
  business: 3.1,
  first: 5.2,
};

export interface DealScoreComputation {
  distanceKm: number;
  distanceMiles: number;
  effectiveFlownMiles: number;
  centsPerMile: number;
  expectedFairPriceUsd: number;
  estimatedSavingsUsd: number;
  savingsPercent: number;
  dealGrade: DealGrade;
  dealScore: number; // 0-100 (higher = better deal)
}

export function computeFlightDealMetrics(params: {
  distanceKm: number;
  priceUsd: number;
  roundTrip: boolean;
  stops: number;
  cabin: CabinClass;
}): DealScoreComputation {
  const distanceMiles = kmToMiles(params.distanceKm);
  const legMultiplier = params.roundTrip ? 2 : 1;
  const effectiveFlownMiles = Math.max(100, Number((distanceMiles * legMultiplier).toFixed(2)));

  // Fair-price benchmark curve:
  // Short-haul (<800 mi) has higher base airport taxes/fees per mile; long-haul tapers to ~$0.11/mi.
  const baseCpmUsd =
    distanceMiles < 600
      ? 0.22
      : distanceMiles < 1500
        ? 0.165
        : distanceMiles < 3500
          ? 0.135
          : 0.115;

  const baseAirportFeesUsd = (distanceMiles < 800 ? 45 : 75) * legMultiplier;
  const cabinMult = CABIN_MULTIPLIER[params.cabin];
  // Nonstop carries a slight convenience premium; 1+ stops trade lower fair benchmark
  const stopsMultiplier = params.stops === 0 ? 1.08 : params.stops === 1 ? 0.94 : 0.85;

  const expectedFairPriceUsd = Number(
    ((effectiveFlownMiles * baseCpmUsd + baseAirportFeesUsd) * cabinMult * stopsMultiplier).toFixed(2)
  );

  const centsPerMile = Number(((params.priceUsd * 100) / effectiveFlownMiles).toFixed(2));
  const priceRatio = params.priceUsd / Math.max(1, expectedFairPriceUsd);
  const estimatedSavingsUsd = Number((expectedFairPriceUsd - params.priceUsd).toFixed(2));
  const savingsPercent = Number((((expectedFairPriceUsd - params.priceUsd) / Math.max(1, expectedFairPriceUsd)) * 100).toFixed(1));

  let dealGrade: DealGrade;
  if (priceRatio <= 0.65) {
    dealGrade = "STEAL";
  } else if (priceRatio <= 0.88) {
    dealGrade = "GREAT_DEAL";
  } else if (priceRatio <= 1.15) {
    dealGrade = "FAIR";
  } else {
    dealGrade = "OVERPRICED";
  }

  // Deterministic 0-100 score (100 = extraordinary steal, 50 = fair market, 0 = severely overpriced)
  const rawScore = Math.round(100 - Math.max(0, priceRatio - 0.35) * 62);
  const dealScore = Math.max(1, Math.min(100, rawScore));

  return {
    distanceKm: params.distanceKm,
    distanceMiles,
    effectiveFlownMiles,
    centsPerMile,
    expectedFairPriceUsd,
    estimatedSavingsUsd,
    savingsPercent,
    dealGrade,
    dealScore,
  };
}

// ---------------------------------------------------------------------------
// 1. POST /api/v1/airport-resolve ($0.001, 24h cache, zero API keys)
// ---------------------------------------------------------------------------
export interface AirportResolveResponse {
  schemaVersion: "1.0.0";
  endpoint: "airport-resolve";
  query: string;
  datasetSize: number;
  count: number;
  matches: AirportMatch[];
  attestation: Sha256Attestation;
}

export function runAirportResolve(input: AirportResolveRequest): AirportResolveResponse {
  const matches = resolveAirports(input.query, input.limit);
  const body = {
    schemaVersion: "1.0.0" as const,
    endpoint: "airport-resolve" as const,
    query: input.query,
    datasetSize: GLOBAL_AIRPORTS.length,
    count: matches.length,
    matches,
  };
  return {
    ...body,
    attestation: computeSha256Attestation(body),
  };
}

// ---------------------------------------------------------------------------
// 2. POST /api/v1/flight-deal-score ($0.005, 15m cache, zero API keys)
// ---------------------------------------------------------------------------
export interface FlightDealScoreResponse {
  schemaVersion: "1.0.0";
  endpoint: "flight-deal-score";
  route: {
    origin: { iata: string; city: string; country: string; lat: number; lon: number };
    destination: { iata: string; city: string; country: string; lat: number; lon: number };
    roundTrip: boolean;
    stops: number;
    cabin: CabinClass;
  };
  quotedPriceUsd: number;
  analysis: DealScoreComputation;
  bookingLinks: AffiliateBookingLinks;
  attestation: Sha256Attestation;
}

export function runFlightDealScore(
  input: FlightDealScoreRequest,
  affiliate: AffiliateConfig
): FlightDealScoreResponse {
  const originAirport = getAirportByIata(input.origin);
  const destAirport = getAirportByIata(input.destination);
  const missing: string[] = [];
  if (!originAirport) missing.push(input.origin);
  if (!destAirport) missing.push(input.destination);
  if (missing.length > 0) {
    throw new UnknownAirportError(missing);
  }

  const distanceKm = haversineDistanceKm(originAirport!, destAirport!);
  const analysis = computeFlightDealMetrics({
    distanceKm,
    priceUsd: input.priceUsd,
    roundTrip: input.roundTrip,
    stops: input.stops,
    cabin: input.cabin,
  });

  const bookingLinks = buildFlightAffiliateLinks(
    {
      origin: originAirport!.iata,
      destination: destAirport!.iata,
      referrerWallet: input.referrerWallet,
    },
    affiliate
  );

  const body = {
    schemaVersion: "1.0.0" as const,
    endpoint: "flight-deal-score" as const,
    route: {
      origin: {
        iata: originAirport!.iata,
        city: originAirport!.city,
        country: originAirport!.country,
        lat: originAirport!.lat,
        lon: originAirport!.lon,
      },
      destination: {
        iata: destAirport!.iata,
        city: destAirport!.city,
        country: destAirport!.country,
        lat: destAirport!.lat,
        lon: destAirport!.lon,
      },
      roundTrip: input.roundTrip,
      stops: input.stops,
      cabin: input.cabin,
    },
    quotedPriceUsd: input.priceUsd,
    analysis,
    bookingLinks,
  };

  return {
    ...body,
    attestation: computeSha256Attestation(body),
  };
}

// ---------------------------------------------------------------------------
// 3. POST /api/v1/cheapest-dates ($0.010, 15m cache, Paid-on-Proof 503)
// ---------------------------------------------------------------------------
export interface CheapestDateItem {
  departDate: string;
  returnDate: string | null;
  price: number;
  currency: string;
  airline: string | null;
  stops: number;
  source: "travelpayouts" | "amadeus";
  dealGrade: DealGrade | null;
  dealScore: number | null;
  estimatedSavingsUsd: number | null;
  bookingLinks: AffiliateBookingLinks;
}

export interface CheapestDatesResponse {
  schemaVersion: "1.0.0";
  endpoint: "cheapest-dates";
  origin: string;
  destination: string;
  departMonth: string | null;
  currency: string;
  directOnly: boolean;
  providerUsed: "travelpayouts" | "amadeus";
  count: number;
  cheapestPrice: number;
  dates: CheapestDateItem[];
  attestation: Sha256Attestation;
}

function estimateRouteDistanceKm(origin: string, destination: string): number | null {
  const o = getAirportByIata(origin);
  const d = getAirportByIata(destination);
  if (!o || !d) return null;
  return haversineDistanceKm(o, d);
}

export async function runCheapestDates(
  input: CheapestDatesRequest,
  deps: ServiceDeps
): Promise<CheapestDatesResponse> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const providersAttempted: string[] = [];
  const distanceKm = estimateRouteDistanceKm(input.origin, input.destination);

  // 1) Primary: Travelpayouts Calendar API
  if (deps.upstream.travelpayoutsApiToken) {
    providersAttempted.push("travelpayouts");
    try {
      const url = new URL("https://api.travelpayouts.com/v1/prices/calendar");
      url.searchParams.set("origin", input.origin);
      url.searchParams.set("destination", input.destination);
      url.searchParams.set("currency", input.currency.toLowerCase());
      url.searchParams.set("calendar_type", "departure_date");
      if (input.departMonth) {
        url.searchParams.set("depart_date", input.departMonth);
      }

      const res = await fetchImpl(url.toString(), {
        headers: {
          "X-Access-Token": deps.upstream.travelpayoutsApiToken,
          Accept: "application/json",
        },
      });

      if (res.ok) {
        const json = (await res.json()) as {
          success?: boolean;
          data?: Record<
            string,
            {
              price?: number;
              airline?: string;
              departure_at?: string;
              return_at?: string;
              transfers?: number;
            }
          >;
        };

        const rawEntries = json?.data ? Object.entries(json.data) : [];
        const items: CheapestDateItem[] = [];

        for (const [dateKey, entry] of rawEntries) {
          if (typeof entry?.price !== "number" || entry.price <= 0) continue;
          const stops = typeof entry.transfers === "number" ? entry.transfers : 0;
          if (input.directOnly && stops > 0) continue;

          const departDate = (entry.departure_at || dateKey).slice(0, 10);
          const returnDate = entry.return_at ? entry.return_at.slice(0, 10) : null;
          const deal =
            distanceKm !== null
              ? computeFlightDealMetrics({
                  distanceKm,
                  priceUsd: entry.price,
                  roundTrip: Boolean(returnDate),
                  stops,
                  cabin: "economy",
                })
              : null;

          items.push({
            departDate,
            returnDate,
            price: entry.price,
            currency: input.currency,
            airline: entry.airline ?? null,
            stops,
            source: "travelpayouts",
            dealGrade: deal?.dealGrade ?? null,
            dealScore: deal?.dealScore ?? null,
            estimatedSavingsUsd: deal?.estimatedSavingsUsd ?? null,
            bookingLinks: buildFlightAffiliateLinks(
              {
                origin: input.origin,
                destination: input.destination,
                departDate,
                returnDate: returnDate ?? undefined,
                referrerWallet: input.referrerWallet,
              },
              deps.affiliate
            ),
          });
        }

        if (items.length > 0) {
          items.sort((a, b) => a.price - b.price);
          const body = {
            schemaVersion: "1.0.0" as const,
            endpoint: "cheapest-dates" as const,
            origin: input.origin,
            destination: input.destination,
            departMonth: input.departMonth ?? null,
            currency: input.currency,
            directOnly: input.directOnly,
            providerUsed: "travelpayouts" as const,
            count: items.length,
            cheapestPrice: items[0].price,
            dates: items,
          };
          return { ...body, attestation: computeSha256Attestation(body) };
        }
      }
    } catch {
      // Fall through to Amadeus fallback
    }
  }

  // 2) Fallback: Amadeus Flight Cheapest Date Search
  if (deps.upstream.amadeusClientId && deps.upstream.amadeusClientSecret) {
    providersAttempted.push("amadeus");
    try {
      const token = await getAmadeusAccessToken(deps.upstream, fetchImpl);
      if (token) {
        const baseUrl = getAmadeusBaseUrl(deps.upstream.amadeusEnv);
        const url = new URL(`${baseUrl}/v1/shopping/flight-dates`);
        url.searchParams.set("origin", input.origin);
        url.searchParams.set("destination", input.destination);
        url.searchParams.set("oneWay", "true");
        if (input.directOnly) {
          url.searchParams.set("nonStop", "true");
        }
        if (input.departMonth) {
          url.searchParams.set("departureDate", `${input.departMonth}-01,${input.departMonth}-28`);
        }

        const res = await fetchImpl(url.toString(), {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        });

        if (res.ok) {
          const json = (await res.json()) as {
            data?: Array<{
              departureDate?: string;
              returnDate?: string;
              price?: { total?: string };
            }>;
          };

          const items: CheapestDateItem[] = [];
          for (const row of json?.data ?? []) {
            const parsedPrice = Number(row?.price?.total);
            if (!row.departureDate || !Number.isFinite(parsedPrice) || parsedPrice <= 0) continue;
            const departDate = row.departureDate.slice(0, 10);
            const returnDate = row.returnDate ? row.returnDate.slice(0, 10) : null;
            const stops = input.directOnly ? 0 : 0;
            const deal =
              distanceKm !== null
                ? computeFlightDealMetrics({
                    distanceKm,
                    priceUsd: parsedPrice,
                    roundTrip: Boolean(returnDate),
                    stops,
                    cabin: "economy",
                  })
                : null;

            items.push({
              departDate,
              returnDate,
              price: parsedPrice,
              currency: input.currency,
              airline: null,
              stops,
              source: "amadeus",
              dealGrade: deal?.dealGrade ?? null,
              dealScore: deal?.dealScore ?? null,
              estimatedSavingsUsd: deal?.estimatedSavingsUsd ?? null,
              bookingLinks: buildFlightAffiliateLinks(
                {
                  origin: input.origin,
                  destination: input.destination,
                  departDate,
                  returnDate: returnDate ?? undefined,
                  referrerWallet: input.referrerWallet,
                },
                deps.affiliate
              ),
            });
          }

          if (items.length > 0) {
            items.sort((a, b) => a.price - b.price);
            const body = {
              schemaVersion: "1.0.0" as const,
              endpoint: "cheapest-dates" as const,
              origin: input.origin,
              destination: input.destination,
              departMonth: input.departMonth ?? null,
              currency: input.currency,
              directOnly: input.directOnly,
              providerUsed: "amadeus" as const,
              count: items.length,
              cheapestPrice: items[0].price,
              dates: items,
            };
            return { ...body, attestation: computeSha256Attestation(body) };
          }
        }
      }
    } catch {
      // Fall through to 503
    }
  }

  throw new UpstreamDataUnavailableError(
    providersAttempted.length === 0
      ? "No live flight calendar provider configured (set TRAVELPAYOUTS_API_TOKEN or AMADEUS_CLIENT_ID/SECRET). Paid-on-Proof: $0 charged."
      : `Upstream cheapest-dates data unavailable from [${providersAttempted.join(", ")}]. Paid-on-Proof: $0 charged.`,
    providersAttempted
  );
}

// ---------------------------------------------------------------------------
// 4. POST /api/v1/hotel-deals ($0.015, 15m cache, Paid-on-Proof 503)
// ---------------------------------------------------------------------------
export interface HotelDealItem {
  hotelId: string | number;
  hotelName: string;
  stars: number;
  location: string;
  nights: number;
  totalPriceUsd: number;
  pricePerNightUsd: number;
  dealGrade: DealGrade;
  bookingLinks: AffiliateBookingLinks;
}

export interface HotelDealsResponse {
  schemaVersion: "1.0.0";
  endpoint: "hotel-deals";
  cityOrIata: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guests: number;
  providerUsed: "amadeus" | "xotelo" | "hotellook";
  count: number;
  cheapestPerNightUsd: number;
  hotels: HotelDealItem[];
  attestation: Sha256Attestation;
}

function diffDays(checkIn: string, checkOut: string): number {
  const start = Date.parse(`${checkIn}T00:00:00Z`);
  const end = Date.parse(`${checkOut}T00:00:00Z`);
  const days = Math.round((end - start) / 86_400_000);
  return Math.max(1, Number.isFinite(days) ? days : 1);
}

function gradeHotelDeal(pricePerNightUsd: number, stars: number): DealGrade {
  const benchmark = stars >= 5 ? 280 : stars === 4 ? 155 : stars === 3 ? 95 : 65;
  const ratio = pricePerNightUsd / benchmark;
  if (ratio <= 0.68) return "STEAL";
  if (ratio <= 0.92) return "GREAT_DEAL";
  if (ratio <= 1.2) return "FAIR";
  return "OVERPRICED";
}

export async function runHotelDeals(
  input: HotelDealsRequest,
  deps: ServiceDeps
): Promise<HotelDealsResponse> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const nights = diffDays(input.checkIn, input.checkOut);
  const resolvedAirport = getAirportByIata(input.cityOrIata);
  const locationQuery = resolvedAirport ? resolvedAirport.city : input.cityOrIata;
  const cityCode = resolvedAirport
    ? resolvedAirport.iata
    : /^[A-Za-z]{3}$/.test(input.cityOrIata.trim())
      ? input.cityOrIata.trim().toUpperCase()
      : null;

  // 1) Primary: Amadeus Hotel List + Hotel Offers v3 (live GDS hotel inventory)
  if (cityCode && deps.upstream.amadeusClientId && deps.upstream.amadeusClientSecret) {
    try {
      const token = await getAmadeusAccessToken(deps.upstream, fetchImpl);
      if (token) {
        const baseUrl = getAmadeusBaseUrl(deps.upstream.amadeusEnv);
        const listRes = await fetchImpl(
          `${baseUrl}/v1/reference-data/locations/hotels/by-city?cityCode=${encodeURIComponent(cityCode)}&radius=15&radiusUnit=KM`,
          { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } }
        );
        if (listRes.ok) {
          const listJson = (await listRes.json()) as {
            data?: Array<{ hotelId?: string; name?: string }>;
          };
          const hotelIds = (listJson.data ?? [])
            .map((h) => h.hotelId)
            .filter((id): id is string => typeof id === "string" && id.length > 0)
            .slice(0, 12);

          if (hotelIds.length > 0) {
            const offersUrl = new URL(`${baseUrl}/v3/shopping/hotel-offers`);
            offersUrl.searchParams.set("hotelIds", hotelIds.join(","));
            offersUrl.searchParams.set("adults", String(input.guests));
            offersUrl.searchParams.set("checkInDate", input.checkIn);
            offersUrl.searchParams.set("checkOutDate", input.checkOut);
            offersUrl.searchParams.set("currency", "USD");

            const offersRes = await fetchImpl(offersUrl.toString(), {
              headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
            });
            if (offersRes.ok) {
              const offersJson = (await offersRes.json()) as {
                data?: Array<{
                  hotel?: { hotelId?: string; name?: string; rating?: string };
                  offers?: Array<{ price?: { total?: string; currency?: string } }>;
                }>;
              };
              const amadeusHotels: HotelDealItem[] = [];
              for (const entry of offersJson.data ?? []) {
                const hName = entry.hotel?.name;
                const hId = entry.hotel?.hotelId ?? hName;
                const totalStr = entry.offers?.[0]?.price?.total;
                const totalPrice = totalStr ? Number(totalStr) : NaN;
                if (!hName || !Number.isFinite(totalPrice) || totalPrice <= 0) continue;

                const pricePerNightUsd = Number((totalPrice / nights).toFixed(2));
                if (input.maxPricePerNightUsd && pricePerNightUsd > input.maxPricePerNightUsd) {
                  continue;
                }
                const parsedStars = Number(entry.hotel?.rating);
                const stars = Number.isFinite(parsedStars) && parsedStars >= 1 && parsedStars <= 5 ? parsedStars : 4;
                amadeusHotels.push({
                  hotelId: hId ?? hName,
                  hotelName: hName,
                  stars,
                  location: locationQuery,
                  nights,
                  totalPriceUsd: Number(totalPrice.toFixed(2)),
                  pricePerNightUsd,
                  dealGrade: gradeHotelDeal(pricePerNightUsd, stars),
                  bookingLinks: buildHotelAffiliateLinks(
                    {
                      cityOrIata: locationQuery,
                      hotelName: hName,
                      hotelId: hId,
                      checkIn: input.checkIn,
                      checkOut: input.checkOut,
                      guests: input.guests,
                      referrerWallet: input.referrerWallet,
                    },
                    deps.affiliate
                  ),
                });
              }

              if (amadeusHotels.length > 0) {
                amadeusHotels.sort((a, b) => a.pricePerNightUsd - b.pricePerNightUsd);
                const body = {
                  schemaVersion: "1.0.0" as const,
                  endpoint: "hotel-deals" as const,
                  cityOrIata: input.cityOrIata,
                  checkIn: input.checkIn,
                  checkOut: input.checkOut,
                  nights,
                  guests: input.guests,
                  providerUsed: "amadeus" as const,
                  count: amadeusHotels.length,
                  cheapestPerNightUsd: amadeusHotels[0].pricePerNightUsd,
                  hotels: amadeusHotels,
                };
                return {
                  ...body,
                  attestation: computeSha256Attestation(body),
                };
              }
            }
          }
        }
      }
    } catch {
      // Fall through to secondary provider or Paid-on-Proof 503
    }
  }

  // 2) Secondary: Xotelo live multi-vendor hotel rates (zero API key, 35+ major global hubs)
  const XOTELO_LOCATION_BY_KEY: Record<string, string> = {
    IST: "g293974", SAW: "g293974", ISTANBUL: "g293974",
    AYT: "g297962", ANTALYA: "g297962",
    ESB: "g298656", ANKARA: "g298656",
    ADB: "g298006", IZMIR: "g298006",
    LHR: "g186338", LGW: "g186338", STN: "g186338", LONDON: "g186338",
    CDG: "g187147", ORY: "g187147", PARIS: "g187147",
    JFK: "g60763", EWR: "g60763", LGA: "g60763", "NEW YORK": "g60763",
    DXB: "g295424", DUBAI: "g295424",
    AUH: "g294013", "ABU DHABI": "g294013",
    DOH: "g294009", DOHA: "g294009",
    FCO: "g187791", ROME: "g187791",
    MXP: "g187849", MILAN: "g187849",
    BCN: "g187497", BARCELONA: "g187497",
    MAD: "g187514", MADRID: "g187514",
    AMS: "g188590", AMSTERDAM: "g188590",
    FRA: "g187337", FRANKFURT: "g187337",
    BER: "g187323", BERLIN: "g187323",
    MUC: "g187309", MUNICH: "g187309",
    VIE: "g190454", VIENNA: "g190454",
    PRG: "g274707", PRAGUE: "g274707",
    ATH: "g189400", ATHENS: "g189400",
    LIS: "g189158", LISBON: "g189158",
    ZRH: "g188113", ZURICH: "g188113",
    DUB: "g186605", DUBLIN: "g186605",
    BKK: "g293916", BANGKOK: "g293916",
    HND: "g298184", NRT: "g298184", TOKYO: "g298184",
    SIN: "g294265", SINGAPORE: "g294265",
    ICN: "g294197", SEOUL: "g294197",
    HKG: "g294217", "HONG KONG": "g294217",
    SYD: "g255060", SYDNEY: "g255060",
    LAX: "g32655", "LOS ANGELES": "g32655",
    SFO: "g60713", "SAN FRANCISCO": "g60713",
    MIA: "g34438", MIAMI: "g34438",
    ORD: "g35805", CHICAGO: "g35805",
    YYZ: "g155019", TORONTO: "g155019",
    CAI: "g294201", CAIRO: "g294201",
  };
  const xoteloLocationKey =
    (cityCode ? XOTELO_LOCATION_BY_KEY[cityCode] : undefined) ??
    XOTELO_LOCATION_BY_KEY[locationQuery.trim().toUpperCase()] ??
    XOTELO_LOCATION_BY_KEY[input.cityOrIata.trim().toUpperCase()];

  if (xoteloLocationKey) {
    try {
      const listRes = await fetchImpl(
        `https://data.xotelo.com/api/list?location_key=${encodeURIComponent(xoteloLocationKey)}&offset=0&limit=6`,
        { headers: { Accept: "application/json" } }
      );
      if (listRes.ok) {
        const listJson = (await listRes.json()) as {
          result?: {
            list?: Array<{
              key?: string;
              name?: string;
              review_summary?: { rating?: number };
            }>;
          };
        };
        const items = (listJson.result?.list ?? []).filter(
          (h): h is { key: string; name: string; review_summary?: { rating?: number } } =>
            typeof h.key === "string" && typeof h.name === "string"
        );
        const rateResults = await Promise.all(
          items.slice(0, 5).map(async (h) => {
            try {
              const rateUrl = new URL("https://data.xotelo.com/api/rates");
              rateUrl.searchParams.set("hotel_key", h.key);
              rateUrl.searchParams.set("chk_in", input.checkIn);
              rateUrl.searchParams.set("chk_out", input.checkOut);
              rateUrl.searchParams.set("currency", "USD");
              const rRes = await fetchImpl(rateUrl.toString(), {
                headers: { Accept: "application/json" },
              });
              if (!rRes.ok) return null;
              const rJson = (await rRes.json()) as {
                result?: { rates?: Array<{ rate?: number; name?: string }> };
              };
              const validRates = (rJson.result?.rates ?? [])
                .map((x) => Number(x.rate))
                .filter((n) => Number.isFinite(n) && n > 0);
              if (validRates.length === 0) return null;
              const bestNightly = Math.min(...validRates);
              return { hotel: h, bestNightly };
            } catch {
              return null;
            }
          })
        );

        const xoteloHotels: HotelDealItem[] = [];
        for (const entry of rateResults) {
          if (!entry) continue;
          const pricePerNightUsd = Number(entry.bestNightly.toFixed(2));
          if (input.maxPricePerNightUsd && pricePerNightUsd > input.maxPricePerNightUsd) {
            continue;
          }
          const rating = entry.hotel.review_summary?.rating ?? 4.2;
          const stars = rating >= 4.7 ? 5 : rating >= 4.1 ? 4 : 3;
          xoteloHotels.push({
            hotelId: entry.hotel.key,
            hotelName: entry.hotel.name,
            stars,
            location: locationQuery,
            nights,
            totalPriceUsd: Number((pricePerNightUsd * nights).toFixed(2)),
            pricePerNightUsd,
            dealGrade: gradeHotelDeal(pricePerNightUsd, stars),
            bookingLinks: buildHotelAffiliateLinks(
              {
                cityOrIata: locationQuery,
                hotelName: entry.hotel.name,
                hotelId: entry.hotel.key,
                checkIn: input.checkIn,
                checkOut: input.checkOut,
                guests: input.guests,
                referrerWallet: input.referrerWallet,
              },
              deps.affiliate
            ),
          });
        }

        if (xoteloHotels.length > 0) {
          xoteloHotels.sort((a, b) => a.pricePerNightUsd - b.pricePerNightUsd);
          const body = {
            schemaVersion: "1.0.0" as const,
            endpoint: "hotel-deals" as const,
            cityOrIata: input.cityOrIata,
            checkIn: input.checkIn,
            checkOut: input.checkOut,
            nights,
            guests: input.guests,
            providerUsed: "xotelo" as const,
            count: xoteloHotels.length,
            cheapestPerNightUsd: xoteloHotels[0].pricePerNightUsd,
            hotels: xoteloHotels,
          };
          return {
            ...body,
            attestation: computeSha256Attestation(body),
          };
        }
      }
    } catch {
      // Fall through to legacy Hotellook or Paid-on-Proof 503
    }
  }

  // 3) Fallback: Hotellook cache API
  try {
    const url = new URL("https://engine.hotellook.com/api/v2/cache.json");
    url.searchParams.set("location", locationQuery);
    url.searchParams.set("checkIn", input.checkIn);
    url.searchParams.set("checkOut", input.checkOut);
    url.searchParams.set("currency", "usd");
    url.searchParams.set("limit", "15");
    if (deps.upstream.travelpayoutsApiToken) {
      url.searchParams.set("token", deps.upstream.travelpayoutsApiToken);
    }

    const res = await fetchImpl(url.toString(), {
      headers: { Accept: "application/json" },
    });

    if (!res.ok) {
      throw new UpstreamDataUnavailableError(
        `Hotellook cache API returned HTTP ${res.status}. Paid-on-Proof: $0 charged.`,
        ["hotellook"]
      );
    }

    const raw = (await res.json()) as unknown;
    if (!Array.isArray(raw) || raw.length === 0) {
      throw new UpstreamDataUnavailableError(
        `No live hotel deals returned by Hotellook for "${locationQuery}". Paid-on-Proof: $0 charged.`,
        ["hotellook"]
      );
    }

    const hotels: HotelDealItem[] = [];
    for (const item of raw as Array<{
      hotelId?: number | string;
      hotelName?: string;
      stars?: number;
      priceAvg?: number;
      priceFrom?: number;
      location?: { name?: string };
    }>) {
      const totalPrice =
        typeof item.priceFrom === "number" && item.priceFrom > 0
          ? item.priceFrom
          : typeof item.priceAvg === "number" && item.priceAvg > 0
            ? item.priceAvg
            : null;
      if (!totalPrice || !item.hotelName) continue;

      const pricePerNightUsd = Number((totalPrice / nights).toFixed(2));
      if (input.maxPricePerNightUsd && pricePerNightUsd > input.maxPricePerNightUsd) {
        continue;
      }

      const stars = typeof item.stars === "number" ? item.stars : 3;
      hotels.push({
        hotelId: item.hotelId ?? item.hotelName,
        hotelName: item.hotelName,
        stars,
        location: item.location?.name || locationQuery,
        nights,
        totalPriceUsd: Number(totalPrice.toFixed(2)),
        pricePerNightUsd,
        dealGrade: gradeHotelDeal(pricePerNightUsd, stars),
        bookingLinks: buildHotelAffiliateLinks(
          {
            cityOrIata: locationQuery,
            hotelName: item.hotelName,
            hotelId: item.hotelId,
            checkIn: input.checkIn,
            checkOut: input.checkOut,
            guests: input.guests,
            referrerWallet: input.referrerWallet,
          },
          deps.affiliate
        ),
      });
    }

    if (hotels.length === 0) {
      throw new UpstreamDataUnavailableError(
        `No hotel deals matched filters for "${locationQuery}". Paid-on-Proof: $0 charged.`,
        ["hotellook"]
      );
    }

    hotels.sort((a, b) => a.pricePerNightUsd - b.pricePerNightUsd);

    const body = {
      schemaVersion: "1.0.0" as const,
      endpoint: "hotel-deals" as const,
      cityOrIata: input.cityOrIata,
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      nights,
      guests: input.guests,
      providerUsed: "hotellook" as const,
      count: hotels.length,
      cheapestPerNightUsd: hotels[0].pricePerNightUsd,
      hotels,
    };

    return {
      ...body,
      attestation: computeSha256Attestation(body),
    };
  } catch (err) {
    if (err instanceof UpstreamDataUnavailableError) throw err;
    throw new UpstreamDataUnavailableError(
      `Hotellook hotel deals upstream request failed. Paid-on-Proof: $0 charged.`,
      ["hotellook"]
    );
  }
}

// ---------------------------------------------------------------------------
// 5. POST /api/v1/flight-search ($0.020, 10m cache, Paid-on-Proof 503)
// ---------------------------------------------------------------------------
export interface FlightOfferItem {
  offerId: string;
  source: "amadeus" | "travelpayouts";
  origin: string;
  destination: string;
  departDate: string;
  returnDate: string | null;
  airline: string;
  flightNumber: string | null;
  stops: number;
  durationMinutes: number | null;
  price: number;
  currency: string;
  dealGrade: DealGrade | null;
  dealScore: number | null;
  estimatedSavingsUsd: number | null;
  bookingLinks: AffiliateBookingLinks;
}

export interface FlightSearchResponse {
  schemaVersion: "1.0.0";
  endpoint: "flight-search";
  origin: string;
  destination: string;
  departDate: string;
  returnDate: string | null;
  adults: number;
  nonStop: boolean;
  currency: string;
  providersUsed: Array<"amadeus" | "travelpayouts">;
  count: number;
  cheapestPrice: number;
  offers: FlightOfferItem[];
  attestation: Sha256Attestation;
}

function parseIsoDurationToMinutes(iso?: string): number | null {
  if (!iso) return null;
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?$/i.exec(iso.trim());
  if (!match) return null;
  const hours = match[1] ? Number(match[1]) : 0;
  const minutes = match[2] ? Number(match[2]) : 0;
  return hours * 60 + minutes;
}

export async function runFlightSearch(
  input: FlightSearchRequest,
  deps: ServiceDeps
): Promise<FlightSearchResponse> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const providersAttempted: string[] = [];
  const providersUsed = new Set<"amadeus" | "travelpayouts">();
  const offers: FlightOfferItem[] = [];
  const distanceKm = estimateRouteDistanceKm(input.origin, input.destination);

  // 1) Amadeus Flight Offers Search
  if (deps.upstream.amadeusClientId && deps.upstream.amadeusClientSecret) {
    providersAttempted.push("amadeus");
    try {
      const token = await getAmadeusAccessToken(deps.upstream, fetchImpl);
      if (token) {
        const baseUrl = getAmadeusBaseUrl(deps.upstream.amadeusEnv);
        const url = new URL(`${baseUrl}/v2/shopping/flight-offers`);
        url.searchParams.set("originLocationCode", input.origin);
        url.searchParams.set("destinationLocationCode", input.destination);
        url.searchParams.set("departureDate", input.departDate);
        if (input.returnDate) {
          url.searchParams.set("returnDate", input.returnDate);
        }
        url.searchParams.set("adults", String(input.adults));
        url.searchParams.set("currencyCode", input.currency);
        url.searchParams.set("max", "10");
        if (input.nonStop) {
          url.searchParams.set("nonStop", "true");
        }
        if (input.maxPriceUsd) {
          url.searchParams.set("maxPrice", String(Math.floor(input.maxPriceUsd)));
        }

        const res = await fetchImpl(url.toString(), {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        });

        if (res.ok) {
          const json = (await res.json()) as {
            data?: Array<{
              id?: string;
              price?: { total?: string; currency?: string };
              validatingAirlineCodes?: string[];
              itineraries?: Array<{
                duration?: string;
                segments?: Array<{
                  carrierCode?: string;
                  number?: string;
                  departure?: { at?: string };
                }>;
              }>;
            }>;
          };

          for (const row of json?.data ?? []) {
            const total = Number(row?.price?.total);
            if (!Number.isFinite(total) || total <= 0) continue;
            if (input.maxPriceUsd && total > input.maxPriceUsd) continue;

            const outbound = row.itineraries?.[0];
            const segments = outbound?.segments ?? [];
            const stops = Math.max(0, segments.length - 1);
            if (input.nonStop && stops > 0) continue;

            const airline =
              row.validatingAirlineCodes?.[0] || segments[0]?.carrierCode || "UNKNOWN";
            const flightNumber =
              segments[0]?.carrierCode && segments[0]?.number
                ? `${segments[0].carrierCode}${segments[0].number}`
                : null;
            const departDate = (segments[0]?.departure?.at || input.departDate).slice(0, 10);
            const deal =
              distanceKm !== null
                ? computeFlightDealMetrics({
                    distanceKm,
                    priceUsd: total / input.adults,
                    roundTrip: Boolean(input.returnDate),
                    stops,
                    cabin: "economy",
                  })
                : null;

            providersUsed.add("amadeus");
            offers.push({
              offerId: `amadeus-${row.id || offers.length + 1}`,
              source: "amadeus",
              origin: input.origin,
              destination: input.destination,
              departDate,
              returnDate: input.returnDate ?? null,
              airline,
              flightNumber,
              stops,
              durationMinutes: parseIsoDurationToMinutes(outbound?.duration),
              price: Number(total.toFixed(2)),
              currency: row.price?.currency || input.currency,
              dealGrade: deal?.dealGrade ?? null,
              dealScore: deal?.dealScore ?? null,
              estimatedSavingsUsd: deal?.estimatedSavingsUsd ?? null,
              bookingLinks: buildFlightAffiliateLinks(
                {
                  origin: input.origin,
                  destination: input.destination,
                  departDate,
                  returnDate: input.returnDate,
                  adults: input.adults,
                  referrerWallet: input.referrerWallet,
                },
                deps.affiliate
              ),
            });
          }
        }
      }
    } catch {
      // Continue to Travelpayouts if configured
    }
  }

  // 2) Travelpayouts Aviasales v3 prices_for_dates
  if (deps.upstream.travelpayoutsApiToken) {
    providersAttempted.push("travelpayouts");
    try {
      const url = new URL("https://api.travelpayouts.com/aviasales/v3/prices_for_dates");
      url.searchParams.set("origin", input.origin);
      url.searchParams.set("destination", input.destination);
      url.searchParams.set("departure_at", input.departDate);
      if (input.returnDate) {
        url.searchParams.set("return_at", input.returnDate);
      }
      url.searchParams.set("currency", input.currency.toLowerCase());
      url.searchParams.set("direct", input.nonStop ? "true" : "false");
      url.searchParams.set("limit", "10");
      url.searchParams.set("sorting", "price");

      const res = await fetchImpl(url.toString(), {
        headers: {
          "X-Access-Token": deps.upstream.travelpayoutsApiToken,
          Accept: "application/json",
        },
      });

      if (res.ok) {
        const json = (await res.json()) as {
          success?: boolean;
          data?: Array<{
            price?: number;
            airline?: string;
            flight_number?: string;
            departure_at?: string;
            return_at?: string;
            transfers?: number;
            duration_to?: number;
            link?: string;
          }>;
        };

        for (let i = 0; i < (json?.data ?? []).length; i += 1) {
          const row = json.data![i];
          if (typeof row?.price !== "number" || row.price <= 0) continue;
          const total = Number((row.price * input.adults).toFixed(2));
          if (input.maxPriceUsd && total > input.maxPriceUsd) continue;
          const stops = typeof row.transfers === "number" ? row.transfers : 0;
          if (input.nonStop && stops > 0) continue;

          const departDate = (row.departure_at || input.departDate).slice(0, 10);
          const returnDate = row.return_at ? row.return_at.slice(0, 10) : input.returnDate ?? null;
          const airline = row.airline || "UNKNOWN";
          const flightNumber = row.flight_number ? `${airline}${row.flight_number}` : null;
          const deal =
            distanceKm !== null
              ? computeFlightDealMetrics({
                  distanceKm,
                  priceUsd: row.price,
                  roundTrip: Boolean(returnDate),
                  stops,
                  cabin: "economy",
                })
              : null;

          providersUsed.add("travelpayouts");
          offers.push({
            offerId: `tp-${airline}-${departDate}-${i + 1}`,
            source: "travelpayouts",
            origin: input.origin,
            destination: input.destination,
            departDate,
            returnDate,
            airline,
            flightNumber,
            stops,
            durationMinutes: typeof row.duration_to === "number" ? row.duration_to : null,
            price: total,
            currency: input.currency,
            dealGrade: deal?.dealGrade ?? null,
            dealScore: deal?.dealScore ?? null,
            estimatedSavingsUsd: deal?.estimatedSavingsUsd ?? null,
            bookingLinks: buildFlightAffiliateLinks(
              {
                origin: input.origin,
                destination: input.destination,
                departDate,
                returnDate: returnDate ?? undefined,
                adults: input.adults,
                referrerWallet: input.referrerWallet,
                aviasalesDirectLink: row.link,
              },
              deps.affiliate
            ),
          });
        }
      }
    } catch {
      // Fall through to check collected offers
    }
  }

  if (offers.length === 0) {
    throw new UpstreamDataUnavailableError(
      providersAttempted.length === 0
        ? "No live flight search provider configured (set AMADEUS_CLIENT_ID/SECRET or TRAVELPAYOUTS_API_TOKEN). Paid-on-Proof: $0 charged."
        : `No live flight offers available from [${providersAttempted.join(", ")}]. Paid-on-Proof: $0 charged.`,
      providersAttempted
    );
  }

  // Rank offers by price ascending, breaking ties by higher dealScore
  offers.sort((a, b) => {
    if (a.price !== b.price) return a.price - b.price;
    return (b.dealScore ?? 0) - (a.dealScore ?? 0);
  });

  const body = {
    schemaVersion: "1.0.0" as const,
    endpoint: "flight-search" as const,
    origin: input.origin,
    destination: input.destination,
    departDate: input.departDate,
    returnDate: input.returnDate ?? null,
    adults: input.adults,
    nonStop: input.nonStop,
    currency: input.currency,
    providersUsed: Array.from(providersUsed),
    count: offers.length,
    cheapestPrice: offers[0].price,
    offers,
  };

  return {
    ...body,
    attestation: computeSha256Attestation(body),
  };
}

// ---------------------------------------------------------------------------
// Free SHA-256 Verifiable Samples for All 5 Endpoints (GET /api/v1/samples)
// ---------------------------------------------------------------------------
export function buildFreeSamplesPayload(publicBaseUrl: string, affiliate: AffiliateConfig) {
  const sampleWallet = "0x1111111111111111111111111111111111111111";

  const airportResolveSample = runAirportResolve({ query: "Istanbul", limit: 3 });
  const flightDealScoreSample = runFlightDealScore(
    {
      origin: "IST",
      destination: "LHR",
      priceUsd: 165,
      roundTrip: false,
      stops: 0,
      cabin: "economy",
      referrerWallet: sampleWallet,
    },
    affiliate
  );

  const cheapestDatesBody = {
    schemaVersion: "1.0.0",
    endpoint: "cheapest-dates",
    origin: "IST",
    destination: "CDG",
    departMonth: "2026-06",
    currency: "USD",
    directOnly: true,
    providerUsed: "travelpayouts",
    count: 1,
    cheapestPrice: 129,
    dates: [
      {
        departDate: "2026-06-11",
        returnDate: null,
        price: 129,
        currency: "USD",
        airline: "TK",
        stops: 0,
        source: "travelpayouts",
        dealGrade: "STEAL",
        dealScore: 91,
        estimatedSavingsUsd: 173.42,
        bookingLinks: buildFlightAffiliateLinks(
          {
            origin: "IST",
            destination: "CDG",
            departDate: "2026-06-11",
            referrerWallet: sampleWallet,
          },
          affiliate
        ),
      },
    ],
  };

  const hotelDealsBody = {
    schemaVersion: "1.0.0",
    endpoint: "hotel-deals",
    cityOrIata: "IST",
    checkIn: "2026-06-11",
    checkOut: "2026-06-14",
    nights: 3,
    guests: 2,
    providerUsed: "hotellook",
    count: 1,
    cheapestPerNightUsd: 89,
    hotels: [
      {
        hotelId: 104289,
        hotelName: "Galata Boutique Suites",
        stars: 4,
        location: "Istanbul",
        nights: 3,
        totalPriceUsd: 267,
        pricePerNightUsd: 89,
        dealGrade: "STEAL",
        bookingLinks: buildHotelAffiliateLinks(
          {
            cityOrIata: "Istanbul",
            hotelName: "Galata Boutique Suites",
            hotelId: 104289,
            checkIn: "2026-06-11",
            checkOut: "2026-06-14",
            guests: 2,
            referrerWallet: sampleWallet,
          },
          affiliate
        ),
      },
    ],
  };

  const flightSearchBody = {
    schemaVersion: "1.0.0",
    endpoint: "flight-search",
    origin: "IST",
    destination: "LHR",
    departDate: "2026-06-15",
    returnDate: "2026-06-22",
    adults: 1,
    nonStop: true,
    currency: "USD",
    providersUsed: ["amadeus", "travelpayouts"],
    count: 1,
    cheapestPrice: 289,
    offers: [
      {
        offerId: "amadeus-1",
        source: "amadeus",
        origin: "IST",
        destination: "LHR",
        departDate: "2026-06-15",
        returnDate: "2026-06-22",
        airline: "TK",
        flightNumber: "TK1985",
        stops: 0,
        durationMinutes: 245,
        price: 289,
        currency: "USD",
        dealGrade: "STEAL",
        dealScore: 93,
        estimatedSavingsUsd: 342.15,
        bookingLinks: buildFlightAffiliateLinks(
          {
            origin: "IST",
            destination: "LHR",
            departDate: "2026-06-15",
            returnDate: "2026-06-22",
            adults: 1,
            referrerWallet: sampleWallet,
          },
          affiliate
        ),
      },
    ],
  };

  const payload = {
    service: "Fly402",
    mode: "FREE_VERIFIABLE_SAMPLES",
    publicBaseUrl,
    note: "Unredacted schema samples for all 5 paid x402 v2 endpoints. Each sample includes a deterministic SHA-256 attestation.",
    samples: {
      "/api/v1/airport-resolve": airportResolveSample,
      "/api/v1/flight-deal-score": flightDealScoreSample,
      "/api/v1/cheapest-dates": {
        ...cheapestDatesBody,
        attestation: computeSha256Attestation(cheapestDatesBody),
      },
      "/api/v1/hotel-deals": {
        ...hotelDealsBody,
        attestation: computeSha256Attestation(hotelDealsBody),
      },
      "/api/v1/flight-search": {
        ...flightSearchBody,
        attestation: computeSha256Attestation(flightSearchBody),
      },
    },
  };

  return {
    ...payload,
    bundleAttestation: computeSha256Attestation(payload),
  };
}
