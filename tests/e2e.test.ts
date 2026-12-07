import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { wrapFetchWithPayment } from "x402-fetch";
import { createApp } from "../src/app.js";
import {
  AIRPORT_RESOLVE_PATH,
  CHEAPEST_DATES_PATH,
  FLIGHT_DEAL_SCORE_PATH,
  FLIGHT_SEARCH_PATH,
  FLY402_PRICING_SPECS,
  HOTEL_DEALS_PATH,
  loadConfig,
} from "../src/config.js";
import { startLocalFacilitator } from "../src/local-facilitator.js";
import { MetricsTracker } from "../src/metrics.js";

const ADMIN_KEY = "fly402_test_admin_key";
const REF_WALLET = "0x1111111111111111111111111111111111111111";

function createStubUpstreamFetch(mode: "ok" | "empty"): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (mode === "empty") {
      return new Response(JSON.stringify({ success: true, data: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (url.includes("api.travelpayouts.com/v1/prices/calendar")) {
      return new Response(
        JSON.stringify({
          success: true,
          currency: "usd",
          data: {
            "2026-06-15": {
              origin: "IST",
              destination: "LHR",
              price: 185,
              airline: "TK",
              flight_number: 1985,
              departure_at: "2026-06-15T08:15:00+03:00",
              transfers: 0,
            },
            "2026-06-18": {
              origin: "IST",
              destination: "LHR",
              price: 220,
              airline: "BA",
              flight_number: 675,
              departure_at: "2026-06-18T11:40:00+03:00",
              transfers: 0,
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (url.includes("api.travelpayouts.com/aviasales/v3/prices_for_dates")) {
      return new Response(
        JSON.stringify({
          success: true,
          currency: "usd",
          data: [
            {
              origin: "IST",
              destination: "LHR",
              origin_airport: "IST",
              destination_airport: "LHR",
              price: 195,
              airline: "TK",
              flight_number: "1985",
              departure_at: "2026-06-15T08:15:00+03:00",
              transfers: 0,
              duration: 245,
              link: "/search/IST1506LHR1",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (url.includes("engine.hotellook.com/api/v2/cache.json")) {
      return new Response(
        JSON.stringify([
          {
            hotelId: 901234,
            hotelName: "Soho Boutique Hotel London",
            stars: 4,
            priceFrom: 420,
            priceAvg: 480,
            location: { name: "London", country: "United Kingdom" },
          },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify({ error: "unexpected_url", url }), { status: 404 });
  }) as typeof fetch;
}

describe("Fly402 — Full x402 v2, Dual-Affiliate & MCP E2E Suite", () => {
  let facilitator: Awaited<ReturnType<typeof startLocalFacilitator>>;
  let serverUrl: string;
  let serverClose: () => Promise<void>;
  let emptyServerUrl: string;
  let emptyServerClose: () => Promise<void>;
  let fetchWithPay: typeof fetch;

  beforeAll(async () => {
    facilitator = await startLocalFacilitator();
    const account = privateKeyToAccount(generatePrivateKey());
    fetchWithPay = wrapFetchWithPayment(fetch, account, BigInt(500_000)) as typeof fetch;

    const baseConfig = loadConfig({
      X402_NETWORK: "base-sepolia",
      FACILITATOR_MODE: "custom",
      FACILITATOR_URL: facilitator.url,
      PUBLIC_BASE_URL: "https://fly402.xyz",
      ADMIN_API_KEY: ADMIN_KEY,
      TRAVELPAYOUTS_API_TOKEN: "tp_test_token",
      TRAVELPAYOUTS_MARKER: "599123",
      TRAVALA_REF_ID: "fly402ref",
      METRICS_LOG_PATH: "",
    });

    const app = createApp({
      config: baseConfig,
      metrics: new MetricsTracker(null),
      fetchImpl: createStubUpstreamFetch("ok"),
    });
    const srv = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    serverUrl = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    serverClose = () => new Promise((r) => srv.close(() => r()));

    const emptyApp = createApp({
      config: baseConfig,
      metrics: new MetricsTracker(null),
      fetchImpl: createStubUpstreamFetch("empty"),
    });
    const emptySrv = await new Promise<ReturnType<typeof emptyApp.listen>>((resolve) => {
      const s = emptyApp.listen(0, "127.0.0.1", () => resolve(s));
    });
    emptyServerUrl = `http://127.0.0.1:${(emptySrv.address() as AddressInfo).port}`;
    emptyServerClose = () => new Promise((r) => emptySrv.close(() => r()));
  });

  afterAll(async () => {
    await serverClose();
    await emptyServerClose();
    await facilitator.close();
  });

  it("enforces HTTP 402 with x402 v2 PAYMENT-REQUIRED (extensions.bazaar) and exact pricing on all 5 endpoints", async () => {
    for (const spec of FLY402_PRICING_SPECS) {
      const res = await fetch(`${serverUrl}${spec.path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": "x402-fetch/1.2" },
        body: JSON.stringify({}),
      });
      expect(res.status).toBe(402);
      const pr = res.headers.get("payment-required");
      expect(pr).toBeTruthy();
      const decoded = JSON.parse(Buffer.from(pr!, "base64").toString("utf8"));
      expect(decoded.x402Version).toBe(2);
      expect(decoded.accepts[0].amount).toBe(String(spec.priceAtomicUsdc));
      expect(decoded.extensions?.bazaar?.schema?.input).toBeTruthy();
    }
  });

  it("settles all 5 paid endpoints with PAYMENT-RESPONSE, dual Travelpayouts + Travala links, and referrerWallet attribution", async () => {
    // 1. airport-resolve ($0.001)
    const r1 = await fetchWithPay(`${serverUrl}${AIRPORT_RESOLVE_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: "Istanbul", limit: 3 }),
    });
    expect(r1.status).toBe(200);
    expect(r1.headers.get("payment-response")).toBeTruthy();
    expect(r1.headers.get("x-fly402-schema-valid")).toBe("true");
    expect(r1.headers.get("x-attestation-signature")).toBeTruthy();
    const d1 = (await r1.json()) as {
      matches: Array<{ iata: string }>;
      attestation: { algorithm: string; signature: string; verifyUrl: string };
      oneClickApprovalCard: { mode: string };
    };
    expect(d1.matches.some((m) => m.iata === "IST")).toBe(true);
    expect(d1.attestation?.algorithm).toBe("Ed25519");
    expect(d1.attestation?.signature).toBeTruthy();
    expect(d1.oneClickApprovalCard?.mode).toBe("single_click_user_approval");

    // 2. flight-deal-score ($0.005)
    const r2 = await fetchWithPay(`${serverUrl}${FLIGHT_DEAL_SCORE_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        origin: "IST",
        destination: "LHR",
        priceUsd: 160,
        stops: 0,
        referrerWallet: REF_WALLET,
      }),
    });
    expect(r2.status).toBe(200);
    const d2 = (await r2.json()) as {
      analysis: { dealGrade: string };
      bookingLinks: { travelpayouts: { url: string }; travala: { url: string } };
    };
    expect(["STEAL", "GREAT_DEAL", "FAIR", "OVERPRICED"]).toContain(d2.analysis.dealGrade);
    expect(d2.bookingLinks.travelpayouts.url).toContain("599123");
    expect(d2.bookingLinks.travelpayouts.url.toLowerCase()).toContain(REF_WALLET.toLowerCase().slice(2, 10));
    expect(d2.bookingLinks.travala.url).toContain("fly402ref");

    // 3. cheapest-dates ($0.010)
    const r3 = await fetchWithPay(`${serverUrl}${CHEAPEST_DATES_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ origin: "IST", destination: "LHR", departMonth: "2026-06", referrerWallet: REF_WALLET }),
    });
    expect(r3.status).toBe(200);
    const d3 = (await r3.json()) as { cheapestPrice: number; dates: Array<{ bookingLinks: { travelpayouts: { url: string }; travala: { url: string } } }> };
    expect(d3.dates.length).toBe(2);
    expect(d3.cheapestPrice).toBe(185);
    expect(d3.dates[0].bookingLinks.travelpayouts.url).toContain("599123");
    expect(d3.dates[0].bookingLinks.travala.url).toContain("fly402ref");

    // 4. hotel-deals ($0.015)
    const r4 = await fetchWithPay(`${serverUrl}${HOTEL_DEALS_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cityOrIata: "LHR",
        checkIn: "2026-06-15",
        checkOut: "2026-06-18",
        guests: 2,
        referrerWallet: REF_WALLET,
      }),
    });
    expect(r4.status).toBe(200);
    const d4 = (await r4.json()) as { hotels: Array<{ hotelName: string; bookingLinks: { travelpayouts: { url: string }; travala: { url: string } } }> };
    expect(d4.hotels[0].hotelName).toContain("Soho");
    expect(d4.hotels[0].bookingLinks.travelpayouts.url).toContain("599123");
    expect(d4.hotels[0].bookingLinks.travala.url).toContain("fly402ref");

    // 5. flight-search ($0.020)
    const r5 = await fetchWithPay(`${serverUrl}${FLIGHT_SEARCH_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        origin: "IST",
        destination: "LHR",
        departDate: "2026-06-15",
        adults: 1,
        referrerWallet: REF_WALLET,
      }),
    });
    expect(r5.status).toBe(200);
    const d5 = (await r5.json()) as { cheapestPrice: number; offers: Array<{ bookingLinks: { travelpayouts: { url: string }; travala: { url: string } } }> };
    expect(d5.cheapestPrice).toBe(195);
    expect(d5.offers[0].bookingLinks.travelpayouts.url).toContain("599123");
    expect(d5.offers[0].bookingLinks.travala.url).toContain("fly402ref");
  });

  it("enforces Paid-on-Proof HTTP 503 ($0 charge) when upstream flight/hotel data is unavailable", async () => {
    const res = await fetchWithPay(`${emptyServerUrl}${FLIGHT_SEARCH_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ origin: "IST", destination: "LHR", departDate: "2026-06-15" }),
    });
    expect(res.status).toBe(503);
    const body = (await res.json()) as { error: string; chargedUsd: string };
    expect(body.error).toBe("UPSTREAM_DATA_UNAVAILABLE");
    expect(body.chargedUsd).toBe("$0.00");
  });

  it("exposes 7 MCP tools, 100% consistent OpenAPI + x402 discovery, and forensic metrics", async () => {
    const [x402Res, x402BareRes, jwksRes, openapiRes, samplesRes, mcpRes, metricsUnauth, metricsAuth] = await Promise.all([
      fetch(`${serverUrl}/.well-known/x402.json`).then((r) => r.json()),
      fetch(`${serverUrl}/.well-known/x402`).then((r) => r.json()),
      fetch(`${serverUrl}/.well-known/jwks.json`).then((r) => r.json()),
      fetch(`${serverUrl}/openapi.json`).then((r) => r.json()),
      fetch(`${serverUrl}/api/v1/samples`).then((r) => r.json()),
      fetch(`${serverUrl}/mcp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
      }).then((r) => r.json()),
      fetch(`${serverUrl}/api/v1/metrics`),
      fetch(`${serverUrl}/api/v1/metrics`, { headers: { Authorization: `Bearer ${ADMIN_KEY}` } }).then((r) =>
        r.json()
      ),
    ]);

    expect(x402Res.version).toBe(1);
    expect(x402Res.resources.length).toBe(6);
    expect(x402BareRes.resources.length).toBe(6);
    expect(jwksRes.keys[0].alg).toBe("EdDSA");
    expect(x402Res.endpoints.length).toBe(6);
    for (const spec of FLY402_PRICING_SPECS) {
      const openApiOp = openapiRes.paths[spec.path]?.post;
      expect(openApiOp?.["x-x402"]?.priceUsd ?? openApiOp?.["x-x402-price"]).toBe(spec.priceUsd);
    }
    expect(Object.keys(samplesRes.samples).length).toBe(5);
    expect(mcpRes.result.tools.length).toBe(8);
    expect(metricsUnauth.status).toBe(401);
    expect(metricsAuth.forensic402Summary.totalSettledPayments).toBe(5);
    expect(metricsAuth.referrerAttributionStats.totalAttributedPaidCalls).toBe(4);
  });

  it("serves GEO/AI-search routes (/robots.txt, /sitemap.xml, programmatic /routes/:slug & /guides/:slug with JSON-LD)", async () => {
    const [robots, sitemap, routeHtml, guideHtml] = await Promise.all([
      fetch(`${serverUrl}/robots.txt`).then((r) => r.text()),
      fetch(`${serverUrl}/sitemap.xml`).then((r) => r.text()),
      fetch(`${serverUrl}/routes/ist-to-lhr`).then((r) => r.text()),
      fetch(`${serverUrl}/guides/ai-agent-flight-search-x402`).then((r) => r.text()),
    ]);

    expect(robots).toContain("GPTBot");
    expect(robots).toContain("ClaudeBot");
    expect(robots).toContain("PerplexityBot");
    expect(sitemap).toContain("/routes/ist-to-lhr");
    expect(sitemap).toContain("/guides/mcp-flight-hotel-oracle");
    expect(routeHtml).toContain("application/ld+json");
    expect(routeHtml).toContain("Istanbul (IST)");
    expect(guideHtml).toContain("application/ld+json");
    expect(guideHtml).toContain("clawhub install fly402-flights");

    // Verify human-first travel UI & public search routes
    const [homeHtml, acJson, stealsJson, stealsFeedJson, stealsRssXml] = await Promise.all([
      fetch(`${serverUrl}/`).then((r) => r.text()),
      fetch(`${serverUrl}/api/public/airports?q=ist`).then((r) => r.json()),
      fetch(`${serverUrl}/api/public/steal-deals?origin=IST`).then((r) => r.json()),
      fetch(`${serverUrl}/api/v1/steal-deals/feed.json`).then((r) => r.json()),
      fetch(`${serverUrl}/api/v1/steal-deals/rss.xml`).then((r) => r.text()),
    ]);
    expect(homeHtml).toContain("impact-site-verification");
    expect(homeHtml).toContain("Search Flights");
    expect(homeHtml).toContain("Today's Live Flight Steals");
    expect(acJson.matches.some((m: { iata: string }) => m.iata === "IST")).toBe(true);
    expect(stealsJson.deals.length).toBeGreaterThan(0);
    expect(stealsJson.deals[0].bookingLinks.travelpayouts.url).toContain("599123");
    expect(stealsFeedJson.deals.length).toBeGreaterThan(0);
    expect(stealsRssXml).toContain("<rss version=\"2.0\">");
    expect(stealsRssXml).toContain("Fly402 Daily Flight Steal Deals");

    // Verify ERC-8004, MCP Server Card, AI-Plugin, Trust Profile & Idempotency-Key zero-double-charge
    const [erc8004, mcpCard, aiPlugin, trustProfile] = await Promise.all([
      fetch(`${serverUrl}/.well-known/agent-registration.json`).then((r) => r.json()),
      fetch(`${serverUrl}/.well-known/mcp/server-card.json`).then((r) => r.json()),
      fetch(`${serverUrl}/.well-known/ai-plugin.json`).then((r) => r.json()),
      fetch(`${serverUrl}/api/v1/trust-profile.json`).then((r) => r.json()),
    ]);
    expect(erc8004.type).toContain("eip-8004");
    expect(mcpCard.tools.length).toBe(8);
    expect(aiPlugin.name_for_model).toBe("fly402_travel_oracle");
    const ucpRes = await fetch(`${serverUrl}/.well-known/ucp.json`).then((r) => r.json());
    expect(ucpRes.ucpVersion).toBe("1.0");
    expect(ucpRes.capabilities.tripBundle).toContain("/api/v1/trip-bundle");
    const bundleRes = await fetchWithPay(`${serverUrl}/api/v1/trip-bundle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ origin: "IST", destination: "LHR", departDate: "2026-06-15", returnDate: "2026-06-18", adults: 1, guests: 2 }),
    });
    expect(bundleRes.status).toBe(200);
    const bundleJson = (await bundleRes.json()) as { service: string; budgetSummary: { estimatedTripTotalUsd: number }; flights: unknown[]; hotels: unknown[] };
    expect(bundleJson.service).toBe("trip-bundle");
    expect(bundleJson.budgetSummary.estimatedTripTotalUsd).toBeGreaterThan(0);
    expect(bundleJson.flights.length).toBeGreaterThan(0);
    expect(bundleJson.hotels.length).toBeGreaterThan(0);
    expect(trustProfile.guarantees.paidOnProofZeroDefect).toBe(true);
    expect(trustProfile.guarantees.idempotencyKeySupported).toBe(true);

    // Idempotency-Key replay returns 200 without re-charging (even without PAYMENT-SIGNATURE on retry)
    const idemKey = "idem-test-flight-1";
    const firstPaid = await fetchWithPay(`${serverUrl}${AIRPORT_RESOLVE_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": idemKey },
      body: JSON.stringify({ query: "Paris", limit: 2 }),
    });
    expect(firstPaid.status).toBe(200);
    const receipt1 = firstPaid.headers.get("x-offer-receipt-hash");
    expect(receipt1).toMatch(/^0x[a-f0-9]{64}$/);

    const replayUnpaid = await fetch(`${serverUrl}${AIRPORT_RESOLVE_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": idemKey },
      body: JSON.stringify({ query: "Paris", limit: 2 }),
    });
    expect(replayUnpaid.status).toBe(200);
    expect(replayUnpaid.headers.get("x-idempotency-replayed")).toBe("true");
    expect(replayUnpaid.headers.get("x-offer-receipt-hash")).toBe(receipt1);
  });
});
