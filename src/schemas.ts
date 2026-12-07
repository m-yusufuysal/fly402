import { createHash } from "node:crypto";
import { z } from "zod";

const IataCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{3}$/, "Must be a valid 3-letter IATA airport code (e.g., IST, LHR, JFK)")
  .transform((v) => v.toUpperCase());

const IsoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Must be a valid ISO date (YYYY-MM-DD)");

const IsoMonthSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}$/, "Must be a valid month (YYYY-MM)");

const ReferrerWalletSchema = z
  .string()
  .trim()
  .min(3)
  .max(66)
  .regex(/^(0x[a-fA-F0-9]{40}|[a-zA-Z0-9_-]{3,64})$/, "Must be an EVM 0x address or alphanumeric agent ID")
  .optional();

export const CabinClassSchema = z
  .enum(["economy", "premium_economy", "business", "first"])
  .default("economy");

export type CabinClass = z.infer<typeof CabinClassSchema>;

// 1. POST /api/v1/airport-resolve ($0.001)
export const AirportResolveRequestSchema = z.object({
  query: z.string().trim().min(1, "query is required").max(100),
  limit: z.number().int().min(1).max(10).default(5),
});
export type AirportResolveRequest = z.infer<typeof AirportResolveRequestSchema>;

// 2. POST /api/v1/flight-deal-score ($0.005)
export const FlightDealScoreRequestSchema = z.object({
  origin: IataCodeSchema,
  destination: IataCodeSchema,
  priceUsd: z.number().positive("priceUsd must be > 0").max(100_000),
  roundTrip: z.boolean().default(false),
  stops: z.number().int().min(0).max(5).default(0),
  cabin: CabinClassSchema,
  referrerWallet: ReferrerWalletSchema,
});
export type FlightDealScoreRequest = z.infer<typeof FlightDealScoreRequestSchema>;

// 3. POST /api/v1/cheapest-dates ($0.010)
export const CheapestDatesRequestSchema = z.object({
  origin: IataCodeSchema,
  destination: IataCodeSchema,
  departMonth: IsoMonthSchema.optional(),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/, "Currency must be a 3-letter ISO code")
    .default("USD")
    .transform((v) => v.toUpperCase()),
  directOnly: z.boolean().default(false),
  referrerWallet: ReferrerWalletSchema,
});
export type CheapestDatesRequest = z.infer<typeof CheapestDatesRequestSchema>;

// 4. POST /api/v1/hotel-deals ($0.015)
export const HotelDealsRequestSchema = z
  .object({
    cityOrIata: z.string().trim().min(2, "cityOrIata is required").max(80),
    checkIn: IsoDateSchema,
    checkOut: IsoDateSchema,
    guests: z.number().int().min(1).max(10).default(2),
    maxPricePerNightUsd: z.number().positive().max(50_000).optional(),
    referrerWallet: ReferrerWalletSchema,
  })
  .refine((data) => data.checkOut > data.checkIn, {
    message: "checkOut must be after checkIn",
    path: ["checkOut"],
  });
export type HotelDealsRequest = z.infer<typeof HotelDealsRequestSchema>;

// 5. POST /api/v1/flight-search ($0.020)
export const FlightSearchRequestSchema = z
  .object({
    origin: IataCodeSchema,
    destination: IataCodeSchema,
    departDate: IsoDateSchema,
    returnDate: IsoDateSchema.optional(),
    adults: z.number().int().min(1).max(9).default(1),
    nonStop: z.boolean().default(false),
    maxPriceUsd: z.number().positive().max(100_000).optional(),
    currency: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{3}$/, "Currency must be a 3-letter ISO code")
      .default("USD")
      .transform((v) => v.toUpperCase()),
    referrerWallet: ReferrerWalletSchema,
  })
  .refine((data) => !data.returnDate || data.returnDate >= data.departDate, {
    message: "returnDate must be on or after departDate",
    path: ["returnDate"],
  });
export type FlightSearchRequest = z.infer<typeof FlightSearchRequestSchema>;

// 6. POST /api/v1/trip-bundle ($0.008)
export const TripBundleRequestSchema = z
  .object({
    origin: IataCodeSchema,
    destination: IataCodeSchema,
    departDate: IsoDateSchema,
    returnDate: IsoDateSchema,
    adults: z.number().int().min(1).max(9).default(1),
    guests: z.number().int().min(1).max(10).default(2),
    nonStop: z.boolean().default(false),
    maxHotelPricePerNightUsd: z.number().positive().max(50_000).optional(),
    currency: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{3}$/, "Currency must be a 3-letter ISO code")
      .default("USD")
      .transform((v) => v.toUpperCase()),
    referrerWallet: ReferrerWalletSchema,
  })
  .refine((data) => data.returnDate > data.departDate, {
    message: "returnDate (hotel check-out) must be after departDate (hotel check-in)",
    path: ["returnDate"],
  });
export type TripBundleRequest = z.infer<typeof TripBundleRequestSchema>;

// ---------------------------------------------------------------------------
// JSON Schemas for x402 v2 Bazaar & OpenAPI 3.1
// ---------------------------------------------------------------------------
export const AIRPORT_RESOLVE_INPUT_SCHEMA = {
  bodyType: "json" as const,
  bodyFields: {
    query: { type: "string", description: "City name, airport name, or IATA code (e.g., Istanbul, LHR, Tokyo)", required: true },
    limit: { type: "number", description: "Max results (default 5, max 10)", required: false },
  },
};

export const FLIGHT_DEAL_SCORE_INPUT_SCHEMA = {
  bodyType: "json" as const,
  bodyFields: {
    origin: { type: "string", description: "3-letter origin IATA code (e.g., IST)", required: true },
    destination: { type: "string", description: "3-letter destination IATA code (e.g., LHR)", required: true },
    priceUsd: { type: "number", description: "Quoted ticket price in USD", required: true },
    roundTrip: { type: "boolean", description: "Whether the fare is round-trip (default false)", required: false },
    stops: { type: "number", description: "Number of stops (default 0)", required: false },
    cabin: { type: "string", description: "economy | premium_economy | business | first", required: false },
    referrerWallet: { type: "string", description: "Optional agent 0x wallet for sub_id affiliate attribution", required: false },
  },
};

export const CHEAPEST_DATES_INPUT_SCHEMA = {
  bodyType: "json" as const,
  bodyFields: {
    origin: { type: "string", description: "3-letter origin IATA code (e.g., IST)", required: true },
    destination: { type: "string", description: "3-letter destination IATA code (e.g., CDG)", required: true },
    departMonth: { type: "string", description: "Optional target month (YYYY-MM)", required: false },
    currency: { type: "string", description: "3-letter currency code (default USD)", required: false },
    directOnly: { type: "boolean", description: "Filter to nonstop flights only (default false)", required: false },
    referrerWallet: { type: "string", description: "Optional agent 0x wallet for sub_id affiliate attribution", required: false },
  },
};

export const HOTEL_DEALS_INPUT_SCHEMA = {
  bodyType: "json" as const,
  bodyFields: {
    cityOrIata: { type: "string", description: "City name or 3-letter IATA code (e.g., Istanbul, PAR, DXB)", required: true },
    checkIn: { type: "string", description: "Check-in date (YYYY-MM-DD)", required: true },
    checkOut: { type: "string", description: "Check-out date (YYYY-MM-DD)", required: true },
    guests: { type: "number", description: "Number of guests (default 2)", required: false },
    maxPricePerNightUsd: { type: "number", description: "Optional max nightly rate in USD", required: false },
    referrerWallet: { type: "string", description: "Optional agent 0x wallet for sub_id affiliate attribution", required: false },
  },
};

export const FLIGHT_SEARCH_INPUT_SCHEMA = {
  bodyType: "json" as const,
  bodyFields: {
    origin: { type: "string", description: "3-letter origin IATA code (e.g., IST)", required: true },
    destination: { type: "string", description: "3-letter destination IATA code (e.g., LHR)", required: true },
    departDate: { type: "string", description: "Departure date (YYYY-MM-DD)", required: true },
    returnDate: { type: "string", description: "Optional return date (YYYY-MM-DD)", required: false },
    adults: { type: "number", description: "Number of adult passengers (default 1)", required: false },
    nonStop: { type: "boolean", description: "Nonstop flights only (default false)", required: false },
    maxPriceUsd: { type: "number", description: "Optional maximum price in USD", required: false },
    currency: { type: "string", description: "3-letter currency code (default USD)", required: false },
    referrerWallet: { type: "string", description: "Optional agent 0x wallet for sub_id affiliate attribution", required: false },
  },
};

export const TRIP_BUNDLE_INPUT_SCHEMA = {
  bodyType: "json" as const,
  bodyFields: {
    origin: { type: "string", description: "3-letter origin IATA code (e.g., IST)", required: true },
    destination: { type: "string", description: "3-letter destination IATA code (e.g., LHR)", required: true },
    departDate: { type: "string", description: "Outbound flight & hotel check-in date (YYYY-MM-DD)", required: true },
    returnDate: { type: "string", description: "Return flight & hotel check-out date (YYYY-MM-DD)", required: true },
    adults: { type: "number", description: "Number of adult flight passengers (default 1)", required: false },
    guests: { type: "number", description: "Number of hotel guests (default 2)", required: false },
    nonStop: { type: "boolean", description: "Nonstop flights only (default false)", required: false },
    maxHotelPricePerNightUsd: { type: "number", description: "Optional max hotel nightly rate in USD", required: false },
    referrerWallet: { type: "string", description: "Optional agent 0x wallet for sub_id affiliate attribution", required: false },
  },
};

export interface Sha256Attestation {
  algorithm: "sha256";
  payloadHash: `0x${string}`;
  generatedAt: string;
}

export function computeSha256Attestation(payload: unknown, generatedAt = new Date().toISOString()): Sha256Attestation {
  const canonical = JSON.stringify(payload);
  const hash = createHash("sha256").update(canonical).digest("hex");
  return {
    algorithm: "sha256",
    payloadHash: `0x${hash}`,
    generatedAt,
  };
}
