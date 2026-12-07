import { createFacilitatorConfig } from "@coinbase/x402";
import type { Address } from "viem";
import type { FacilitatorConfig } from "x402/types";

export type SupportedBaseNetwork = "base" | "base-sepolia";

export interface BaseNetworkMeta {
  network: SupportedBaseNetwork;
  caip2: `eip155:${number}`;
  chainId: number;
  usdcAddress: Address;
  usdcEip712Name: string;
  usdcEip712Version: string;
}

export const BASE_NETWORKS: Record<SupportedBaseNetwork, BaseNetworkMeta> = {
  base: {
    network: "base",
    caip2: "eip155:8453",
    chainId: 8453,
    usdcAddress: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    usdcEip712Name: "USD Coin",
    usdcEip712Version: "2",
  },
  "base-sepolia": {
    network: "base-sepolia",
    caip2: "eip155:84532",
    chainId: 84532,
    usdcAddress: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    usdcEip712Name: "USDC",
    usdcEip712Version: "2",
  },
};

export const DEFAULT_PAY_TO: Address = "0xaE4B6B1CbDAe767D27d2C5D906FF578f60b584D5";
export const DEFAULT_PUBLIC_BASE_URL = "https://fly402.xyz";

export const AIRPORT_RESOLVE_PATH = "/api/v1/airport-resolve" as const;
export const FLIGHT_DEAL_SCORE_PATH = "/api/v1/flight-deal-score" as const;
export const CHEAPEST_DATES_PATH = "/api/v1/cheapest-dates" as const;
export const HOTEL_DEALS_PATH = "/api/v1/hotel-deals" as const;
export const FLIGHT_SEARCH_PATH = "/api/v1/flight-search" as const;
export const TRIP_BUNDLE_PATH = "/api/v1/trip-bundle" as const;

export interface EndpointPricingSpec {
  path:
    | typeof AIRPORT_RESOLVE_PATH
    | typeof FLIGHT_DEAL_SCORE_PATH
    | typeof CHEAPEST_DATES_PATH
    | typeof HOTEL_DEALS_PATH
    | typeof FLIGHT_SEARCH_PATH
    | typeof TRIP_BUNDLE_PATH;
  id: string;
  mcpToolName: string;
  priceUsd: string;
  priceAtomicUsdc: number;
  cacheTtlMs: number;
  cacheTtlLabel: string;
  requiresUpstream: boolean;
  description: string;
}

export const FLY402_PRICING_SPECS: readonly EndpointPricingSpec[] = [
  {
    path: AIRPORT_RESOLVE_PATH,
    id: "airport-resolve",
    mcpToolName: "fly402_airport_resolve",
    priceUsd: "$0.001",
    priceAtomicUsdc: 1000,
    cacheTtlMs: 24 * 60 * 60 * 1000,
    cacheTtlLabel: "24h",
    requiresUpstream: false,
    description:
      "Resolve city names, airport names, or partial codes to canonical IATA codes, coordinates, and hub metadata across 130+ global airports (zero API keys).",
  },
  {
    path: FLIGHT_DEAL_SCORE_PATH,
    id: "flight-deal-score",
    mcpToolName: "fly402_flight_deal_score",
    priceUsd: "$0.005",
    priceAtomicUsdc: 5000,
    cacheTtlMs: 15 * 60 * 1000,
    cacheTtlLabel: "15m",
    requiresUpstream: false,
    description:
      "Compute exact Haversine great-circle distance, cents-per-mile (CPM), fair-price benchmark, deal grade (STEAL/GREAT_DEAL/FAIR/OVERPRICED), estimated savings, and dual Travelpayouts + Travala booking links.",
  },
  {
    path: CHEAPEST_DATES_PATH,
    id: "cheapest-dates",
    mcpToolName: "fly402_cheapest_dates",
    priceUsd: "$0.010",
    priceAtomicUsdc: 10000,
    cacheTtlMs: 15 * 60 * 1000,
    cacheTtlLabel: "15m",
    requiresUpstream: true,
    description:
      "Find the cheapest departure dates across a month via Travelpayouts Calendar API or Amadeus fallback, scored with deal grades and dual Travelpayouts + Travala affiliate deep-links.",
  },
  {
    path: HOTEL_DEALS_PATH,
    id: "hotel-deals",
    mcpToolName: "fly402_hotel_deals",
    priceUsd: "$0.015",
    priceAtomicUsdc: 15000,
    cacheTtlMs: 15 * 60 * 1000,
    cacheTtlLabel: "15m",
    requiresUpstream: true,
    description:
      "Fetch live hotel deals for a city or IATA destination via Travelpayouts/Hotellook cache API with nightly deal grades and dual Hotellook + Travala crypto-booking links.",
  },
  {
    path: FLIGHT_SEARCH_PATH,
    id: "flight-search",
    mcpToolName: "fly402_flight_search",
    priceUsd: "$0.020",
    priceAtomicUsdc: 20000,
    cacheTtlMs: 10 * 60 * 1000,
    cacheTtlLabel: "10m",
    requiresUpstream: true,
    description:
      "Search live flight offers via Amadeus Flight Offers Search and/or Travelpayouts Aviasales v3, ranked by price and deal score with dual Travelpayouts + Travala booking links and agent referrer attribution.",
  },
  {
    path: TRIP_BUNDLE_PATH,
    id: "trip-bundle",
    mcpToolName: "fly402_trip_bundle",
    priceUsd: "$0.008",
    priceAtomicUsdc: 8000,
    cacheTtlMs: 10 * 60 * 1000,
    cacheTtlLabel: "10m",
    requiresUpstream: true,
    description:
      "One-call Flight + Live Hotel bundle returning top flight offers, multi-vendor hotel rates, combined trip budget estimate, and 1-click Travelpayouts + Travala booking deep-links.",
  },
] as const;

export const PRICING_BY_PATH: Record<string, EndpointPricingSpec> = Object.fromEntries(
  FLY402_PRICING_SPECS.map((spec) => [spec.path, spec])
);

export type FacilitatorMode = "cdp" | "testnet" | "custom";

export interface AffiliateConfig {
  travelpayoutsMarker: string | null;
  travalaRefId: string | null;
}

export interface UpstreamConfig {
  travelpayoutsApiToken: string | null;
  amadeusClientId: string | null;
  amadeusClientSecret: string | null;
  amadeusEnv: "test" | "production";
}

export interface AppConfig {
  serviceName: string;
  serviceVersion: string;
  port: number;
  publicBaseUrl: string;
  network: SupportedBaseNetwork;
  networkMeta: BaseNetworkMeta;
  payTo: Address;
  facilitatorMode: FacilitatorMode;
  facilitatorConfig: FacilitatorConfig;
  affiliate: AffiliateConfig;
  upstream: UpstreamConfig;
  adminApiKey: string | null;
  metricsLogPath: string;
}

function normalizeBaseUrl(raw?: string): string {
  const trimmed = (raw || DEFAULT_PUBLIC_BASE_URL).trim();
  return trimmed.replace(/\/+$/, "");
}

function cleanEnv(raw?: string): string | null {
  const trimmed = raw?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const rawNetwork = (env.X402_NETWORK || "base").trim().toLowerCase();
  const network: SupportedBaseNetwork =
    rawNetwork === "base-sepolia" ? "base-sepolia" : "base";
  const networkMeta = BASE_NETWORKS[network];

  const payTo = (cleanEnv(env.X402_PAY_TO) || DEFAULT_PAY_TO) as Address;
  const publicBaseUrl = normalizeBaseUrl(env.PUBLIC_BASE_URL);
  const port = Number(env.PORT || 4022);

  const customFacilitatorUrl = cleanEnv(env.FACILITATOR_URL);
  const requestedMode = (env.FACILITATOR_MODE || (network === "base" ? "cdp" : "testnet"))
    .trim()
    .toLowerCase();

  let facilitatorMode: FacilitatorMode = "cdp";
  let facilitatorConfig: FacilitatorConfig;

  if (customFacilitatorUrl || requestedMode === "custom") {
    facilitatorMode = "custom";
    facilitatorConfig = {
      url: (customFacilitatorUrl || "https://x402.org/facilitator") as `${string}://${string}`,
    };
  } else if (requestedMode === "testnet" || network === "base-sepolia") {
    facilitatorMode = "testnet";
    facilitatorConfig = {
      url: "https://x402.org/facilitator" as `${string}://${string}`,
    };
  } else {
    facilitatorMode = "cdp";
    const cdpId = cleanEnv(env.CDP_API_KEY_ID) ?? undefined;
    const cdpSecret = cleanEnv(env.CDP_API_KEY_SECRET) ?? undefined;
    facilitatorConfig = createFacilitatorConfig(cdpId, cdpSecret) as FacilitatorConfig;
  }

  const rawAmadeusEnv = (env.AMADEUS_ENV || "test").trim().toLowerCase();
  const amadeusEnv: "test" | "production" =
    rawAmadeusEnv === "production" || rawAmadeusEnv === "prod" ? "production" : "test";

  return {
    serviceName: "Fly402",
    serviceVersion: "1.0.0",
    port: Number.isFinite(port) && port > 0 ? port : 4022,
    publicBaseUrl,
    network,
    networkMeta,
    payTo,
    facilitatorMode,
    facilitatorConfig,
    affiliate: {
      travelpayoutsMarker: cleanEnv(env.TRAVELPAYOUTS_MARKER),
      travalaRefId: cleanEnv(env.TRAVALA_REF_ID),
    },
    upstream: {
      travelpayoutsApiToken: cleanEnv(env.TRAVELPAYOUTS_API_TOKEN),
      amadeusClientId: cleanEnv(env.AMADEUS_CLIENT_ID),
      amadeusClientSecret: cleanEnv(env.AMADEUS_CLIENT_SECRET),
      amadeusEnv,
    },
    adminApiKey: cleanEnv(env.ADMIN_API_KEY),
    metricsLogPath: cleanEnv(env.METRICS_LOG_PATH) || "./data/metrics.jsonl",
  };
}
