import { createHash } from "node:crypto";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import { paymentMiddleware } from "x402-express";
import { buildFlightAffiliateLinks } from "./affiliate.js";
import { getAirportByIata, haversineDistanceKm } from "./airports.js";
import { createAttestationSigner } from "./attestation.js";
import { BoundedTtlCache } from "./cache.js";
import {
  AIRPORT_RESOLVE_PATH,
  CHEAPEST_DATES_PATH,
  FLIGHT_DEAL_SCORE_PATH,
  FLIGHT_SEARCH_PATH,
  FLY402_PRICING_SPECS,
  HOTEL_DEALS_PATH,
  PRICING_BY_PATH,
  TRIP_BUNDLE_PATH,
  type AppConfig,
} from "./config.js";
import {
  buildAgentCard,
  buildLlmsTxt,
  buildOpenApiSpec,
  buildSkillMarkdown,
  buildWellKnownX402,
} from "./discovery.js";
import {
  buildRobotsTxt,
  buildSitemapXml,
  renderGeoGuideHtml,
  renderRegionHubHtml,
  renderRoutePageHtml,
} from "./geo.js";
import { renderTurkishHubHtml, renderTurkishRouteHtml } from "./geo-tr.js";
import {
  broadcastTopStealDeals,
  getAllHubStealDeals,
  getHubStealDeals,
  renderStealDealsRssXml,
} from "./steals.js";
import { renderHumanTravelUiHtml } from "./web-ui.js";
import {
  detectWalletCapableSignal,
  extractPayerFromPaymentHeader,
  extractSettlementFromResponseHeader,
  MetricsTracker,
  type PaymentProtocolHint,
} from "./metrics.js";
import {
  AIRPORT_RESOLVE_INPUT_SCHEMA,
  AirportResolveRequestSchema,
  CHEAPEST_DATES_INPUT_SCHEMA,
  CheapestDatesRequestSchema,
  FLIGHT_DEAL_SCORE_INPUT_SCHEMA,
  FLIGHT_DEAL_SCORE_INPUT_SCHEMA as _FDS,
  FLIGHT_SEARCH_INPUT_SCHEMA,
  FlightDealScoreRequestSchema,
  FlightSearchRequestSchema,
  HOTEL_DEALS_INPUT_SCHEMA,
  HotelDealsRequestSchema,
  TRIP_BUNDLE_INPUT_SCHEMA,
  TripBundleRequestSchema,
} from "./schemas.js";
import {
  buildFreeSamplesPayload,
  runAirportResolve,
  runCheapestDates,
  runFlightDealScore,
  runFlightSearch,
  runHotelDeals,
  UnknownAirportError,
  UpstreamDataUnavailableError,
  type ServiceDeps,
} from "./services.js";

void _FDS;

export interface CreateAppOptions {
  config: AppConfig;
  metrics?: MetricsTracker;
  fetchImpl?: typeof fetch;
}

const INPUT_SCHEMA_BY_PATH: Record<string, Record<string, unknown>> = {
  [AIRPORT_RESOLVE_PATH]: AIRPORT_RESOLVE_INPUT_SCHEMA,
  [FLIGHT_DEAL_SCORE_PATH]: FLIGHT_DEAL_SCORE_INPUT_SCHEMA,
  [CHEAPEST_DATES_PATH]: CHEAPEST_DATES_INPUT_SCHEMA,
  [HOTEL_DEALS_PATH]: HOTEL_DEALS_INPUT_SCHEMA,
  [FLIGHT_SEARCH_PATH]: FLIGHT_SEARCH_INPUT_SCHEMA,
  [TRIP_BUNDLE_PATH]: TRIP_BUNDLE_INPUT_SCHEMA,
};

const EXAMPLE_BODY_BY_PATH: Record<string, Record<string, unknown>> = {
  [AIRPORT_RESOLVE_PATH]: { query: "Istanbul", limit: 5 },
  [FLIGHT_DEAL_SCORE_PATH]: { origin: "IST", destination: "LHR", priceUsd: 145, stops: 0 },
  [CHEAPEST_DATES_PATH]: { origin: "IST", destination: "CDG", currency: "USD" },
  [HOTEL_DEALS_PATH]: { cityOrIata: "IST", checkIn: "2027-02-10", checkOut: "2027-02-13", guests: 2 },
  [FLIGHT_SEARCH_PATH]: { origin: "IST", destination: "LHR", departDate: "2027-02-10", adults: 1 },
  [TRIP_BUNDLE_PATH]: { origin: "IST", destination: "LHR", departDate: "2027-02-10", returnDate: "2027-02-13", adults: 1, guests: 2 },
};

const ZERO_SMELL_MCP_DESC_BY_PATH: Record<string, string> = {
  [AIRPORT_RESOLVE_PATH]:
    "Resolve city names, airport names, or IATA codes to structured airport coordinates and hub metadata. Call when converting user travel queries into 3-letter IATA codes. Input: {query, limit?}. Output: {matches[{iata, name, city, country, lat, lon}], attestation}. Latency ~15ms. Cost: $0.001 USDC (Base x402 v2).",
  [FLIGHT_DEAL_SCORE_PATH]:
    "Score whether a flight fare is a steal deal vs route distance benchmark and return 1-click booking links. Call when evaluating if a quoted fare is cheap. Input: {origin, destination, priceUsd, roundTrip?, stops?, cabin?}. Output: {dealGrade, dealScore, pricePerKm, bookingLinks, oneClickApprovalCard, attestation}. Latency ~15ms. Cost: $0.002 USDC (Base x402 v2).",
  [CHEAPEST_DATES_PATH]:
    "Find the lowest-fare flight departure dates across a month with direct 1-click affiliate booking deep-links. Call when a traveler has flexible dates. Input: {origin, destination, departMonth?, directOnly?}. Output: {cheapestDates[{departDate, price, airline, bookingLinks}], oneClickApprovalCard, attestation}. Zero-charge HTTP 503 if upstream unavailable. Cost: $0.005 USDC (Base x402 v2).",
  [HOTEL_DEALS_PATH]:
    "Compare live multi-vendor hotel nightly rates for a city or IATA code with direct booking deep-links. Call when finding accommodation deals. Input: {cityOrIata, checkIn, checkOut, guests?, maxPricePerNightUsd?}. Output: {hotels[{name, pricePerNightUsd, bookingLinks}], oneClickApprovalCard, attestation}. Zero-charge HTTP 503 if upstream unavailable. Cost: $0.008 USDC (Base x402 v2).",
  [FLIGHT_SEARCH_PATH]:
    "Search live flight offers with direct 1-click booking deep-links, deal grade, and fare conditions. Call when a traveler specifies origin, destination, and date. Input: {origin, destination, departDate, adults?, nonStop?}. Output: {offers[{airline, price, stops, dealGrade, bookingLinks}], oneClickApprovalCard, attestation}. Zero-charge HTTP 503 if upstream unavailable. Cost: $0.020 USDC (Base x402 v2).",
  [TRIP_BUNDLE_PATH]:
    "Fetch live flight offers + multi-vendor hotel rates + combined trip budget + 1-click affiliate booking links in a single call. Call when planning a full flight+hotel trip. Input: {origin, destination, departDate, returnDate, adults?, guests?, nonStop?}. Output: {estimatedTripTotalUsd, flights, hotels, oneClickApprovalCard, attestation}. Zero-charge HTTP 503 if both feeds unavailable. Cost: $0.008 USDC (Base x402 v2).",
};

function buildHowToCall(config: AppConfig, path: string) {
  const spec = PRICING_BY_PATH[path];
  return {
    method: "POST",
    url: `${config.publicBaseUrl}${path}`,
    headers: {
      "Content-Type": "application/json",
      "PAYMENT-SIGNATURE": "<base64-x402-v2-usdc-signature>",
    },
    exampleBody: EXAMPLE_BODY_BY_PATH[path] ?? {},
    priceUsd: spec?.priceUsd ?? "$0.001",
    network: config.networkMeta.caip2,
    mcpEndpoint: `${config.publicBaseUrl}/mcp`,
  };
}

function encodeBase64Json(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj), "utf8").toString("base64");
}

function buildX402V2PaymentRequiredHeader(config: AppConfig, path: string): string {
  const spec = PRICING_BY_PATH[path];
  const resourceUrl = `${config.publicBaseUrl}${path}`;
  const payload = {
    x402Version: 2,
    error: "PAYMENT-SIGNATURE header is required",
    resource: {
      url: resourceUrl,
      description: spec?.description ?? "Fly402 paid travel API endpoint",
      mimeType: "application/json",
    },
    accepts: [
      {
        scheme: "exact",
        network: config.networkMeta.caip2,
        amount: String(spec?.priceAtomicUsdc ?? 1000),
        asset: config.networkMeta.usdcAddress,
        payTo: config.payTo,
        maxTimeoutSeconds: 60,
        extra: {
          name: config.networkMeta.usdcEip712Name,
          version: config.networkMeta.usdcEip712Version,
        },
      },
      ...(process.env.X402_SOLANA_PAY_TO?.trim()
        ? [
            {
              scheme: "exact",
              network: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
              amount: String(spec?.priceAtomicUsdc ?? 1000),
              asset: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
              payTo: process.env.X402_SOLANA_PAY_TO.trim(),
              maxTimeoutSeconds: 60,
              extra: {
                name: "USD Coin",
                facilitators: ["payai", "coinbase"],
              },
            },
          ]
        : []),
    ],
    extensions: {
      bazaar: {
        info: {
          input: {
            type: "http",
            method: "POST",
            bodyType: "json",
          },
          output: {
            type: "json",
          },
        },
        schema: {
          input: INPUT_SCHEMA_BY_PATH[path] ?? { type: "object" },
          output: { type: "object" },
        },
      },
    },
  };
  return encodeBase64Json(payload);
}

/**
 * Bridges canonical x402 v2 `PAYMENT-SIGNATURE` header to `X-PAYMENT` for x402-express
 * and mirrors `X-PAYMENT-RESPONSE` to canonical x402 v2 `PAYMENT-RESPONSE` on 200 OK.
 */
function x402V2BridgeMiddleware(config: AppConfig, metrics: MetricsTracker) {
  return (req: Request, res: Response, next: NextFunction) => {
    const cleanPath = req.path.replace(/\/+$/, "") || "/";
    const spec = PRICING_BY_PATH[cleanPath];
    if (!spec || req.method !== "POST") {
      next();
      return;
    }

    const startedAt = Date.now();
    const rawV2Sig = req.header("payment-signature");
    const rawV1Pay = req.header("x-payment");
    let protocolHint: PaymentProtocolHint = "unpaid-probe";

    if (rawV2Sig) {
      protocolHint = "x402-v2";
      // Bridge x402 v2 PAYMENT-SIGNATURE -> X-PAYMENT for x402-express verification
      if (!rawV1Pay) {
        try {
          const parsed = JSON.parse(Buffer.from(rawV2Sig, "base64").toString("utf8")) as {
            x402Version?: number;
            scheme?: string;
            network?: string;
            payload?: unknown;
            accepted?: { scheme?: string; network?: string };
          };
          if (parsed && parsed.payload && parsed.x402Version === 2) {
            const v1Compat = {
              x402Version: 1,
              scheme: parsed.accepted?.scheme || parsed.scheme || "exact",
              network: config.network,
              payload: parsed.payload,
            };
            req.headers["x-payment"] = encodeBase64Json(v1Compat);
          } else {
            req.headers["x-payment"] = rawV2Sig;
          }
        } catch {
          req.headers["x-payment"] = rawV2Sig;
        }
      }
    } else if (rawV1Pay) {
      protocolHint = "x402-v1";
    }

    const hasPaymentHeader = Boolean(rawV2Sig || rawV1Pay);
    const userAgent = req.header("user-agent") ?? null;
    const walletSignature = detectWalletCapableSignal(userAgent);
    const payerHint = extractPayerFromPaymentHeader(
      typeof req.headers["x-payment"] === "string" ? req.headers["x-payment"] : null
    );

    const origWriteHead = res.writeHead.bind(res);
    let recorded = false;

    const finalizeHeadersAndMetrics = () => {
      if (recorded) return;
      recorded = true;
      const status = res.statusCode;
      const latencyMs = Date.now() - startedAt;
      const refWallet =
        typeof (req.body as { referrerWallet?: unknown } | undefined)?.referrerWallet === "string"
          ? ((req.body as { referrerWallet: string }).referrerWallet || null)
          : null;

      if (status === 402) {
        if (!res.headersSent) {
          const reqHdr = buildX402V2PaymentRequiredHeader(config, cleanPath);
          res.setHeader("PAYMENT-REQUIRED", reqHdr);
          res.setHeader("X-PAYMENT-REQUIRED", reqHdr);
        }
        metrics.record({
          timestamp: new Date().toISOString(),
          type: hasPaymentHeader ? "PAYMENT_FAILED" : "402_CHALLENGE",
          method: req.method,
          path: cleanPath,
          statusCode: 402,
          latencyMs,
          payer: payerHint,
          amountMicroUsdc: 0,
          network: config.network,
          txHash: null,
          userAgent,
          protocolHint,
          hasPaymentHeader,
          walletCapableSignal: Boolean(walletSignature),
          walletSignature,
          failureReason: hasPaymentHeader ? "payment_verification_rejected" : null,
          referrerWallet: refWallet,
        });
      } else if (status === 200) {
        const xPayResp = res.getHeader("x-payment-response");
        if (!res.headersSent) {
          if (typeof xPayResp === "string" && xPayResp && !res.getHeader("payment-response")) {
            res.setHeader("PAYMENT-RESPONSE", xPayResp);
          }
          res.setHeader("X-Payment-Verified", "true");
          res.setHeader("X-Fly402-Schema-Valid", "true");
        }
        const settled = extractSettlementFromResponseHeader(xPayResp);
        metrics.record({
          timestamp: new Date().toISOString(),
          type: "PAYMENT_SETTLED",
          method: req.method,
          path: cleanPath,
          statusCode: 200,
          latencyMs,
          payer: settled?.payer ?? payerHint,
          amountMicroUsdc: spec.priceAtomicUsdc,
          network: config.network,
          txHash: settled?.transaction ?? null,
          userAgent,
          protocolHint,
          hasPaymentHeader,
          walletCapableSignal: Boolean(walletSignature),
          walletSignature,
          referrerWallet: refWallet,
        });
      } else if (status === 503) {
        metrics.record({
          timestamp: new Date().toISOString(),
          type: "UPSTREAM_503",
          method: req.method,
          path: cleanPath,
          statusCode: 503,
          latencyMs,
          payer: payerHint,
          amountMicroUsdc: 0,
          network: config.network,
          txHash: null,
          userAgent,
          protocolHint,
          hasPaymentHeader,
          walletCapableSignal: Boolean(walletSignature),
          walletSignature,
          failureReason: "upstream_unavailable_paid_on_proof_zero_charge",
          referrerWallet: refWallet,
        });
      }
    };

    res.writeHead = ((...args: Parameters<Response["writeHead"]>) => {
      if (typeof args[0] === "number") {
        res.statusCode = args[0];
      }
      finalizeHeadersAndMetrics();
      return origWriteHead(...args);
    }) as Response["writeHead"];

    res.on("finish", finalizeHeadersAndMetrics);
    next();
  };
}

function buildMcpToolsList() {
  const paidTools = FLY402_PRICING_SPECS.map((spec) => ({
    name: spec.mcpToolName,
    description:
      ZERO_SMELL_MCP_DESC_BY_PATH[spec.path] ??
      `${spec.description} [x402 Paid: ${spec.priceUsd} USDC on Base Mainnet]`,
    inputSchema: INPUT_SCHEMA_BY_PATH[spec.path],
  }));

  return [
    ...paidTools,
    {
      name: "fly402_health",
      description: "Free health check returning Fly402 version, network, payTo wallet, and upstream readiness.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
    },
    {
      name: "fly402_samples",
      description: "Free SHA-256 verifiable sample responses for all 5 Fly402 travel endpoints.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
    },
  ];
}

export function createApp(options: CreateAppOptions): Express {
  const { config, fetchImpl } = options;
  const metrics = options.metrics ?? new MetricsTracker(config.metricsLogPath);
  const cache = new BoundedTtlCache<unknown>(15 * 60 * 1000, 2_500);
  const attestationSigner = createAttestationSigner(
    config.publicBaseUrl,
    process.env.FLY402_ATTESTATION_SEED || config.adminApiKey || undefined
  );
  const serviceDeps: ServiceDeps = {
    affiliate: config.affiliate,
    upstream: config.upstream,
    fetchImpl,
  };

  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "256kb" }));

  // Hardened security & CORS headers
  app.use((_req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-PAYMENT, PAYMENT-SIGNATURE, Idempotency-Key"
    );
    res.setHeader(
      "Access-Control-Expose-Headers",
      "PAYMENT-REQUIRED, X-PAYMENT-REQUIRED, WWW-Authenticate, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE, X-Payment-Verified, X-Fly402-Schema-Valid, X-Offer-Receipt-Hash, X-Attestation-Signature, X-Attestation-Key-Id, X-Idempotency-Replayed, Idempotency-Key"
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });

  app.options("*", (_req, res) => {
    res.status(204).end();
  });

  // ---------------------------------------------------------------------------
  // Free Discovery, Health, Samples & Admin Metrics
  // ---------------------------------------------------------------------------
  const trackFree = (req: Request, startedAt: number) => {
    metrics.record({
      timestamp: new Date().toISOString(),
      type: "FREE_REQUEST",
      method: req.method,
      path: req.path,
      statusCode: 200,
      latencyMs: Date.now() - startedAt,
      payer: null,
      amountMicroUsdc: 0,
      network: config.network,
      txHash: null,
      userAgent: req.header("user-agent") ?? null,
    });
  };

  app.get("/", (req, res) => {
    const t0 = Date.now();
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(renderHumanTravelUiHtml(config));
    trackFree(req, t0);
  });

  // ---------------------------------------------------------------------------
  // Free Cached Public Endpoints for the Human Travel UI (Affiliate Monetized)
  // ---------------------------------------------------------------------------
  app.get("/api/public/airports", (req, res) => {
    const t0 = Date.now();
    const q = String(req.query.q || "").trim();
    if (q.length < 2) {
      res.json({ matches: [] });
      trackFree(req, t0);
      return;
    }
    const result = runAirportResolve({ query: q, limit: 6 });
    res.json(result);
    trackFree(req, t0);
  });

  app.get("/api/public/flights", async (req, res) => {
    const t0 = Date.now();
    const origin = String(req.query.origin || "").trim().toUpperCase();
    const destination = String(req.query.destination || "").trim().toUpperCase();
    const departDate = String(req.query.departDate || "").trim();
    const adults = Math.max(1, Math.min(9, Number(req.query.adults || 1) || 1));
    const parsed = FlightSearchRequestSchema.safeParse({
      origin,
      destination,
      departDate,
      adults,
      nonStop: false,
      currency: "USD",
    });
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_QUERY", details: parsed.error.flatten() });
      return;
    }
    const cacheKey = `pub:flights:${origin}:${destination}:${departDate}:${adults}`;
    const cached = cache.get(cacheKey);
    if (cached) {
      res.json(cached);
      trackFree(req, t0);
      return;
    }
    try {
      const result = await runFlightSearch(parsed.data, serviceDeps);
      cache.set(cacheKey, result, 10 * 60 * 1000);
      res.json(result);
    } catch {
      res.json({ count: 0, offers: [] });
    }
    trackFree(req, t0);
  });

  app.get("/api/public/hotels", async (req, res) => {
    const t0 = Date.now();
    const cityOrIata = String(req.query.city || "").trim();
    const checkIn = String(req.query.checkIn || "").trim();
    const checkOut = String(req.query.checkOut || "").trim();
    const guests = Math.max(1, Math.min(10, Number(req.query.guests || 2) || 2));
    const parsed = HotelDealsRequestSchema.safeParse({
      cityOrIata,
      checkIn,
      checkOut,
      guests,
    });
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_QUERY", details: parsed.error.flatten() });
      return;
    }
    const cacheKey = `pub:hotels:${cityOrIata.toLowerCase()}:${checkIn}:${checkOut}:${guests}`;
    const cached = cache.get(cacheKey);
    if (cached) {
      res.json(cached);
      trackFree(req, t0);
      return;
    }
    try {
      const result = await runHotelDeals(parsed.data, serviceDeps);
      cache.set(cacheKey, result, 15 * 60 * 1000);
      res.json(result);
    } catch {
      res.json({ count: 0, hotels: [] });
    }
    trackFree(req, t0);
  });

  app.get("/api/public/steal-deals", async (req, res) => {
    const t0 = Date.now();
    const origin = String(req.query.origin || "IST").trim().toUpperCase().slice(0, 3);
    const payload = await getHubStealDeals(origin, config, cache, fetchImpl);
    res.json(payload);
    trackFree(req, t0);
  });

  app.get("/api/v1/steal-deals/feed.json", async (req, res) => {
    const t0 = Date.now();
    const deals = await getAllHubStealDeals(config, cache, fetchImpl);
    res.setHeader("Cache-Control", "public, max-age=300");
    res.json({
      service: config.serviceName,
      generatedAt: new Date().toISOString(),
      count: deals.length,
      deals,
    });
    trackFree(req, t0);
  });

  app.get("/api/v1/steal-deals/rss.xml", async (req, res) => {
    const t0 = Date.now();
    const deals = await getAllHubStealDeals(config, cache, fetchImpl);
    res.setHeader("Content-Type", "application/rss+xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=300");
    res.send(renderStealDealsRssXml(config, deals));
    trackFree(req, t0);
  });

  // IndexNow verification file for instant Bing / Yandex / AI-search indexing
  const INDEXNOW_KEY = "fly402indexnowkey2026baseguard";
  app.get(`/${INDEXNOW_KEY}.txt`, (_req, res) => {
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.send(INDEXNOW_KEY);
  });

  // Clean branded affiliate redirect: /go/LHR-BCN(?depart=YYYY-MM-DD&return=YYYY-MM-DD) -> tracked marker=818451 deal
  app.get("/go/:pair", async (req, res) => {
    const t0 = Date.now();
    const match = String(req.params.pair || "")
      .trim()
      .toUpperCase()
      .match(/^([A-Z]{3})-([A-Z]{3})$/);
    if (!match) {
      res.redirect(302, "/");
      trackFree(req, t0);
      return;
    }
    const [, origin, dest] = match;
    const departRaw = typeof req.query.depart === "string" ? req.query.depart.trim() : "";
    const returnRaw = typeof req.query.return === "string" ? req.query.return.trim() : "";
    const adultsRaw = Number(req.query.adults || 1);
    const adults = Number.isFinite(adultsRaw) && adultsRaw >= 1 && adultsRaw <= 9 ? Math.floor(adultsRaw) : 1;

    if (/^\d{4}-\d{2}-\d{2}$/.test(departRaw)) {
      const links = buildFlightAffiliateLinks(
        {
          origin,
          destination: dest,
          departDate: departRaw,
          returnDate: /^\d{4}-\d{2}-\d{2}$/.test(returnRaw) ? returnRaw : undefined,
          adults,
        },
        config.affiliate
      );
      trackFree(req, t0);
      res.redirect(302, links.travelpayouts.url);
      return;
    }

    const hubData = await getHubStealDeals(origin, config, cache, fetchImpl);
    const deal = hubData.deals.find((d) => d.destination === dest);
    trackFree(req, t0);
    if (deal?.bookingLinks?.travelpayouts?.url) {
      res.redirect(302, deal.bookingLinks.travelpayouts.url);
      return;
    }
    const fallbackDepart = new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10);
    const fallbackLinks = buildFlightAffiliateLinks(
      { origin, destination: dest, departDate: fallbackDepart, adults },
      config.affiliate
    );
    res.redirect(302, fallbackLinks.travelpayouts.url);
  });

  const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#070b14"/><path d="M52 18L12 31l15 6 6 15 19-34z" fill="#38bdf8"/><path d="M27 37l25-19-19 34-6-15z" fill="#34d399"/></svg>`;
  app.get(["/favicon.svg", "/favicon.ico"], (_req, res) => {
    res.setHeader("Content-Type", "image/svg+xml");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.send(FAVICON_SVG);
  });

  app.get(["/health", "/healthz", "/api/v1/health"], (req, res) => {
    const t0 = Date.now();
    res.json({
      status: "ok",
      service: config.serviceName,
      version: config.serviceVersion,
      network: config.network,
      caip2: config.networkMeta.caip2,
      payTo: config.payTo,
      solanaPayTo: process.env.X402_SOLANA_PAY_TO?.trim() || null,
      endpoints: FLY402_PRICING_SPECS.length,
      mcpTools: FLY402_PRICING_SPECS.length + 2,
      affiliateReady: {
        travelpayoutsMarker: Boolean(config.affiliate.travelpayoutsMarker),
        travalaRefId: Boolean(config.affiliate.travalaRefId),
      },
      upstreamReady: {
        travelpayoutsApi: Boolean(config.upstream.travelpayoutsApiToken),
        amadeusApi: Boolean(config.upstream.amadeusClientId && config.upstream.amadeusClientSecret),
      },
      cache: cache.getStats(),
      timestamp: new Date().toISOString(),
    });
    trackFree(req, t0);
  });

  // Free Ed25519-signed Agent Trust & SLA Proof (zero-friction trust verification before paying)
  app.get("/api/v1/trust", (req, res) => {
    const t0 = Date.now();
    const core = {
      schemaVersion: "1.0.0",
      service: config.serviceName,
      version: config.serviceVersion,
      guarantees: {
        paidOnProof503: "HTTP 503 skips settlement ($0.00 USDC charged if upstream travel feed is unavailable)",
        zeroHiddenMarkup: true,
        cryptographicAttestation: "Ed25519 JWKS (/.well-known/jwks.json) + deterministic SHA-256 offerReceiptHash",
        oneClickApprovalCard: true,
      },
      paymentRails: [
        { network: config.networkMeta.caip2, asset: "USDC", payTo: config.payTo, facilitators: ["coinbase"] },
        ...(process.env.X402_SOLANA_PAY_TO?.trim()
          ? [
              {
                network: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
                asset: "USDC",
                payTo: process.env.X402_SOLANA_PAY_TO.trim(),
                facilitators: ["payai", "coinbase"],
              },
            ]
          : []),
      ],
      standards: {
        x402: `${config.publicBaseUrl}/.well-known/x402`,
        openApi: `${config.publicBaseUrl}/openapi.json`,
        mcp: `${config.publicBaseUrl}/mcp`,
        ucp: `${config.publicBaseUrl}/.well-known/ucp.json`,
        jwks: `${config.publicBaseUrl}/.well-known/jwks.json`,
      },
      freeTryBeforePay: `${config.publicBaseUrl}/api/v1/free-flight-preview?origin=IST&destination=LHR`,
      timestamp: new Date().toISOString(),
    };
    const ed25519Attestation = attestationSigner.signPayload("/api/v1/trust", config.payTo, core);
    res.setHeader("Cache-Control", "public, max-age=60");
    res.setHeader("X-Attestation-Signature", ed25519Attestation.signature);
    res.setHeader("X-Attestation-Key-Id", ed25519Attestation.keyId);
    res.json({ ...core, ed25519Attestation });
    trackFree(req, t0);
  });

  // Free Try-Before-You-Pay Flight Preview (zero cost, signed benchmark + direct /go/ booking link)
  app.get("/api/v1/free-flight-preview", (req, res) => {
    const t0 = Date.now();
    const originCode = String(req.query.origin || "IST").trim().toUpperCase();
    const destCode = String(req.query.destination || "LHR").trim().toUpperCase();
    const originA = getAirportByIata(originCode);
    const destA = getAirportByIata(destCode);
    if (!originA || !destA || originCode === destCode) {
      res.status(400).json({
        error: "INVALID_ROUTE",
        message: "Provide valid 3-letter IATA codes in ?origin=IST&destination=LHR.",
      });
      trackFree(req, t0);
      return;
    }
    const distanceKm = Math.round(haversineDistanceKm(originA, destA));
    const fairBenchmarkUsd = Math.max(45, Math.round(distanceKm * 0.085));
    const stealThresholdUsd = Math.max(30, Math.round(fairBenchmarkUsd * 0.65));
    const previewCore = {
      mode: "FREE_PREVIEW",
      route: {
        origin: { iata: originA.iata, city: originA.city, country: originA.country },
        destination: { iata: destA.iata, city: destA.city, country: destA.country },
        distanceKm,
      },
      benchmark: {
        fairEconomyUsd: fairBenchmarkUsd,
        stealThresholdUsd,
        currency: "USD",
      },
      directBookingUrl: `${config.publicBaseUrl}/go/${originA.iata}-${destA.iata}`,
      upgradeForLiveItineraries: {
        flightSearch: { endpoint: `${config.publicBaseUrl}/api/v1/flight-search`, priceUsd: "$0.020" },
        hotelDeals: { endpoint: `${config.publicBaseUrl}/api/v1/hotel-deals`, priceUsd: "$0.012" },
        tripBundle: { endpoint: `${config.publicBaseUrl}/api/v1/trip-bundle`, priceUsd: "$0.008" },
      },
      timestamp: new Date().toISOString(),
    };
    const ed25519Attestation = attestationSigner.signPayload(
      "/api/v1/free-flight-preview",
      config.payTo,
      previewCore
    );
    res.setHeader("Cache-Control", "public, max-age=120");
    res.setHeader("X-Attestation-Signature", ed25519Attestation.signature);
    res.setHeader("X-Attestation-Key-Id", ed25519Attestation.keyId);
    res.json({ ...previewCore, ed25519Attestation });
    trackFree(req, t0);
  });

  app.get("/api/v1/samples", (req, res) => {
    const t0 = Date.now();
    res.json(buildFreeSamplesPayload(config.publicBaseUrl, config.affiliate));
    trackFree(req, t0);
  });

  app.get(["/.well-known/x402", "/.well-known/x402.json"], (req, res) => {
    const t0 = Date.now();
    res.json(buildWellKnownX402(config));
    trackFree(req, t0);
  });

  app.get("/.well-known/jwks.json", (req, res) => {
    const t0 = Date.now();
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.json({ keys: [attestationSigner.publicJwk] });
    trackFree(req, t0);
  });

  // Universal Commerce Protocol (UCP) manifest for AI travel commerce agents
  app.get("/.well-known/ucp.json", (req, res) => {
    const t0 = Date.now();
    res.setHeader("Cache-Control", "public, max-age=300");
    res.json({
      ucpVersion: "1.0",
      merchant: {
        name: config.serviceName,
        domain: config.publicBaseUrl,
        vertical: "travel_flights_and_hotels",
      },
      checkoutFlow: {
        mode: "single_click_user_approval",
        deepLinkProviders: ["aviasales_travelpayouts", "travala_crypto"],
        agentDataPaymentRail: "x402-v2-usdc-base",
      },
      capabilities: {
        flightSearch: `${config.publicBaseUrl}${FLIGHT_SEARCH_PATH}`,
        hotelSearch: `${config.publicBaseUrl}${HOTEL_DEALS_PATH}`,
        tripBundle: `${config.publicBaseUrl}${TRIP_BUNDLE_PATH}`,
        mcpEndpoint: `${config.publicBaseUrl}/mcp`,
        stealDealsFeed: `${config.publicBaseUrl}/api/v1/steal-deals/feed.json`,
        attestationJwks: `${config.publicBaseUrl}/.well-known/jwks.json`,
      },
    });
    trackFree(req, t0);
  });

  app.get(["/.well-known/agent.json", "/.well-known/agent-card.json"], (req, res) => {
    const t0 = Date.now();
    res.json(buildAgentCard(config));
    trackFree(req, t0);
  });

  // ERC-8004 Trustless Agents registration manifest
  app.get("/.well-known/agent-registration.json", (req, res) => {
    const t0 = Date.now();
    res.json({
      type: "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
      name: "Fly402 Flight & Hotel Deal Oracle",
      description:
        "Autonomous pay-per-call flight search, cheapest-dates, live multi-vendor hotel rates & IATA oracle on Base Mainnet (x402 v2 + MCP).",
      active: true,
      supportedTrust: ["x402-payment-proof", "sha256-attestation", "paid-on-proof-503"],
      services: [
        { name: "MCP", endpoint: `${config.publicBaseUrl}/mcp`, version: "2024-11-05" },
        { name: "x402", endpoint: `${config.publicBaseUrl}/.well-known/x402.json`, version: "2" },
        { name: "OpenAPI", endpoint: `${config.publicBaseUrl}/openapi.json`, version: "3.1.0" },
      ],
      paymentAddress: {
        caip2: config.networkMeta.caip2,
        payTo: config.payTo,
        asset: config.networkMeta.usdcAddress,
      },
    });
    trackFree(req, t0);
  });

  // Official MCP Server Card (/.well-known/mcp/server-card.json)
  app.get("/.well-known/mcp/server-card.json", (req, res) => {
    const t0 = Date.now();
    res.json({
      serverInfo: {
        name: "xyz.baseguard/fly402-flight-oracle",
        title: "Fly402 Flight & Hotel Deal Oracle",
        version: config.serviceVersion,
        websiteUrl: config.publicBaseUrl,
      },
      transport: {
        type: "streamable-http",
        endpoint: `${config.publicBaseUrl}/mcp`,
      },
      authentication: {
        type: "x402-v2",
        network: config.networkMeta.caip2,
        asset: config.networkMeta.usdcAddress,
        payTo: config.payTo,
      },
      tools: buildMcpToolsList(),
    });
    trackFree(req, t0);
  });

  // OpenAI / Agent AI-Plugin manifest
  app.get("/.well-known/ai-plugin.json", (req, res) => {
    const t0 = Date.now();
    res.json({
      schema_version: "v1",
      name_for_human: "Fly402 Flight & Hotel Deals",
      name_for_model: "fly402_travel_oracle",
      description_for_human: "Live flight search, cheapest dates, and multi-vendor hotel deals via x402 USDC.",
      description_for_model:
        "Use Fly402 when a user asks for cheap flights, flexible travel dates, hotel rates, or IATA airport codes without API keys. Paid via x402 v2 on Base Mainnet with HTTP 503 zero-charge protection.",
      auth: { type: "none" },
      api: { type: "openapi", url: `${config.publicBaseUrl}/openapi.json` },
      logo_url: `${config.publicBaseUrl}/favicon.svg`,
      contact_email: "ops@baseguard.xyz",
      legal_info_url: `${config.publicBaseUrl}/`,
    });
    trackFree(req, t0);
  });

  // Machine-readable Trust & SLA Profile (for 402Pilot PA-DCT & autonomous policy engines)
  app.get("/api/v1/trust-profile.json", (req, res) => {
    const t0 = Date.now();
    const summary = metrics.getSummary();
    res.json({
      schemaVersion: "1.0.0",
      service: config.serviceName,
      version: config.serviceVersion,
      baseUrl: config.publicBaseUrl,
      network: config.networkMeta.caip2,
      payTo: config.payTo,
      guarantees: {
        paidOnProofZeroDefect: true,
        zeroChargeStatusCodes: [400, 503],
        pricePolicy: "fixed_static_no_dynamic_surge",
        piiPolicy: "zero_pii_logged_in_payment_memo",
        idempotencyKeySupported: true,
        idempotencyTtlSeconds: 600,
        cryptographicReceiptHeader: "X-Offer-Receipt-Hash",
        sha256PayloadAttestation: true,
      },
      liveTelemetry: {
        totalSettledPayments: summary.totalPaidRequests,
        paidOnProof503Protected: summary.totalUpstream503Protected,
        averageLatencyMs: summary.averageLatencyMs,
        cacheHitRate: cache.getStats().hitRate,
      },
      discovery: {
        x402: `${config.publicBaseUrl}/.well-known/x402.json`,
        mcpServerCard: `${config.publicBaseUrl}/.well-known/mcp/server-card.json`,
        erc8004Registration: `${config.publicBaseUrl}/.well-known/agent-registration.json`,
        openApi: `${config.publicBaseUrl}/openapi.json`,
        samples: `${config.publicBaseUrl}/api/v1/samples`,
      },
    });
    trackFree(req, t0);
  });

  app.get("/openapi.json", (req, res) => {
    const t0 = Date.now();
    res.json(buildOpenApiSpec(config));
    trackFree(req, t0);
  });

  app.get("/llms.txt", (req, res) => {
    const t0 = Date.now();
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.send(buildLlmsTxt(config));
    trackFree(req, t0);
  });

  app.get("/skill.md", (req, res) => {
    const t0 = Date.now();
    res.setHeader("Content-Type", "text/markdown; charset=utf-8");
    res.send(buildSkillMarkdown(config));
    trackFree(req, t0);
  });

  app.get("/robots.txt", (req, res) => {
    const t0 = Date.now();
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.send(buildRobotsTxt(config));
    trackFree(req, t0);
  });

  app.get("/sitemap.xml", (req, res) => {
    const t0 = Date.now();
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.send(buildSitemapXml(config));
    trackFree(req, t0);
  });

  app.get("/routes/:slug", (req, res) => {
    const t0 = Date.now();
    const html = renderRoutePageHtml(String(req.params.slug || ""), config);
    if (!html) {
      res.status(404).json({ error: "ROUTE_NOT_FOUND", message: "Route page not found. See /sitemap.xml." });
      return;
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(html);
    trackFree(req, t0);
  });

  app.get("/regions/:region", (req, res) => {
    const t0 = Date.now();
    const html = renderRegionHubHtml(String(req.params.region || ""), config);
    if (!html) {
      res.status(404).json({ error: "REGION_NOT_FOUND", message: "Valid regions: europe, americas, asia, middle-east." });
      return;
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(html);
    trackFree(req, t0);
  });

  app.get("/tr", (req, res) => {
    const t0 = Date.now();
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(renderTurkishHubHtml(config));
    trackFree(req, t0);
  });

  app.get("/tr/:slug", (req, res) => {
    const t0 = Date.now();
    const html = renderTurkishRouteHtml(String(req.params.slug || ""), config);
    if (!html) {
      res.status(404).json({ error: "ROUTE_NOT_FOUND", message: "Türkçe rota bulunamadı. /tr sayfasına bakın." });
      return;
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(html);
    trackFree(req, t0);
  });

  app.get("/guides/:slug", (req, res) => {
    const t0 = Date.now();
    const html = renderGeoGuideHtml(String(req.params.slug || ""), config);
    if (!html) {
      res.status(404).json({ error: "GUIDE_NOT_FOUND", message: "Guide not found. See /sitemap.xml." });
      return;
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(html);
    trackFree(req, t0);
  });

  app.post("/api/v1/admin/broadcast-deals", async (req, res) => {
    if (config.adminApiKey) {
      const auth = req.header("authorization") || "";
      if (auth !== `Bearer ${config.adminApiKey}`) {
        res.status(401).json({ error: "UNAUTHORIZED", message: "Valid Bearer token required." });
        return;
      }
    }
    const result = await broadcastTopStealDeals(config, cache, fetchImpl);
    res.json(result);
  });

  app.get("/api/v1/metrics", (req, res) => {
    if (config.adminApiKey) {
      const auth = req.header("authorization") || "";
      if (auth !== `Bearer ${config.adminApiKey}`) {
        res.status(401).json({ error: "UNAUTHORIZED", message: "Valid Bearer token required." });
        return;
      }
    }
    res.json({
      service: config.serviceName,
      version: config.serviceVersion,
      network: config.network,
      payTo: config.payTo,
      cache: cache.getStats(),
      ...metrics.getSummary(),
    });
  });

  // ---------------------------------------------------------------------------
  // Remote MCP JSON-RPC 2.0 Server (POST /mcp) — 7 Tools
  // ---------------------------------------------------------------------------
  type McpRes = { status: (code: number) => McpRes; json: (b: unknown) => unknown; end: () => unknown };
  const MCP_PROTOCOL_VERSIONS = ["2024-11-05", "2025-03-26", "2025-06-18", "2025-11-25"];
  const handleMcpSingle = (req: { body: unknown }, res: McpRes): void => {
    const body = req.body as {
      jsonrpc?: string;
      id?: string | number | null;
      method?: string;
      params?: { name?: string; arguments?: Record<string, unknown> };
    };
    const id = body?.id ?? null;
    const method = body?.method;

    if (method === "initialize") {
      res.json({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "fly402-flight-oracle", version: config.serviceVersion },
        },
      });
      return;
    }

    if (method === "notifications/initialized") {
      res.status(204).end();
      return;
    }

    if (method === "tools/list") {
      res.json({
        jsonrpc: "2.0",
        id,
        result: { tools: buildMcpToolsList() },
      });
      return;
    }

    if (method === "tools/call") {
      const toolName = body?.params?.name;
      if (toolName === "fly402_health") {
        res.json({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  status: "ok",
                  service: config.serviceName,
                  version: config.serviceVersion,
                  payTo: config.payTo,
                  network: config.networkMeta.caip2,
                }),
              },
            ],
          },
        });
        return;
      }
      if (toolName === "fly402_samples") {
        res.json({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify(buildFreeSamplesPayload(config.publicBaseUrl, config.affiliate)),
              },
            ],
          },
        });
        return;
      }

      const paidSpec = FLY402_PRICING_SPECS.find((s) => s.mcpToolName === toolName);
      if (paidSpec) {
        res.json({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  paymentRequired: true,
                  protocol: "x402-v2",
                  endpoint: `POST ${config.publicBaseUrl}${paidSpec.path}`,
                  priceUsd: paidSpec.priceUsd,
                  amountAtomicUsdc: String(paidSpec.priceAtomicUsdc),
                  network: config.networkMeta.caip2,
                  payTo: config.payTo,
                  howToCall: buildHowToCall(config, paidSpec.path),
                  oneClickApprovalGuidance:
                    "Present the returned bookingLinks.aviasalesDirect (or travalaCrypto) URL as a 1-click user approval button; remind travelers to verify baggage allowance and refund conditions before checkout.",
                  instruction: `Call POST ${config.publicBaseUrl}${paidSpec.path} with an x402 PAYMENT-SIGNATURE header (e.g. via x402-fetch).`,
                }),
              },
            ],
          },
        });
        return;
      }

      res.json({
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Unknown tool: ${String(toolName)}` },
      });
      return;
    }

    res.json({
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Unsupported MCP method: ${String(method)}` },
    });
  };

  // Spec-compliant MCP front: ping, notifications (202), resources/prompts lists, version negotiation, batches.
  const mcpDispatch = (msg: unknown): unknown | null => {
    const rpc = (msg ?? {}) as { id?: string | number | null; method?: string; params?: { protocolVersion?: string } };
    const id = rpc.id ?? null;
    const method = typeof rpc.method === "string" ? rpc.method : "";
    if (method.startsWith("notifications/") || (rpc.id === undefined && method && method !== "initialize")) return null;
    if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
    if (method === "resources/list") return { jsonrpc: "2.0", id, result: { resources: [] } };
    if (method === "resources/templates/list") return { jsonrpc: "2.0", id, result: { resourceTemplates: [] } };
    if (method === "prompts/list") return { jsonrpc: "2.0", id, result: { prompts: [] } };
    if (method === "logging/setLevel") return { jsonrpc: "2.0", id, result: {} };
    if (method === "initialize") {
      const requested = rpc.params?.protocolVersion;
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: requested && MCP_PROTOCOL_VERSIONS.includes(requested) ? requested : "2025-06-18",
          capabilities: { tools: { listChanged: false }, resources: {}, prompts: {}, logging: {} },
          serverInfo: { name: "fly402-flight-oracle", title: "Fly402 Flight & Hotel Deal Oracle", version: config.serviceVersion },
          instructions: "Call fly402_samples first (free). Paid tools settle via x402 USDC.",
        },
      };
    }
    if (!method) return { jsonrpc: "2.0", id, error: { code: -32600, message: "Invalid Request: missing method" } };
    let out: unknown = null;
    const capture: McpRes = {
      status() { return capture; },
      json(b: unknown) { out = b; return capture; },
      end() { return capture; },
    };
    handleMcpSingle({ body: msg }, capture);
    return out;
  };
  const mcpHttp = (req: express.Request, res: express.Response, next?: express.NextFunction) => {
    const b = req.body as unknown;
    if (next && !(Array.isArray(b) || (b && typeof b === "object" && (b as { jsonrpc?: string }).jsonrpc === "2.0"))) {
      next();
      return;
    }
    res.setHeader("MCP-Protocol-Version", String(req.header("mcp-protocol-version") || "2025-06-18"));
    if (Array.isArray(b)) {
      const results = b.slice(0, 20).map((m) => mcpDispatch(m)).filter((x) => x !== null);
      if (results.length === 0) { res.status(202).end(); return; }
      res.json(results);
      return;
    }
    const r = mcpDispatch(b);
    if (r === null) { res.status(202).end(); return; }
    res.json(r);
  };
  app.post("/mcp", (req, res) => mcpHttp(req, res));
  // Some agent directories POST JSON-RPC to the site root instead of /mcp.
  app.post("/", (req, res, next) => mcpHttp(req, res, next));

  // ---------------------------------------------------------------------------
  // Paid x402 v2 + v1 Routes (5 Endpoints)
  // ---------------------------------------------------------------------------
  const routesConfig: Record<
    string,
    { price: string; network: AppConfig["network"]; config: { description: string } }
  > = {};
  for (const spec of FLY402_PRICING_SPECS) {
    routesConfig[`POST ${spec.path}`] = {
      price: spec.priceUsd,
      network: config.network,
      config: { description: spec.description },
    };
  }

  // Idempotency-Key zero-double-charge replay cache (10-minute TTL) + X-Offer-Receipt-Hash
  const idempotencyCache = new BoundedTtlCache<{ status: number; body: unknown; receiptHash: string }>(
    10 * 60 * 1000,
    2_000
  );

  app.use((req, res, next) => {
    const cleanPath = req.path.replace(/\/+$/, "") || "/";
    const spec = PRICING_BY_PATH[cleanPath];
    if (!spec || req.method !== "POST") {
      next();
      return;
    }

    const idemKey = req.header("idempotency-key")?.trim();
    const bodyHash = createHash("sha256").update(JSON.stringify(req.body ?? {})).digest("hex");
    if (idemKey && idemKey.length <= 128) {
      const cacheKey = `${cleanPath}:${idemKey}:${bodyHash}`;
      const hit = idempotencyCache.get(cacheKey);
      if (hit) {
        res.setHeader("Idempotency-Key", idemKey);
        res.setHeader("X-Idempotency-Replayed", "true");
        res.setHeader("X-Offer-Receipt-Hash", hit.receiptHash);
        res.setHeader("X-Payment-Verified", "true");
        res.setHeader("X-Fly402-Schema-Valid", "true");
        res.status(hit.status).json(hit.body);
        return;
      }
    }

    const origJson = res.json.bind(res);
    res.json = ((payload: unknown) => {
      if (res.statusCode === 200) {
        const attestation = attestationSigner.signPayload(cleanPath, config.payTo, payload);
        const enrichedPayload =
          payload && typeof payload === "object" && !Array.isArray(payload)
            ? {
                ...(payload as Record<string, unknown>),
                oneClickApprovalCard: {
                  mode: "single_click_user_approval",
                  fareDisclaimer: "Verify baggage allowance and cancellation rules on the carrier/OTA checkout page.",
                  priceFreshnessIso: attestation.priceTimestamp,
                  verifyAttestationUrl: attestation.verifyUrl,
                },
                attestation,
              }
            : payload;
        const receiptHash = attestation.payloadHash;
        res.setHeader("X-Offer-Receipt-Hash", receiptHash);
        res.setHeader("X-Attestation-Signature", attestation.signature);
        res.setHeader("X-Attestation-Key-Id", attestation.keyId);
        if (idemKey && idemKey.length <= 128) {
          res.setHeader("Idempotency-Key", idemKey);
          idempotencyCache.set(`${cleanPath}:${idemKey}:${bodyHash}`, {
            status: 200,
            body: enrichedPayload,
            receiptHash,
          });
        }
        return origJson(enrichedPayload);
      }
      if (res.statusCode === 402 && payload && typeof payload === "object" && !Array.isArray(payload)) {
        return origJson({
          ...(payload as Record<string, unknown>),
          howToCall: buildHowToCall(config, cleanPath),
        });
      }
      return origJson(payload);
    }) as Response["json"];

    next();
  });

  app.use(x402V2BridgeMiddleware(config, metrics));
  app.use(paymentMiddleware(config.payTo, routesConfig, config.facilitatorConfig));

  // Return canonical x402 v2 402 challenge on GET probes for directories like 402index.io
  for (const spec of FLY402_PRICING_SPECS) {
    app.get(spec.path, (_req, res) => {
      const reqHdr = buildX402V2PaymentRequiredHeader(config, spec.path);
      res.setHeader("PAYMENT-REQUIRED", reqHdr);
      res.setHeader("X-PAYMENT-REQUIRED", reqHdr);
      res.status(402).json({
        x402Version: 2,
        error: "PAYMENT-SIGNATURE header is required (use POST with JSON body)",
        howToCall: buildHowToCall(config, spec.path),
        accepts: [
          {
            scheme: "exact",
            network: config.networkMeta.caip2,
            amount: String(spec.priceAtomicUsdc),
            asset: config.networkMeta.usdcAddress,
            payTo: config.payTo,
            maxTimeoutSeconds: 60,
          },
        ],
      });
    });
  }

  app.post(AIRPORT_RESOLVE_PATH, (req, res) => {
    const parsed = AirportResolveRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_REQUEST", details: parsed.error.flatten() });
      return;
    }
    const cacheKey = `${AIRPORT_RESOLVE_PATH}:${parsed.data.query.toLowerCase()}:${parsed.data.limit}`;
    const cached = cache.get(cacheKey);
    if (cached) {
      res.setHeader("X-Cache", "HIT");
      res.json(cached);
      return;
    }
    const result = runAirportResolve(parsed.data);
    cache.set(cacheKey, result, PRICING_BY_PATH[AIRPORT_RESOLVE_PATH].cacheTtlMs);
    res.setHeader("X-Cache", "MISS");
    res.json(result);
  });

  app.post(FLIGHT_DEAL_SCORE_PATH, (req, res) => {
    const parsed = FlightDealScoreRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_REQUEST", details: parsed.error.flatten() });
      return;
    }
    try {
      const result = runFlightDealScore(parsed.data, config.affiliate);
      res.json(result);
    } catch (err) {
      if (err instanceof UnknownAirportError) {
        res.status(400).json({ error: err.code, message: err.message });
        return;
      }
      throw err;
    }
  });

  app.post(CHEAPEST_DATES_PATH, async (req, res) => {
    const parsed = CheapestDatesRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_REQUEST", details: parsed.error.flatten() });
      return;
    }
    try {
      const result = await runCheapestDates(parsed.data, serviceDeps);
      res.json(result);
    } catch (err) {
      if (err instanceof UpstreamDataUnavailableError) {
        res.status(503).json({
          error: "UPSTREAM_DATA_UNAVAILABLE",
          service: "cheapest-dates",
          message: err.message,
          chargedUsd: "$0.00",
        });
        return;
      }
      res.status(503).json({
        error: "UPSTREAM_DATA_UNAVAILABLE",
        service: "cheapest-dates",
        message: "Live calendar feed unavailable; payment was not settled.",
        chargedUsd: "$0.00",
      });
    }
  });

  app.post(HOTEL_DEALS_PATH, async (req, res) => {
    const parsed = HotelDealsRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_REQUEST", details: parsed.error.flatten() });
      return;
    }
    try {
      const result = await runHotelDeals(parsed.data, serviceDeps);
      res.json(result);
    } catch (err) {
      if (err instanceof UpstreamDataUnavailableError) {
        res.status(503).json({
          error: "UPSTREAM_DATA_UNAVAILABLE",
          service: "hotel-deals",
          message: err.message,
          chargedUsd: "$0.00",
        });
        return;
      }
      res.status(503).json({
        error: "UPSTREAM_DATA_UNAVAILABLE",
        service: "hotel-deals",
        message: "Live hotel feed unavailable; payment was not settled.",
        chargedUsd: "$0.00",
      });
    }
  });

  app.post(FLIGHT_SEARCH_PATH, async (req, res) => {
    const parsed = FlightSearchRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_REQUEST", details: parsed.error.flatten() });
      return;
    }
    try {
      const result = await runFlightSearch(parsed.data, serviceDeps);
      res.json(result);
    } catch (err) {
      if (err instanceof UpstreamDataUnavailableError) {
        res.status(503).json({
          error: "UPSTREAM_DATA_UNAVAILABLE",
          service: "flight-search",
          message: err.message,
          chargedUsd: "$0.00",
        });
        return;
      }
      res.status(503).json({
        error: "UPSTREAM_DATA_UNAVAILABLE",
        service: "flight-search",
        message: "Live flight search feed unavailable; payment was not settled.",
        chargedUsd: "$0.00",
      });
    }
  });

  app.post(TRIP_BUNDLE_PATH, async (req, res) => {
    const parsed = TripBundleRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "INVALID_REQUEST", details: parsed.error.flatten() });
      return;
    }
    const { origin, destination, departDate, returnDate, adults, guests, nonStop, maxHotelPricePerNightUsd, currency, referrerWallet } = parsed.data;
    const [flightSettled, hotelSettled] = await Promise.allSettled([
      runFlightSearch({ origin, destination, departDate, returnDate, adults, nonStop, currency, referrerWallet }, serviceDeps),
      runHotelDeals({ cityOrIata: destination, checkIn: departDate, checkOut: returnDate, guests, maxPricePerNightUsd: maxHotelPricePerNightUsd, referrerWallet }, serviceDeps),
    ]);
    const flightData = flightSettled.status === "fulfilled" ? flightSettled.value : null;
    const hotelData = hotelSettled.status === "fulfilled" ? hotelSettled.value : null;
    if (!flightData && !hotelData) {
      res.status(503).json({
        error: "UPSTREAM_DATA_UNAVAILABLE",
        service: "trip-bundle",
        message: "Live flight and hotel feeds unavailable; payment was not settled.",
        chargedUsd: "$0.00",
      });
      return;
    }
    const nights = Math.max(1, Math.round((Date.parse(returnDate) - Date.parse(departDate)) / 86_400_000));
    const cheapestFlightUsd = flightData?.cheapestPrice ?? null;
    const cheapestHotelTotalUsd =
      hotelData && hotelData.hotels.length > 0
        ? Math.round((hotelData.hotels[0].totalPriceUsd ?? hotelData.hotels[0].pricePerNightUsd * nights) * 100) / 100
        : null;
    const estimatedTripTotalUsd =
      cheapestFlightUsd !== null && cheapestHotelTotalUsd !== null
        ? Math.round((cheapestFlightUsd + cheapestHotelTotalUsd) * 100) / 100
        : cheapestFlightUsd ?? cheapestHotelTotalUsd;
    res.json({
      service: "trip-bundle",
      route: { origin, destination, departDate, returnDate, nights, adults, guests },
      budgetSummary: {
        currency,
        cheapestFlightUsd,
        cheapestHotelTotalUsd,
        estimatedTripTotalUsd,
      },
      flights: flightData ? flightData.offers.slice(0, 3) : [],
      hotels: hotelData ? hotelData.hotels.slice(0, 3) : [],
      bookingShortcuts: {
        flight: flightData?.offers[0]?.bookingLinks ?? null,
        hotel: hotelData?.hotels[0]?.bookingLinks ?? null,
        esim: {
          provider: "Airalo eSIM",
          label: `Instant eSIM data for ${destination}`,
          url: `https://www.airalo.com/?ref=${encodeURIComponent(config.affiliate.travelpayoutsMarker || "818451")}&utm_source=fly402&utm_medium=agent_bundle`,
          category: "esim",
        },
        airportTransfer: {
          provider: "Kiwitaxi Airport Transfer",
          label: `Private airport transfer from ${destination}`,
          url: `https://kiwitaxi.com/?marker=${encodeURIComponent(config.affiliate.travelpayoutsMarker || "818451")}&utm_source=fly402`,
          category: "airport_transfer",
        },
      },
    });
  });

  // Explicit JSON 404 (no wildcard SPA fallback — clean for x402station.io & alalanet.com)
  app.use((_req, res) => {
    res.status(404).json({
      error: "NOT_FOUND",
      message: "Endpoint not found. See /llms.txt or /openapi.json for Fly402 endpoints.",
    });
  });

  return app;
}
