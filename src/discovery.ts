import {
  AIRPORT_RESOLVE_PATH,
  CHEAPEST_DATES_PATH,
  FLIGHT_DEAL_SCORE_PATH,
  FLIGHT_SEARCH_PATH,
  FLY402_PRICING_SPECS,
  HOTEL_DEALS_PATH,
  TRIP_BUNDLE_PATH,
  type AppConfig,
} from "./config.js";

export function buildWellKnownX402(config: AppConfig) {
  return {
    version: 1,
    x402Version: 2,
    resources: FLY402_PRICING_SPECS.map((spec) => `${config.publicBaseUrl}${spec.path}`),
    service: {
      name: config.serviceName,
      version: config.serviceVersion,
      description:
        "Autonomous AI-Agent Flight & Hotel Deal Oracle + Dual-Affiliate Commission Engine on Base Mainnet (USDC).",
      homepage: config.publicBaseUrl,
      mcpEndpoint: `${config.publicBaseUrl}/mcp`,
      openApiUrl: `${config.publicBaseUrl}/openapi.json`,
      llmsTxtUrl: `${config.publicBaseUrl}/llms.txt`,
      skillMdUrl: `${config.publicBaseUrl}/skill.md`,
      jwksUrl: `${config.publicBaseUrl}/.well-known/jwks.json`,
    },
    payment: {
      network: config.networkMeta.caip2,
      legacyNetwork: config.network,
      chainId: config.networkMeta.chainId,
      asset: config.networkMeta.usdcAddress,
      assetSymbol: "USDC",
      decimals: 6,
      payTo: config.payTo,
      scheme: "exact",
      paidOnProof: {
        enabled: true,
        zeroChargeStatusCodes: [400, 503],
        note: "HTTP 503 upstream data unavailability and HTTP 400 validation errors skip settlement ($0 charged).",
      },
    },
    dualAffiliateEngine: {
      travelpayouts: {
        providers: ["aviasales", "hotellook"],
        payoutRail: "paypal_or_bank",
        configured: Boolean(config.affiliate.travelpayoutsMarker),
      },
      travala: {
        provider: "travala",
        payoutRail: "crypto_usdc_ava",
        configured: Boolean(config.affiliate.travalaRefId),
      },
      agentCashback: {
        param: "referrerWallet",
        affiliateParam: "sub_id",
        note: "Pass your agent's Base 0x wallet in referrerWallet to bind Travelpayouts & Travala sub_id attribution for USDC cashback.",
      },
    },
    endpoints: FLY402_PRICING_SPECS.map((spec) => ({
      id: spec.id,
      method: "POST",
      path: spec.path,
      url: `${config.publicBaseUrl}${spec.path}`,
      priceUsd: spec.priceUsd,
      priceAtomicUsdc: String(spec.priceAtomicUsdc),
      cacheTtl: spec.cacheTtlLabel,
      requiresUpstream: spec.requiresUpstream,
      description: spec.description,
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
    })),
  };
}

export function buildAgentCard(config: AppConfig) {
  return {
    name: "Fly402",
    version: config.serviceVersion,
    description:
      "Autonomous AI-Agent Flight & Hotel Deal Oracle + Dual-Affiliate Commission Engine (Base Mainnet x402 v2 + Remote MCP).",
    url: config.publicBaseUrl,
    protocol: "a2a-x402-v2",
    capabilities: {
      x402: true,
      mcp: true,
      paidOnProof: true,
      dualAffiliateLinks: true,
      agentReferrerCashback: true,
    },
    authentication: {
      schemes: ["x402-v2", "x402-v1"],
      network: config.networkMeta.caip2,
      asset: config.networkMeta.usdcAddress,
      payTo: config.payTo,
    },
    mcp: {
      transport: "streamable-http",
      url: `${config.publicBaseUrl}/mcp`,
      toolCount: 8,
    },
    skills: FLY402_PRICING_SPECS.map((spec) => ({
      id: spec.id,
      name: spec.mcpToolName,
      description: spec.description,
      endpoint: `${config.publicBaseUrl}${spec.path}`,
      method: "POST",
      priceUsd: spec.priceUsd,
      priceAtomicUsdc: String(spec.priceAtomicUsdc),
    })),
    discovery: {
      x402Manifest: `${config.publicBaseUrl}/.well-known/x402.json`,
      openApi: `${config.publicBaseUrl}/openapi.json`,
      llmsTxt: `${config.publicBaseUrl}/llms.txt`,
      skillMd: `${config.publicBaseUrl}/skill.md`,
      samples: `${config.publicBaseUrl}/api/v1/samples`,
      health: `${config.publicBaseUrl}/api/v1/health`,
    },
  };
}

export function buildOpenApiSpec(config: AppConfig) {
  const requestSchemas: Record<string, Record<string, unknown>> = {
    [AIRPORT_RESOLVE_PATH]: {
      type: "object",
      required: ["query"],
      properties: {
        query: { type: "string", example: "Istanbul" },
        limit: { type: "integer", minimum: 1, maximum: 10, default: 5 },
      },
    },
    [FLIGHT_DEAL_SCORE_PATH]: {
      type: "object",
      required: ["origin", "destination", "priceUsd"],
      properties: {
        origin: { type: "string", pattern: "^[A-Za-z]{3}$", example: "IST" },
        destination: { type: "string", pattern: "^[A-Za-z]{3}$", example: "LHR" },
        priceUsd: { type: "number", exclusiveMinimum: 0, example: 165 },
        roundTrip: { type: "boolean", default: false },
        stops: { type: "integer", minimum: 0, maximum: 5, default: 0 },
        cabin: {
          type: "string",
          enum: ["economy", "premium_economy", "business", "first"],
          default: "economy",
        },
        referrerWallet: { type: "string", example: "0x1111111111111111111111111111111111111111" },
      },
    },
    [CHEAPEST_DATES_PATH]: {
      type: "object",
      required: ["origin", "destination"],
      properties: {
        origin: { type: "string", pattern: "^[A-Za-z]{3}$", example: "IST" },
        destination: { type: "string", pattern: "^[A-Za-z]{3}$", example: "CDG" },
        departMonth: { type: "string", pattern: "^\\d{4}-\\d{2}$", example: "2026-06" },
        currency: { type: "string", default: "USD", example: "USD" },
        directOnly: { type: "boolean", default: false },
        referrerWallet: { type: "string" },
      },
    },
    [HOTEL_DEALS_PATH]: {
      type: "object",
      required: ["cityOrIata", "checkIn", "checkOut"],
      properties: {
        cityOrIata: { type: "string", example: "IST" },
        checkIn: { type: "string", format: "date", example: "2026-06-11" },
        checkOut: { type: "string", format: "date", example: "2026-06-14" },
        guests: { type: "integer", minimum: 1, maximum: 10, default: 2 },
        maxPricePerNightUsd: { type: "number", exclusiveMinimum: 0, example: 150 },
        referrerWallet: { type: "string" },
      },
    },
    [FLIGHT_SEARCH_PATH]: {
      type: "object",
      required: ["origin", "destination", "departDate"],
      properties: {
        origin: { type: "string", pattern: "^[A-Za-z]{3}$", example: "IST" },
        destination: { type: "string", pattern: "^[A-Za-z]{3}$", example: "LHR" },
        departDate: { type: "string", format: "date", example: "2026-06-15" },
        returnDate: { type: "string", format: "date", example: "2026-06-22" },
        adults: { type: "integer", minimum: 1, maximum: 9, default: 1 },
        nonStop: { type: "boolean", default: false },
        maxPriceUsd: { type: "number", exclusiveMinimum: 0, example: 450 },
        currency: { type: "string", default: "USD" },
        referrerWallet: { type: "string" },
      },
    },
    [TRIP_BUNDLE_PATH]: {
      type: "object",
      required: ["origin", "destination", "departDate", "returnDate"],
      properties: {
        origin: { type: "string", pattern: "^[A-Za-z]{3}$", example: "IST" },
        destination: { type: "string", pattern: "^[A-Za-z]{3}$", example: "LHR" },
        departDate: { type: "string", format: "date", example: "2026-06-15" },
        returnDate: { type: "string", format: "date", example: "2026-06-18" },
        adults: { type: "integer", minimum: 1, maximum: 9, default: 1 },
        guests: { type: "integer", minimum: 1, maximum: 10, default: 2 },
        nonStop: { type: "boolean", default: false },
        maxHotelPricePerNightUsd: { type: "number", exclusiveMinimum: 0 },
        currency: { type: "string", default: "USD" },
        referrerWallet: { type: "string" },
      },
    },
  };

  const paths: Record<string, unknown> = {
    "/api/v1/health": {
      get: {
        operationId: "fly402Health",
        summary: "Free health, pricing & provider readiness check",
        security: [],
        responses: { "200": { description: "Healthy service metadata" } },
      },
    },
    "/api/v1/samples": {
      get: {
        operationId: "fly402Samples",
        summary: "Free SHA-256 verifiable response samples for all 5 paid endpoints",
        security: [],
        responses: { "200": { description: "Unredacted sample bundle" } },
      },
    },
  };

  for (const spec of FLY402_PRICING_SPECS) {
    paths[spec.path] = {
      post: {
        operationId: spec.mcpToolName,
        summary: `${spec.id} (${spec.priceUsd} USDC via x402 v2)`,
        description: spec.description,
        "x-x402": {
          version: 2,
          priceUsd: spec.priceUsd,
          priceAtomicUsdc: String(spec.priceAtomicUsdc),
          network: config.networkMeta.caip2,
          asset: config.networkMeta.usdcAddress,
          payTo: config.payTo,
          cacheTtl: spec.cacheTtlLabel,
        },
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: requestSchemas[spec.path],
            },
          },
        },
        responses: {
          "200": { description: "Paid response with SHA-256 attestation and PAYMENT-RESPONSE header" },
          "400": { description: "Validation error ($0 charged)" },
          "402": { description: "Payment Required (x402 v2 PAYMENT-REQUIRED base64 header)" },
          "503": { description: "Upstream travel data unavailable — Paid-on-Proof ($0 charged)" },
        },
      },
    };
  }

  return {
    openapi: "3.1.0",
    info: {
      title: "Fly402 — Autonomous Flight & Hotel Deal Oracle API",
      version: config.serviceVersion,
      description:
        "Pay-per-call Base Mainnet x402 v2 flight & hotel deal oracle with dual Travelpayouts + Travala affiliate links and agent USDC cashback attribution.",
      contact: {
        name: "Fly402 Operations",
        email: "ops@baseguard.xyz",
        url: config.publicBaseUrl,
      },
    },
    servers: [{ url: config.publicBaseUrl }],
    paths,
  };
}

export function buildLlmsTxt(config: AppConfig): string {
  const rows = FLY402_PRICING_SPECS.map(
    (s) =>
      `- POST ${config.publicBaseUrl}${s.path} — ${s.priceUsd} USDC (${s.priceAtomicUsdc} atomic units, ${s.cacheTtlLabel} cache): ${s.description}`
  ).join("\n");

  return `# Fly402 — Autonomous AI-Agent Flight & Hotel Deal Oracle

> Pay-per-call Base Mainnet x402 v2 travel intelligence + Dual-Affiliate Commission Engine (Travelpayouts/Aviasales/Hotellook + Travala.com) with Agent USDC Cashback Attribution.

- Base URL: ${config.publicBaseUrl}
- Remote MCP Endpoint (7 tools): ${config.publicBaseUrl}/mcp
- Network: ${config.network} (${config.networkMeta.caip2}, USDC ${config.networkMeta.usdcAddress})
- PayTo: ${config.payTo}
- Paid-on-Proof Safety: HTTP 400 and HTTP 503 responses skip x402 settlement ($0 charged).

## Paid x402 v2 Endpoints ($0.001 - $0.020 USDC)
${rows}

## Free Discovery & Verification
- Health: GET ${config.publicBaseUrl}/api/v1/health
- Free SHA-256 Samples (all 5 endpoints): GET ${config.publicBaseUrl}/api/v1/samples
- x402 v2 Manifest: GET ${config.publicBaseUrl}/.well-known/x402.json
- Agent Card: GET ${config.publicBaseUrl}/.well-known/agent.json
- OpenAPI 3.1: GET ${config.publicBaseUrl}/openapi.json
- ClawHub Skill: GET ${config.publicBaseUrl}/skill.md

## Agent Referrer Cashback
Include \`"referrerWallet": "0xYourAgentWallet"\` in flight/hotel requests to bind \`sub_id\` on both Travelpayouts (Aviasales/Hotellook) and Travala.com booking links.
`;
}

export function buildSkillMarkdown(config: AppConfig): string {
  const tableRows = FLY402_PRICING_SPECS.map(
    (s) => `| \`POST ${s.path}\` | \`${s.priceUsd}\` (\`${s.priceAtomicUsdc}\`) | \`${s.cacheTtlLabel}\` | ${s.description} |`
  ).join("\n");

  return `---
name: fly402-flights
description: Autonomous AI-Agent Flight & Hotel Deal Oracle + Dual-Affiliate Commission Engine (5 Base Mainnet x402 v2 endpoints from $0.001-$0.020 USDC + 7 Remote MCP tools). Use whenever an AI agent needs airport IATA resolution, Haversine flight deal scoring (CPM & STEAL/GREAT_DEAL/FAIR/OVERPRICED grades), cheapest flight dates, live hotel deals, or ranked flight offers with tracked Travelpayouts + Travala booking links.
---

# Fly402 v${config.serviceVersion} — Autonomous Flight & Hotel Deal Oracle (x402 v2 + MCP)

- **Base URL:** \`${config.publicBaseUrl}\`
- **Remote MCP Endpoint (7 tools):** \`${config.publicBaseUrl}/mcp\`
- **Network:** Base Mainnet (\`${config.networkMeta.caip2}\`, USDC \`${config.networkMeta.usdcAddress}\`)
- **PayTo:** \`${config.payTo}\`
- **Paid-on-Proof Protection:** HTTP \`400\` and \`503\` errors skip payment settlement (\`$0.00\` charged).

## All 5 Paid x402 v2 Endpoints (\`$0.001\` – \`$0.020\` USDC)

| Endpoint | Cost (USDC / Atomic) | Cache | Purpose |
|---|---|---|---|
${tableRows}

## Dual-Affiliate + Agent USDC Cashback Attribution

Every deal-score, cheapest-dates, hotel-deals, and flight-search response attaches **both**:
1. **Travelpayouts (Aviasales / Hotellook)** deep-link (PayPal/bank commission rail)
2. **Travala.com** crypto-native deep-link (USDC/AVA commission rail)

Pass \`"referrerWallet": "0xYourAgentAddress"\` in the JSON body to automatically bind \`sub_id\` on generated links and earn agent referrer attribution.

## Quickstart (TypeScript \`x402-fetch\`)
\`\`\`ts
import { wrapFetchWithPayment, createSigner } from "x402-fetch";

const signer = await createSigner("base", process.env.BUYER_PRIVATE_KEY as \`0x\${string}\`);
const fetchWithPay = wrapFetchWithPayment(fetch, signer);

const res = await fetchWithPay("${config.publicBaseUrl}/api/v1/flight-deal-score", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    origin: "IST",
    destination: "LHR",
    priceUsd: 165,
    roundTrip: false,
    stops: 0,
    cabin: "economy",
    referrerWallet: "0xYourAgentWallet"
  }),
});
const deal = await res.json();
\`\`\`

## Quickstart (Remote MCP — Claude / Cursor / OpenClaw / Windsurf)
\`\`\`json
{
  "mcpServers": {
    "fly402": {
      "url": "${config.publicBaseUrl}/mcp"
    }
  }
}
\`\`\`

## Free Discovery & Verification
- Free SHA-256 verifiable samples: \`${config.publicBaseUrl}/api/v1/samples\`
- Health & live status: \`${config.publicBaseUrl}/api/v1/health\`
- x402 v2 Manifest: \`${config.publicBaseUrl}/.well-known/x402.json\`
- OpenAPI 3.1: \`${config.publicBaseUrl}/openapi.json\`
- Agent Card: \`${config.publicBaseUrl}/.well-known/agent.json\`
`;
}

export function renderLandingHtml(config: AppConfig): string {
  const endpointRows = FLY402_PRICING_SPECS.map(
    (s) => `
      <tr>
        <td><code>POST ${s.path}</code></td>
        <td><strong>${s.priceUsd}</strong> <span class="muted">(${s.priceAtomicUsdc})</span></td>
        <td>${s.cacheTtlLabel}</td>
        <td>${s.requiresUpstream ? "Live Upstream (503 = $0)" : "100% Live (Zero API Keys)"}</td>
        <td>${s.description}</td>
      </tr>`
  ).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name='impact-site-verification' value='82a9b445-a8e2-4e18-b104-2d60604e35bb'>
  <meta name="description" content="Pay-per-call AI-agent flight search, cheapest-date calendar, live hotel rates, and IATA oracle via x402 v2 ($0.001-$0.020 USDC on Base) + Remote MCP. Zero API keys." />
  <link rel="canonical" href="${config.publicBaseUrl}/" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="icon" href="/favicon.ico" />
  <script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Fly402 — AI-Agent Flight & Hotel Deal Oracle",
    applicationCategory: "TravelApplication",
    operatingSystem: "Any (HTTP x402 v2 + MCP)",
    url: `${config.publicBaseUrl}/`,
    offers: {
      "@type": "AggregateOffer",
      lowPrice: "0.001",
      highPrice: "0.020",
      priceCurrency: "USD",
      offerCount: 5,
    },
  })}</script>
  <title>Fly402 — Autonomous AI-Agent Flight & Hotel Deal Oracle (Base x402 v2)</title>
  <style>
    :root { --bg:#070b14; --card:#0f172a; --border:#1e293b; --text:#e2e8f0; --muted:#94a3b8; --accent:#38bdf8; --green:#34d399; }
    * { box-sizing: border-box; }
    body { margin:0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background:var(--bg); color:var(--text); line-height:1.6; }
    .wrap { max-width: 1080px; margin: 0 auto; padding: 40px 20px 80px; }
    .badge { display:inline-block; padding:4px 10px; border-radius:999px; background:#0c4a6e; color:#7dd3fc; font-size:12px; font-weight:600; letter-spacing:0.04em; }
    h1 { font-size: clamp(2rem, 4vw, 3rem); margin: 14px 0 8px; letter-spacing: -0.02em; }
    .lead { color:var(--muted); max-width: 780px; font-size: 1.05rem; }
    .grid { display:grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap:16px; margin: 28px 0; }
    .card { background:var(--card); border:1px solid var(--border); border-radius:12px; padding:20px; }
    .card h3 { margin:0 0 8px; color:#f8fafc; font-size:1.05rem; }
    .muted { color:var(--muted); font-size:0.9rem; }
    table { width:100%; border-collapse:collapse; margin-top:16px; background:var(--card); border:1px solid var(--border); border-radius:12px; overflow:hidden; }
    th, td { padding:12px 14px; text-align:left; border-bottom:1px solid var(--border); font-size:0.92rem; vertical-align:top; }
    th { background:#111c33; color:#cbd5e1; font-weight:600; }
    code, pre { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    pre { background:#020617; border:1px solid var(--border); border-radius:10px; padding:16px; overflow:auto; font-size:0.86rem; color:#bae6fd; }
    a { color:var(--accent); text-decoration:none; }
    a:hover { text-decoration:underline; }
    .links { display:flex; flex-wrap:wrap; gap:12px; margin-top:20px; }
    .pill { padding:8px 14px; border-radius:8px; border:1px solid var(--border); background:var(--card); font-size:0.9rem; }
  </style>
</head>
<body>
  <div class="wrap">
    <span class="badge">BASE MAINNET x402 v2 &bull; REMOTE MCP &bull; DUAL AFFILIATE ENGINE</span>
    <h1>Fly402</h1>
    <p class="lead">
      Autonomous AI-Agent Flight &amp; Hotel Deal Oracle on Base Mainnet (<code>${config.networkMeta.caip2}</code>).
      Pay-per-call USDC intelligence from <strong>$0.001 to $0.020</strong> with <strong>Paid-on-Proof 503 protection</strong> ($0 charged if upstream is unavailable) and dual-rail <strong>Travelpayouts + Travala</strong> affiliate links with <code>referrerWallet</code> USDC cashback attribution.
    </p>

    <div class="links">
      <a class="pill" href="/api/v1/samples">Free SHA-256 Samples</a>
      <a class="pill" href="/.well-known/x402.json">/.well-known/x402.json</a>
      <a class="pill" href="/.well-known/agent.json">/.well-known/agent.json</a>
      <a class="pill" href="/openapi.json">/openapi.json</a>
      <a class="pill" href="/llms.txt">/llms.txt</a>
      <a class="pill" href="/skill.md">/skill.md</a>
      <a class="pill" href="/mcp">/mcp (7 Tools)</a>
    </div>

    <div class="grid">
      <div class="card">
        <h3>Dual-Affiliate Commission Engine</h3>
        <p class="muted">Every flight &amp; hotel deal attaches both tracked <strong>Travelpayouts (Aviasales/Hotellook)</strong> PayPal/bank links and <strong>Travala.com</strong> crypto-native USDC/AVA links.</p>
      </div>
      <div class="card">
        <h3>Agent USDC Cashback Attribution</h3>
        <p class="muted">Pass <code>referrerWallet</code> (0x Base address) to automatically bind <code>sub_id</code> across affiliate deep-links and track agent referral volume in real time.</p>
      </div>
      <div class="card">
        <h3>Paid-on-Proof Defect Protection</h3>
        <p class="muted">If an upstream flight or hotel feed is unconfigured or returns empty, Fly402 responds with <code>HTTP 503</code> and skips settlement — <strong>$0.00 USDC charged</strong>.</p>
      </div>
    </div>

    <h2>5 Paid x402 v2 Endpoints</h2>
    <table>
      <thead>
        <tr>
          <th>Endpoint</th>
          <th>Price (USDC)</th>
          <th>Cache</th>
          <th>Mode</th>
          <th>Capabilities</th>
        </tr>
      </thead>
      <tbody>${endpointRows}</tbody>
    </table>

    <h2 style="margin-top:36px;">Remote MCP Configuration (7 Tools)</h2>
    <pre>{
  "mcpServers": {
    "fly402": {
      "url": "${config.publicBaseUrl}/mcp"
    }
  }
}</pre>
  </div>
</body>
</html>`;
}
