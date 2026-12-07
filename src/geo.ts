import { buildFlightAffiliateLinks } from "./affiliate.js";
import { getAirportByIata, haversineDistanceKm } from "./airports.js";
import type { AppConfig } from "./config.js";
import { computeFlightDealMetrics } from "./services.js";

export interface FeaturedFlightRoute {
  slug: string;
  origin: string;
  destination: string;
  sampleFairUsd: number;
  sampleStealUsd: number;
}

export const FEATURED_FLIGHT_ROUTES: readonly FeaturedFlightRoute[] = [
  { slug: "ist-to-lhr", origin: "IST", destination: "LHR", sampleFairUsd: 185, sampleStealUsd: 115 },
  { slug: "ist-to-cdg", origin: "IST", destination: "CDG", sampleFairUsd: 175, sampleStealUsd: 110 },
  { slug: "ist-to-dxb", origin: "IST", destination: "DXB", sampleFairUsd: 210, sampleStealUsd: 135 },
  { slug: "ist-to-jfk", origin: "IST", destination: "JFK", sampleFairUsd: 540, sampleStealUsd: 380 },
  { slug: "ist-to-fra", origin: "IST", destination: "FRA", sampleFairUsd: 155, sampleStealUsd: 95 },
  { slug: "ist-to-ams", origin: "IST", destination: "AMS", sampleFairUsd: 170, sampleStealUsd: 105 },
  { slug: "ist-to-fco", origin: "IST", destination: "FCO", sampleFairUsd: 145, sampleStealUsd: 90 },
  { slug: "ist-to-bcn", origin: "IST", destination: "BCN", sampleFairUsd: 165, sampleStealUsd: 105 },
  { slug: "ist-to-ayt", origin: "IST", destination: "AYT", sampleFairUsd: 65, sampleStealUsd: 39 },
  { slug: "lhr-to-jfk", origin: "LHR", destination: "JFK", sampleFairUsd: 420, sampleStealUsd: 280 },
  { slug: "lhr-to-dxb", origin: "LHR", destination: "DXB", sampleFairUsd: 390, sampleStealUsd: 260 },
  { slug: "jfk-to-cdg", origin: "JFK", destination: "CDG", sampleFairUsd: 440, sampleStealUsd: 295 },
  { slug: "dxb-to-bkk", origin: "DXB", destination: "BKK", sampleFairUsd: 340, sampleStealUsd: 220 },
  { slug: "sin-to-hnd", origin: "SIN", destination: "HND", sampleFairUsd: 360, sampleStealUsd: 235 },
  { slug: "lax-to-hnd", origin: "LAX", destination: "HND", sampleFairUsd: 620, sampleStealUsd: 430 },
] as const;

export const GEO_GUIDE_SLUGS = [
  "ai-agent-flight-search-x402",
  "mcp-flight-hotel-oracle",
] as const;

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildRobotsTxt(config: AppConfig): string {
  return [
    "# Fly402 — AI-Agent Flight & Hotel Deal Oracle",
    "# Explicitly welcoming all search engines and AI crawlers (ChatGPT, Claude, Gemini, Perplexity, Grok)",
    "User-agent: *",
    "Allow: /",
    "",
    "User-agent: GPTBot",
    "Allow: /",
    "",
    "User-agent: OAI-SearchBot",
    "Allow: /",
    "",
    "User-agent: ClaudeBot",
    "Allow: /",
    "",
    "User-agent: PerplexityBot",
    "Allow: /",
    "",
    "User-agent: Googlebot",
    "Allow: /",
    "",
    "User-agent: Bingbot",
    "Allow: /",
    "",
    `Sitemap: ${config.publicBaseUrl}/sitemap.xml`,
    `# Agent discovery: ${config.publicBaseUrl}/llms.txt`,
    "",
  ].join("\n");
}

export function buildSitemapXml(config: AppConfig): string {
  const today = new Date().toISOString().slice(0, 10);
  const urls: Array<{ loc: string; priority: string; changefreq: string }> = [
    { loc: `${config.publicBaseUrl}/`, priority: "1.0", changefreq: "daily" },
    { loc: `${config.publicBaseUrl}/llms.txt`, priority: "0.9", changefreq: "daily" },
    { loc: `${config.publicBaseUrl}/skill.md`, priority: "0.9", changefreq: "weekly" },
    { loc: `${config.publicBaseUrl}/openapi.json`, priority: "0.9", changefreq: "weekly" },
    { loc: `${config.publicBaseUrl}/api/v1/samples`, priority: "0.8", changefreq: "weekly" },
    ...GEO_GUIDE_SLUGS.map((slug) => ({
      loc: `${config.publicBaseUrl}/guides/${slug}`,
      priority: "0.9",
      changefreq: "weekly",
    })),
    ...FEATURED_FLIGHT_ROUTES.map((r) => ({
      loc: `${config.publicBaseUrl}/routes/${r.slug}`,
      priority: "0.85",
      changefreq: "daily",
    })),
  ];

  const entries = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${esc(u.loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

export function renderRoutePageHtml(slug: string, config: AppConfig): string | null {
  const route = FEATURED_FLIGHT_ROUTES.find((r) => r.slug === slug.toLowerCase());
  if (!route) return null;

  const originA = getAirportByIata(route.origin);
  const destA = getAirportByIata(route.destination);
  if (!originA || !destA) return null;

  const metrics = computeFlightDealMetrics({
    distanceKm: haversineDistanceKm(originA, destA),
    priceUsd: route.sampleStealUsd,
    roundTrip: false,
    stops: 0,
    cabin: "economy",
  });

  const departSample = "2027-04-23";
  const links = buildFlightAffiliateLinks(
    {
      origin: route.origin,
      destination: route.destination,
      departDate: departSample,
      adults: 1,
    },
    config.affiliate
  );

  const pageUrl = `${config.publicBaseUrl}/routes/${route.slug}`;
  const title = `Cheapest ${originA.city} (${route.origin}) to ${destA.city} (${route.destination}) Flights API & MCP — Fly402`;
  const description = `Real-time ${originA.city} (${route.origin}) to ${destA.city} (${route.destination}) flight search API for AI agents via x402 v2 ($0.020 USDC on Base) and Remote MCP. Distance ${metrics.distanceKm} km, STEAL threshold <= $${route.sampleStealUsd}.`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        name: "Fly402 Flight & Hotel Deal Oracle",
        applicationCategory: "TravelApplication",
        operatingSystem: "Any (HTTP x402 v2 + MCP)",
        url: pageUrl,
        offers: {
          "@type": "Offer",
          price: "0.020",
          priceCurrency: "USD",
          description: "Pay-per-call live flight search via x402 USDC on Base Mainnet (zero API keys)",
        },
      },
      {
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: `How can an AI agent search live ${route.origin} to ${route.destination} flights without an API key?`,
            acceptedAnswer: {
              "@type": "Answer",
              text: `Connect to Fly402 Remote MCP (${config.publicBaseUrl}/mcp) or POST ${config.publicBaseUrl}/api/v1/flight-search with {"origin":"${route.origin}","destination":"${route.destination}","departDate":"YYYY-MM-DD"} via x402 v2 ($0.020 USDC on Base Mainnet).`,
            },
          },
          {
            "@type": "Question",
            name: `What is a good flight deal price from ${originA.city} (${route.origin}) to ${destA.city} (${route.destination})?`,
            acceptedAnswer: {
              "@type": "Answer",
              text: `The great-circle distance is ${metrics.distanceKm} km (${metrics.distanceMiles} miles). Fair non-stop economy benchmark is ~$${metrics.expectedFairPriceUsd} USD; fares at or below $${route.sampleStealUsd} USD grade as STEAL.`,
            },
          },
        ],
      },
    ],
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${esc(pageUrl)}" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <style>
    body{margin:0;font-family:ui-sans-serif,system-ui,sans-serif;background:#070b14;color:#e2e8f0;line-height:1.6}
    .wrap{max-width:900px;margin:0 auto;padding:40px 20px 80px}
    .card{background:#0f172a;border:1px solid #1e293b;border-radius:12px;padding:20px;margin:18px 0}
    a{color:#38bdf8} pre{background:#020617;padding:14px;border-radius:8px;overflow:auto;border:1px solid #1e293b}
    .badge{display:inline-block;padding:4px 10px;border-radius:999px;background:#0c4a6e;color:#7dd3fc;font-size:12px;font-weight:600}
  </style>
</head>
<body>
  <div class="wrap">
    <p><a href="/">← Fly402 Home</a> · <a href="/llms.txt">llms.txt</a> · <a href="/openapi.json">OpenAPI</a></p>
    <span class="badge">LIVE x402 v2 + MCP ROUTE ORACLE</span>
    <h1>${esc(originA.city)} (${route.origin}) → ${esc(destA.city)} (${route.destination}) Live Flight API</h1>
    <p>${esc(description)}</p>
    <div class="card">
      <h2>Route Benchmarks</h2>
      <ul>
        <li><strong>Distance:</strong> ${metrics.distanceKm} km (${metrics.distanceMiles} miles)</li>
        <li><strong>Fair Economy Benchmark:</strong> ~$${metrics.expectedFairPriceUsd} USD</li>
        <li><strong>STEAL Grade Threshold:</strong> ≤ $${route.sampleStealUsd} USD (${metrics.centsPerMile}¢ / mile)</li>
        <li><strong>Paid-on-Proof Protection:</strong> HTTP 503 if upstream is unavailable ($0.00 charged)</li>
      </ul>
      <p>Direct tracked booking search: <a href="${esc(links.travelpayouts.url)}" rel="nofollow sponsored">Search ${route.origin}→${route.destination} Flights</a> · <a href="${esc(links.travala.url)}" rel="nofollow sponsored">Book with Crypto (Travala)</a></p>
    </div>
    <div class="card">
      <h2>Call from Any AI Agent (Zero API Keys, $0.020 USDC)</h2>
      <pre>POST ${esc(config.publicBaseUrl)}/api/v1/flight-search
Content-Type: application/json
PAYMENT-SIGNATURE: &lt;x402 v2 Base Mainnet USDC&gt;

{"origin":"${route.origin}","destination":"${route.destination}","departDate":"${departSample}","adults":1}</pre>
      <p><strong>Remote MCP Server (Claude / Cursor / OpenClaw):</strong> <code>${esc(config.publicBaseUrl)}/mcp</code></p>
    </div>
  </div>
</body>
</html>`;
}

export function renderGeoGuideHtml(slug: string, config: AppConfig): string | null {
  if (slug !== "ai-agent-flight-search-x402" && slug !== "mcp-flight-hotel-oracle") {
    return null;
  }

  const isMcp = slug === "mcp-flight-hotel-oracle";
  const pageUrl = `${config.publicBaseUrl}/guides/${slug}`;
  const title = isMcp
    ? "Connect Fly402 Remote MCP Flight & Hotel Server to Claude, Cursor & OpenClaw"
    : "How Autonomous AI Agents Search Live Flights & Hotels Without API Keys (x402 v2)";
  const description = isMcp
    ? "Zero-API-key Remote MCP server (https://fly.baseguard.xyz/mcp) exposing 7 live flight search, cheapest-dates, hotel deals, and IATA tools for AI assistants."
    : "Complete guide to pay-per-call AI travel search using HTTP 402 (x402 v2 USDC on Base Mainnet) with Paid-on-Proof 503 protection and dual booking attribution.";

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: title,
    description,
    url: pageUrl,
    author: { "@type": "Organization", name: "Fly402 / BaseGuard" },
    datePublished: "2026-12-07",
    dateModified: new Date().toISOString().slice(0, 10),
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${esc(pageUrl)}" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <style>
    body{margin:0;font-family:ui-sans-serif,system-ui,sans-serif;background:#070b14;color:#e2e8f0;line-height:1.65}
    .wrap{max-width:860px;margin:0 auto;padding:40px 20px 80px}
    .card{background:#0f172a;border:1px solid #1e293b;border-radius:12px;padding:22px;margin:18px 0}
    a{color:#38bdf8} pre{background:#020617;padding:14px;border-radius:8px;overflow:auto;border:1px solid #1e293b}
  </style>
</head>
<body>
  <div class="wrap">
    <p><a href="/">← Fly402 Home</a> · <a href="/llms.txt">llms.txt</a> · <a href="/api/v1/samples">Free Samples</a></p>
    <h1>${esc(title)}</h1>
    <p>${esc(description)}</p>
    <div class="card">
      <h2>1. Instant Remote MCP Config (Claude / Cursor / OpenClaw)</h2>
      <pre>{
  "mcpServers": {
    "fly402-flights": {
      "url": "${esc(config.publicBaseUrl)}/mcp"
    }
  }
}</pre>
      <p>Or install directly in OpenClaw via ClawHub: <code>clawhub install fly402-flights</code></p>
    </div>
    <div class="card">
      <h2>2. All 5 Paid x402 v2 Travel Endpoints ($0.001–$0.020 USDC)</h2>
      <ul>
        <li><code>POST /api/v1/airport-resolve</code> ($0.001) — 130+ global airports & IATA lookup</li>
        <li><code>POST /api/v1/flight-deal-score</code> ($0.005) — CPM & STEAL/GREAT_DEAL/FAIR grading</li>
        <li><code>POST /api/v1/cheapest-dates</code> ($0.010) — flexible 30-day cheapest calendar</li>
        <li><code>POST /api/v1/hotel-deals</code> ($0.015) — live multi-vendor hotel rates across 35+ hubs</li>
        <li><code>POST /api/v1/flight-search</code> ($0.020) — live flight offers + dual fiat & crypto booking links</li>
      </ul>
    </div>
    <div class="card">
      <h2>3. Popular Live Flight Routes</h2>
      <p>${FEATURED_FLIGHT_ROUTES.map((r) => `<a href="/routes/${r.slug}">${r.origin}→${r.destination}</a>`).join(" · ")}</p>
    </div>
  </div>
</body>
</html>`;
}
