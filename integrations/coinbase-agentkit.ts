/**
 * Fly402 Coinbase AgentKit Action Provider
 * Exposes verified flight search, hotel deals, and trip bundles with Ed25519 JWKS attestations.
 */

export const FLY402_AGENTKIT_ACTIONS = [
  {
    name: "fly402_trust_verify",
    description: "Fetch Fly402 Ed25519-signed SLA & Paid-on-Proof trust scorecard ($0 free).",
    method: "GET",
    url: "https://fly.baseguard.xyz/api/v1/trust",
  },
  {
    name: "fly402_free_flight_preview",
    description: "Get instant route distance, fair benchmark, steal threshold, and tracked booking URL ($0 free).",
    method: "GET",
    url: "https://fly.baseguard.xyz/api/v1/free-flight-preview",
  },
  {
    name: "fly402_trip_bundle",
    description: "Get combined flight + live hotel package with 1-Click Approval cards ($0.008 USDC via x402 v2).",
    method: "POST",
    url: "https://fly.baseguard.xyz/api/v1/trip-bundle",
  },
  {
    name: "fly402_flight_search",
    description: "Search live flight itineraries with deal grades and direct booking links ($0.020 USDC via x402 v2).",
    method: "POST",
    url: "https://fly.baseguard.xyz/api/v1/flight-search",
  },
  {
    name: "fly402_hotel_deals",
    description: "Search live hotel deals with transparent pricing and direct booking links ($0.012 USDC via x402 v2).",
    method: "POST",
    url: "https://fly.baseguard.xyz/api/v1/hotel-deals",
  },
] as const;
