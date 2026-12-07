import express, { type Express, type NextFunction, type Request, type Response } from "express";
import { paymentMiddleware } from "x402-express";
import { BoundedTtlCache } from "./cache.js";
import {
  AIRPORT_RESOLVE_PATH,
  CHEAPEST_DATES_PATH,
  FLIGHT_DEAL_SCORE_PATH,
  FLIGHT_SEARCH_PATH,
  FLY402_PRICING_SPECS,
  HOTEL_DEALS_PATH,
  PRICING_BY_PATH,
  type AppConfig,
} from "./config.js";
import {
  buildAgentCard,
  buildLlmsTxt,
  buildOpenApiSpec,
  buildSkillMarkdown,
  buildWellKnownX402,
} from "./discovery.js";
import { buildFlightAffiliateLinks } from "./affiliate.js";
import { getAirportByIata, haversineDistanceKm } from "./airports.js";
import {
  buildRobotsTxt,
  buildSitemapXml,
  renderGeoGuideHtml,
  renderRoutePageHtml,
} from "./geo.js";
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
} from "./schemas.js";
import {
  buildFreeSamplesPayload,
  computeFlightDealMetrics,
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
};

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
          res.setHeader("PAYMENT-REQUIRED", buildX402V2PaymentRequiredHeader(config, cleanPath));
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
    description: `${spec.description} [x402 Paid: ${spec.priceUsd} USDC on Base Mainnet]`,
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
      "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE, X-Payment-Verified, X-Fly402-Schema-Valid"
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

  const STEAL_HUB_DESTINATIONS: Record<string, string[]> = {
    IST: ["LHR", "CDG", "FCO", "AMS", "DXB", "BCN"],
    LHR: ["IST", "CDG", "BCN", "FCO", "JFK", "DXB"],
    DXB: ["IST", "LHR", "BKK", "FCO", "CDG", "SIN"],
    JFK: ["LHR", "CDG", "FCO", "IST", "BCN", "MIA"],
  };

  app.get("/api/public/steal-deals", async (req, res) => {
    const t0 = Date.now();
    const origin = String(req.query.origin || "IST").trim().toUpperCase().slice(0, 3);
    const cacheKey = `pub:steals:${origin}`;
    const cached = cache.get(cacheKey);
    if (cached) {
      res.json(cached);
      trackFree(req, t0);
      return;
    }

    const dests = STEAL_HUB_DESTINATIONS[origin] ?? STEAL_HUB_DESTINATIONS.IST;
    const fetcher = fetchImpl ?? fetch;
    const token = config.upstream.travelpayoutsApiToken;
    const originAirport = getAirportByIata(origin);
    const deals: Array<{
      origin: string;
      destination: string;
      destinationCity: string;
      airline: string;
      stops: number;
      departDate: string;
      price: number;
      dealGrade: string;
      bookingLinks: ReturnType<typeof buildFlightAffiliateLinks>;
    }> = [];

    if (token) {
      await Promise.all(
        dests.map(async (dest) => {
          try {
            const url = `https://api.travelpayouts.com/aviasales/v3/prices_for_dates?origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}&currency=usd&limit=1&sorting=price&token=${encodeURIComponent(token)}`;
            const r = await fetcher(url, { headers: { Accept: "application/json" } });
            if (!r.ok) return;
            const json = (await r.json()) as {
              data?: Array<{
                price?: number;
                airline?: string;
                transfers?: number;
                departure_at?: string;
              }>;
            };
            const best = json.data?.[0];
            if (!best || typeof best.price !== "number" || best.price <= 0) return;
            const depDate = (best.departure_at || "").slice(0, 10) || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
            const destAirport = getAirportByIata(dest);
            const distKm = originAirport && destAirport ? haversineDistanceKm(originAirport, destAirport) : 2200;
            const score = computeFlightDealMetrics({
              distanceKm: distKm,
              priceUsd: best.price,
              roundTrip: false,
              stops: best.transfers ?? 0,
              cabin: "economy",
            });
            deals.push({
              origin,
              destination: dest,
              destinationCity: destAirport?.city ?? dest,
              airline: best.airline || "Airline",
              stops: best.transfers ?? 0,
              departDate: depDate,
              price: best.price,
              dealGrade: score.dealGrade,
              bookingLinks: buildFlightAffiliateLinks(
                { origin, destination: dest, departDate: depDate, adults: 1 },
                config.affiliate
              ),
            });
          } catch {
            // Skip failed route cleanly
          }
        })
      );
    }

    deals.sort((a, b) => a.price - b.price);
    const payload = { origin, count: deals.length, deals };
    if (deals.length > 0) {
      cache.set(cacheKey, payload, 30 * 60 * 1000);
    }
    res.json(payload);
    trackFree(req, t0);
  });

  const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#070b14"/><path d="M52 18L12 31l15 6 6 15 19-34z" fill="#38bdf8"/><path d="M27 37l25-19-19 34-6-15z" fill="#34d399"/></svg>`;
  app.get(["/favicon.svg", "/favicon.ico"], (_req, res) => {
    res.setHeader("Content-Type", "image/svg+xml");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.send(FAVICON_SVG);
  });

  app.get("/api/v1/health", (req, res) => {
    const t0 = Date.now();
    res.json({
      status: "ok",
      service: config.serviceName,
      version: config.serviceVersion,
      network: config.network,
      caip2: config.networkMeta.caip2,
      payTo: config.payTo,
      endpoints: FLY402_PRICING_SPECS.length,
      mcpTools: 7,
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

  app.get("/api/v1/samples", (req, res) => {
    const t0 = Date.now();
    res.json(buildFreeSamplesPayload(config.publicBaseUrl, config.affiliate));
    trackFree(req, t0);
  });

  app.get("/.well-known/x402.json", (req, res) => {
    const t0 = Date.now();
    res.json(buildWellKnownX402(config));
    trackFree(req, t0);
  });

  app.get(["/.well-known/agent.json", "/.well-known/agent-card.json"], (req, res) => {
    const t0 = Date.now();
    res.json(buildAgentCard(config));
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
  app.post("/mcp", (req, res) => {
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
  });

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

  app.use(x402V2BridgeMiddleware(config, metrics));
  app.use(paymentMiddleware(config.payTo, routesConfig, config.facilitatorConfig));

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
          service: "cheapest-dates",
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
          service: "cheapest-dates",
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

  // Explicit JSON 404 (no wildcard SPA fallback — clean for x402station.io & alalanet.com)
  app.use((_req, res) => {
    res.status(404).json({
      error: "NOT_FOUND",
      message: "Endpoint not found. See /llms.txt or /openapi.json for Fly402 endpoints.",
    });
  });

  return app;
}
