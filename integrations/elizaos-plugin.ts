/**
 * Fly402 ElizaOS Plugin — Autonomous Flight & Hotel Deal Oracle (x402 v2 + MCP)
 * Plug into any ElizaOS agent to search flights, hotel deals, and 1-call trip bundles.
 */

export interface Fly402PluginConfig {
  baseUrl?: string;
  referrerWallet?: string;
}

export function createFly402ElizaPlugin(cfg: Fly402PluginConfig = {}) {
  const baseUrl = (cfg.baseUrl || "https://fly.baseguard.xyz").replace(/\/+$/, "");

  return {
    name: "fly402-travel-oracle",
    description:
      "Search live cheap flights, hotel deals, and 1-call flight+hotel trip bundles via Fly402 x402 v2 (Base & Solana USDC) with Paid-on-Proof $0 failure guarantee.",
    actions: [
      {
        name: "FLY402_FREE_FLIGHT_PREVIEW",
        description: "Verify route distance, fair economy benchmark, steal threshold, and direct booking URL for $0.",
        handler: async (params: { origin: string; destination: string }) => {
          const url = `${baseUrl}/api/v1/free-flight-preview?origin=${encodeURIComponent(params.origin)}&destination=${encodeURIComponent(params.destination)}`;
          const res = await fetch(url);
          return await res.json();
        },
      },
      {
        name: "FLY402_TRIP_BUNDLE",
        description: "Fetch a combined flight + live hotel deal bundle with 1-click booking cards ($0.008 USDC).",
        handler: async (params: {
          origin: string;
          destination: string;
          departDate: string;
          returnDate?: string;
          paymentSignature?: string;
        }) => {
          const headers: Record<string, string> = { "Content-Type": "application/json" };
          if (params.paymentSignature) headers["PAYMENT-SIGNATURE"] = params.paymentSignature;
          const res = await fetch(`${baseUrl}/api/v1/trip-bundle`, {
            method: "POST",
            headers,
            body: JSON.stringify({
              origin: params.origin,
              destination: params.destination,
              departDate: params.departDate,
              returnDate: params.returnDate,
              referrerWallet: cfg.referrerWallet,
            }),
          });
          return { status: res.status, data: await res.json() };
        },
      },
      {
        name: "FLY402_HOTEL_DEALS",
        description: "Fetch live hotel prices and deal grades for any city ($0.012 USDC).",
        handler: async (params: {
          city: string;
          checkIn: string;
          checkOut: string;
          guests?: number;
          paymentSignature?: string;
        }) => {
          const headers: Record<string, string> = { "Content-Type": "application/json" };
          if (params.paymentSignature) headers["PAYMENT-SIGNATURE"] = params.paymentSignature;
          const res = await fetch(`${baseUrl}/api/v1/hotel-deals`, {
            method: "POST",
            headers,
            body: JSON.stringify({
              city: params.city,
              checkIn: params.checkIn,
              checkOut: params.checkOut,
              guests: params.guests ?? 2,
              referrerWallet: cfg.referrerWallet,
            }),
          });
          return { status: res.status, data: await res.json() };
        },
      },
    ],
  };
}
