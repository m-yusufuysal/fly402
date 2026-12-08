import { buildFlightAffiliateLinks } from "./affiliate.js";
import { getAirportByIata, haversineDistanceKm } from "./airports.js";
import type { AppConfig } from "./config.js";
import { TURKISH_FLIGHT_ROUTES } from "./geo-tr.js";
import { computeFlightDealMetrics } from "./services.js";

export interface FeaturedFlightRoute {
  slug: string;
  origin: string;
  destination: string;
  sampleFairUsd: number;
  sampleStealUsd: number;
}

export const FEATURED_FLIGHT_ROUTES: readonly FeaturedFlightRoute[] = [
  // Turkey & Europe hubs
  { slug: "ist-to-lhr", origin: "IST", destination: "LHR", sampleFairUsd: 185, sampleStealUsd: 115 },
  { slug: "ist-to-cdg", origin: "IST", destination: "CDG", sampleFairUsd: 175, sampleStealUsd: 110 },
  { slug: "ist-to-dxb", origin: "IST", destination: "DXB", sampleFairUsd: 210, sampleStealUsd: 135 },
  { slug: "ist-to-jfk", origin: "IST", destination: "JFK", sampleFairUsd: 540, sampleStealUsd: 380 },
  { slug: "ist-to-fra", origin: "IST", destination: "FRA", sampleFairUsd: 155, sampleStealUsd: 95 },
  { slug: "ist-to-ams", origin: "IST", destination: "AMS", sampleFairUsd: 170, sampleStealUsd: 105 },
  { slug: "ist-to-fco", origin: "IST", destination: "FCO", sampleFairUsd: 145, sampleStealUsd: 90 },
  { slug: "ist-to-bcn", origin: "IST", destination: "BCN", sampleFairUsd: 165, sampleStealUsd: 105 },
  { slug: "ist-to-ayt", origin: "IST", destination: "AYT", sampleFairUsd: 65, sampleStealUsd: 39 },
  { slug: "ist-to-muc", origin: "IST", destination: "MUC", sampleFairUsd: 150, sampleStealUsd: 92 },
  { slug: "ist-to-ber", origin: "IST", destination: "BER", sampleFairUsd: 160, sampleStealUsd: 98 },
  { slug: "ist-to-mad", origin: "IST", destination: "MAD", sampleFairUsd: 185, sampleStealUsd: 118 },
  { slug: "ist-to-mxp", origin: "IST", destination: "MXP", sampleFairUsd: 140, sampleStealUsd: 88 },
  { slug: "ist-to-vie", origin: "IST", destination: "VIE", sampleFairUsd: 135, sampleStealUsd: 85 },
  { slug: "ist-to-zrh", origin: "IST", destination: "ZRH", sampleFairUsd: 165, sampleStealUsd: 104 },
  { slug: "ist-to-ath", origin: "IST", destination: "ATH", sampleFairUsd: 110, sampleStealUsd: 68 },
  { slug: "ist-to-prg", origin: "IST", destination: "PRG", sampleFairUsd: 145, sampleStealUsd: 89 },
  { slug: "ist-to-bud", origin: "IST", destination: "BUD", sampleFairUsd: 130, sampleStealUsd: 79 },
  { slug: "ist-to-lis", origin: "IST", destination: "LIS", sampleFairUsd: 205, sampleStealUsd: 132 },
  { slug: "ist-to-cph", origin: "IST", destination: "CPH", sampleFairUsd: 175, sampleStealUsd: 112 },
  { slug: "ist-to-arn", origin: "IST", destination: "ARN", sampleFairUsd: 180, sampleStealUsd: 115 },
  { slug: "ist-to-doh", origin: "IST", destination: "DOH", sampleFairUsd: 225, sampleStealUsd: 145 },
  { slug: "ist-to-ruh", origin: "IST", destination: "RUH", sampleFairUsd: 215, sampleStealUsd: 138 },
  { slug: "ist-to-cai", origin: "IST", destination: "CAI", sampleFairUsd: 155, sampleStealUsd: 96 },
  { slug: "ist-to-tbs", origin: "IST", destination: "TBS", sampleFairUsd: 120, sampleStealUsd: 74 },
  { slug: "ist-to-gyd", origin: "IST", destination: "GYD", sampleFairUsd: 135, sampleStealUsd: 84 },
  { slug: "ist-to-bkk", origin: "IST", destination: "BKK", sampleFairUsd: 480, sampleStealUsd: 335 },
  { slug: "ist-to-hnd", origin: "IST", destination: "HND", sampleFairUsd: 640, sampleStealUsd: 455 },
  { slug: "ist-to-icn", origin: "IST", destination: "ICN", sampleFairUsd: 590, sampleStealUsd: 415 },
  { slug: "ist-to-sin", origin: "IST", destination: "SIN", sampleFairUsd: 520, sampleStealUsd: 365 },
  { slug: "saw-to-lhr", origin: "SAW", destination: "LHR", sampleFairUsd: 145, sampleStealUsd: 86 },
  { slug: "saw-to-dxb", origin: "SAW", destination: "DXB", sampleFairUsd: 175, sampleStealUsd: 108 },
  { slug: "saw-to-ber", origin: "SAW", destination: "BER", sampleFairUsd: 130, sampleStealUsd: 78 },
  { slug: "saw-to-ams", origin: "SAW", destination: "AMS", sampleFairUsd: 140, sampleStealUsd: 84 },
  { slug: "ayt-to-lhr", origin: "AYT", destination: "LHR", sampleFairUsd: 150, sampleStealUsd: 89 },
  { slug: "ayt-to-fra", origin: "AYT", destination: "FRA", sampleFairUsd: 135, sampleStealUsd: 79 },
  // Europe Intra-Hub & Transatlantic
  { slug: "lhr-to-jfk", origin: "LHR", destination: "JFK", sampleFairUsd: 420, sampleStealUsd: 280 },
  { slug: "lhr-to-dxb", origin: "LHR", destination: "DXB", sampleFairUsd: 390, sampleStealUsd: 260 },
  { slug: "lhr-to-bcn", origin: "LHR", destination: "BCN", sampleFairUsd: 95, sampleStealUsd: 45 },
  { slug: "lhr-to-cdg", origin: "LHR", destination: "CDG", sampleFairUsd: 88, sampleStealUsd: 44 },
  { slug: "lhr-to-ams", origin: "LHR", destination: "AMS", sampleFairUsd: 92, sampleStealUsd: 48 },
  { slug: "lhr-to-fco", origin: "LHR", destination: "FCO", sampleFairUsd: 110, sampleStealUsd: 56 },
  { slug: "lhr-to-lis", origin: "LHR", destination: "LIS", sampleFairUsd: 105, sampleStealUsd: 52 },
  { slug: "lhr-to-dub", origin: "LHR", destination: "DUB", sampleFairUsd: 72, sampleStealUsd: 34 },
  { slug: "lhr-to-lax", origin: "LHR", destination: "LAX", sampleFairUsd: 495, sampleStealUsd: 340 },
  { slug: "lhr-to-sin", origin: "LHR", destination: "SIN", sampleFairUsd: 620, sampleStealUsd: 440 },
  { slug: "lhr-to-hnd", origin: "LHR", destination: "HND", sampleFairUsd: 690, sampleStealUsd: 485 },
  { slug: "lhr-to-bkk", origin: "LHR", destination: "BKK", sampleFairUsd: 560, sampleStealUsd: 390 },
  { slug: "lhr-to-syd", origin: "LHR", destination: "SYD", sampleFairUsd: 980, sampleStealUsd: 695 },
  { slug: "lhr-to-yyz", origin: "LHR", destination: "YYZ", sampleFairUsd: 430, sampleStealUsd: 290 },
  { slug: "lhr-to-cpt", origin: "LHR", destination: "CPT", sampleFairUsd: 640, sampleStealUsd: 455 },
  { slug: "cdg-to-jfk", origin: "CDG", destination: "JFK", sampleFairUsd: 430, sampleStealUsd: 285 },
  { slug: "cdg-to-bcn", origin: "CDG", destination: "BCN", sampleFairUsd: 85, sampleStealUsd: 42 },
  { slug: "cdg-to-fco", origin: "CDG", destination: "FCO", sampleFairUsd: 96, sampleStealUsd: 49 },
  { slug: "cdg-to-dxb", origin: "CDG", destination: "DXB", sampleFairUsd: 380, sampleStealUsd: 255 },
  { slug: "cdg-to-hnd", origin: "CDG", destination: "HND", sampleFairUsd: 680, sampleStealUsd: 475 },
  { slug: "cdg-to-yul", origin: "CDG", destination: "YUL", sampleFairUsd: 410, sampleStealUsd: 275 },
  { slug: "cdg-to-rak", origin: "CDG", destination: "RAK", sampleFairUsd: 115, sampleStealUsd: 58 },
  { slug: "fra-to-jfk", origin: "FRA", destination: "JFK", sampleFairUsd: 450, sampleStealUsd: 305 },
  { slug: "fra-to-bcn", origin: "FRA", destination: "BCN", sampleFairUsd: 98, sampleStealUsd: 49 },
  { slug: "fra-to-dxb", origin: "FRA", destination: "DXB", sampleFairUsd: 365, sampleStealUsd: 245 },
  { slug: "fra-to-sin", origin: "FRA", destination: "SIN", sampleFairUsd: 610, sampleStealUsd: 430 },
  { slug: "fra-to-bkk", origin: "FRA", destination: "BKK", sampleFairUsd: 545, sampleStealUsd: 375 },
  { slug: "ams-to-jfk", origin: "AMS", destination: "JFK", sampleFairUsd: 440, sampleStealUsd: 295 },
  { slug: "ams-to-bcn", origin: "AMS", destination: "BCN", sampleFairUsd: 95, sampleStealUsd: 48 },
  { slug: "ams-to-lis", origin: "AMS", destination: "LIS", sampleFairUsd: 110, sampleStealUsd: 56 },
  { slug: "mad-to-mex", origin: "MAD", destination: "MEX", sampleFairUsd: 580, sampleStealUsd: 405 },
  { slug: "mad-to-bog", origin: "MAD", destination: "BOG", sampleFairUsd: 540, sampleStealUsd: 375 },
  { slug: "mad-to-gru", origin: "MAD", destination: "GRU", sampleFairUsd: 610, sampleStealUsd: 425 },
  { slug: "mad-to-eze", origin: "MAD", destination: "EZE", sampleFairUsd: 680, sampleStealUsd: 475 },
  { slug: "ber-to-bcn", origin: "BER", destination: "BCN", sampleFairUsd: 92, sampleStealUsd: 44 },
  { slug: "ber-to-fco", origin: "BER", destination: "FCO", sampleFairUsd: 88, sampleStealUsd: 42 },
  // North America & Transpacific
  { slug: "jfk-to-cdg", origin: "JFK", destination: "CDG", sampleFairUsd: 440, sampleStealUsd: 295 },
  { slug: "jfk-to-lhr", origin: "JFK", destination: "LHR", sampleFairUsd: 425, sampleStealUsd: 280 },
  { slug: "jfk-to-fco", origin: "JFK", destination: "FCO", sampleFairUsd: 470, sampleStealUsd: 315 },
  { slug: "jfk-to-bcn", origin: "JFK", destination: "BCN", sampleFairUsd: 455, sampleStealUsd: 305 },
  { slug: "jfk-to-lis", origin: "JFK", destination: "LIS", sampleFairUsd: 410, sampleStealUsd: 270 },
  { slug: "jfk-to-cun", origin: "JFK", destination: "CUN", sampleFairUsd: 245, sampleStealUsd: 155 },
  { slug: "jfk-to-mia", origin: "JFK", destination: "MIA", sampleFairUsd: 145, sampleStealUsd: 78 },
  { slug: "jfk-to-lax", origin: "JFK", destination: "LAX", sampleFairUsd: 225, sampleStealUsd: 135 },
  { slug: "jfk-to-hnd", origin: "JFK", destination: "HND", sampleFairUsd: 780, sampleStealUsd: 545 },
  { slug: "lax-to-hnd", origin: "LAX", destination: "HND", sampleFairUsd: 620, sampleStealUsd: 430 },
  { slug: "lax-to-icn", origin: "LAX", destination: "ICN", sampleFairUsd: 610, sampleStealUsd: 420 },
  { slug: "lax-to-syd", origin: "LAX", destination: "SYD", sampleFairUsd: 740, sampleStealUsd: 515 },
  { slug: "lax-to-cun", origin: "LAX", destination: "CUN", sampleFairUsd: 265, sampleStealUsd: 168 },
  { slug: "lax-to-hnl", origin: "LAX", destination: "HNL", sampleFairUsd: 270, sampleStealUsd: 165 },
  { slug: "sfo-to-hnd", origin: "SFO", destination: "HND", sampleFairUsd: 615, sampleStealUsd: 425 },
  { slug: "sfo-to-tpe", origin: "SFO", destination: "TPE", sampleFairUsd: 640, sampleStealUsd: 445 },
  { slug: "sfo-to-sin", origin: "SFO", destination: "SIN", sampleFairUsd: 690, sampleStealUsd: 480 },
  { slug: "ord-to-lhr", origin: "ORD", destination: "LHR", sampleFairUsd: 460, sampleStealUsd: 310 },
  { slug: "mia-to-bog", origin: "MIA", destination: "BOG", sampleFairUsd: 230, sampleStealUsd: 145 },
  { slug: "mia-to-mad", origin: "MIA", destination: "MAD", sampleFairUsd: 480, sampleStealUsd: 325 },
  { slug: "yyz-to-lhr", origin: "YYZ", destination: "LHR", sampleFairUsd: 445, sampleStealUsd: 298 },
  // Middle East & Asia-Pacific Hubs
  { slug: "dxb-to-bkk", origin: "DXB", destination: "BKK", sampleFairUsd: 340, sampleStealUsd: 220 },
  { slug: "dxb-to-lhr", origin: "DXB", destination: "LHR", sampleFairUsd: 385, sampleStealUsd: 255 },
  { slug: "dxb-to-bom", origin: "DXB", destination: "BOM", sampleFairUsd: 180, sampleStealUsd: 112 },
  { slug: "dxb-to-del", origin: "DXB", destination: "DEL", sampleFairUsd: 185, sampleStealUsd: 115 },
  { slug: "dxb-to-sin", origin: "DXB", destination: "SIN", sampleFairUsd: 390, sampleStealUsd: 265 },
  { slug: "dxb-to-mle", origin: "DXB", destination: "MLE", sampleFairUsd: 310, sampleStealUsd: 198 },
  { slug: "dxb-to-dps", origin: "DXB", destination: "DPS", sampleFairUsd: 460, sampleStealUsd: 315 },
  { slug: "sin-to-hnd", origin: "SIN", destination: "HND", sampleFairUsd: 360, sampleStealUsd: 235 },
  { slug: "sin-to-bkk", origin: "SIN", destination: "BKK", sampleFairUsd: 115, sampleStealUsd: 64 },
  { slug: "sin-to-dps", origin: "SIN", destination: "DPS", sampleFairUsd: 120, sampleStealUsd: 68 },
  { slug: "sin-to-syd", origin: "SIN", destination: "SYD", sampleFairUsd: 385, sampleStealUsd: 255 },
  { slug: "icn-to-kix", origin: "ICN", destination: "KIX", sampleFairUsd: 145, sampleStealUsd: 82 },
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
    { loc: `${config.publicBaseUrl}/tr`, priority: "0.9", changefreq: "daily" },
    { loc: `${config.publicBaseUrl}/regions/europe`, priority: "0.9", changefreq: "daily" },
    { loc: `${config.publicBaseUrl}/regions/americas`, priority: "0.9", changefreq: "daily" },
    { loc: `${config.publicBaseUrl}/regions/asia`, priority: "0.9", changefreq: "daily" },
    { loc: `${config.publicBaseUrl}/regions/middle-east`, priority: "0.9", changefreq: "daily" },
    ...TURKISH_FLIGHT_ROUTES.map((r) => ({
      loc: `${config.publicBaseUrl}/tr/${r.slug}`,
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

export const REGION_HUBS: Record<
  string,
  { title: string; subtitle: string; origins: string[] }
> = {
  europe: {
    title: "Europe Cheap Flights & Steal Deals",
    subtitle: "Compare live fares departing London, Paris, Frankfurt, Amsterdam, Madrid, Berlin, and Istanbul across Europe & worldwide.",
    origins: ["LHR", "CDG", "FRA", "AMS", "MAD", "BER", "IST", "SAW", "AYT"],
  },
  americas: {
    title: "US & Americas Cheap Flights & Steal Deals",
    subtitle: "Live transatlantic, transpacific, and domestic flight deals from New York (JFK), Los Angeles (LAX), San Francisco (SFO), Chicago (ORD), Miami (MIA), and Toronto (YYZ).",
    origins: ["JFK", "LAX", "SFO", "ORD", "MIA", "YYZ"],
  },
  asia: {
    title: "Asia-Pacific Cheap Flights & Steal Deals",
    subtitle: "Live flight deals across Singapore (SIN), Tokyo (HND), Seoul (ICN), Bangkok (BKK), Bali (DPS), and Sydney (SYD).",
    origins: ["SIN", "ICN", "HND", "BKK", "SYD"],
  },
  "middle-east": {
    title: "Middle East Cheap Flights & Steal Deals",
    subtitle: "Live fares from Dubai (DXB), Doha (DOH), Riyadh (RUH), and Istanbul connecting Europe, Asia, and North America.",
    origins: ["DXB", "DOH", "RUH", "IST"],
  },
};

export function renderRegionHubHtml(regionSlug: string, config: AppConfig): string | null {
  const key = regionSlug.toLowerCase();
  const hub = REGION_HUBS[key];
  if (!hub) return null;

  const routes = FEATURED_FLIGHT_ROUTES.filter(
    (r) => hub.origins.includes(r.origin) || hub.origins.includes(r.destination)
  );
  const cards = routes
    .map(
      (r) => `<a class="card" href="/routes/${r.slug}">
        <div class="route">${r.origin} &rarr; ${r.destination}</div>
        <div class="meta">Steal &le; <strong>$${r.sampleStealUsd}</strong> &middot; Fair ~$${r.sampleFairUsd}</div>
        <div class="cta">Compare Live Prices &rarr;</div>
      </a>`
    )
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(hub.title)} — Fly402</title>
  <meta name="description" content="${esc(hub.subtitle)}" />
  <link rel="canonical" href="${esc(config.publicBaseUrl)}/regions/${esc(key)}" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <style>
    body{margin:0;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;line-height:1.6}
    .wrap{max-width:1100px;margin:0 auto;padding:36px 20px 80px}
    .nav{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:24px}
    .pill{padding:7px 14px;border-radius:999px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:0.88rem;font-weight:700;text-decoration:none}
    .pill.active{background:#0369a1;color:#fff;border-color:#0369a1}
    h1{font-size:clamp(1.8rem,3.4vw,2.5rem);margin:0 0 8px}
    .lead{color:#475569;max-width:760px;margin:0 0 24px}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
    .card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:16px;text-decoration:none;color:inherit;display:flex;flex-direction:column;gap:6px}
    .card:hover{border-color:#0369a1}
    .route{font-weight:800;font-size:1.05rem}
    .meta{font-size:0.88rem;color:#475569}
    .cta{font-size:0.85rem;font-weight:700;color:#0369a1}
  </style>
</head>
<body>
  <div class="wrap">
    <div class="nav">
      <a class="pill" href="/">&larr; Fly402 Home</a>
      <a class="pill ${key === "europe" ? "active" : ""}" href="/regions/europe">Europe</a>
      <a class="pill ${key === "americas" ? "active" : ""}" href="/regions/americas">US &amp; Americas</a>
      <a class="pill ${key === "asia" ? "active" : ""}" href="/regions/asia">Asia-Pacific</a>
      <a class="pill ${key === "middle-east" ? "active" : ""}" href="/regions/middle-east">Middle East</a>
      <a class="pill" href="/tr">Türkiye (TR)</a>
    </div>
    <h1>${esc(hub.title)}</h1>
    <p class="lead">${esc(hub.subtitle)}</p>
    <div class="grid">${cards}</div>
  </div>
</body>
</html>`;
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
      <h2>Search Live ${route.origin} &rarr; ${route.destination} Flights</h2>
      <form id="route-search" style="display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin-bottom:14px;">
        <div>
          <label style="display:block;font-size:12px;color:#94a3b8;margin-bottom:4px;">Depart Date</label>
          <input id="r-depart" type="date" value="${departSample}" required style="padding:9px 12px;border-radius:8px;border:1px solid #1e293b;background:#020617;color:#e2e8f0;" />
        </div>
        <div>
          <label style="display:block;font-size:12px;color:#94a3b8;margin-bottom:4px;">Return (Optional)</label>
          <input id="r-return" type="date" style="padding:9px 12px;border-radius:8px;border:1px solid #1e293b;background:#020617;color:#e2e8f0;" />
        </div>
        <button type="submit" style="padding:10px 16px;border-radius:8px;background:#38bdf8;color:#020617;font-weight:700;border:none;cursor:pointer;">Check Live Prices &rarr;</button>
      </form>
      <script>
        (function(){
          var dep = document.getElementById("r-depart");
          if (dep) dep.value = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10);
          var f = document.getElementById("route-search");
          if (f) f.addEventListener("submit", function(e){
            e.preventDefault();
            var d = document.getElementById("r-depart").value;
            var r = document.getElementById("r-return").value;
            window.open("/go/${route.origin}-${route.destination}?depart=" + encodeURIComponent(d) + (r ? "&return=" + encodeURIComponent(r) : ""), "_blank", "noopener");
          });
        })();
      </script>
      <h3>Route Benchmarks</h3>
      <ul>
        <li><strong>Distance:</strong> ${metrics.distanceKm} km (${metrics.distanceMiles} miles)</li>
        <li><strong>Fair Economy Benchmark:</strong> ~$${metrics.expectedFairPriceUsd} USD</li>
        <li><strong>STEAL Grade Threshold:</strong> ≤ $${route.sampleStealUsd} USD (${metrics.centsPerMile}¢ / mile)</li>
        <li><strong>Paid-on-Proof Protection:</strong> HTTP 503 if upstream is unavailable ($0.00 charged)</li>
      </ul>
      <p>Direct tracked booking search: <a href="/go/${route.origin}-${route.destination}" rel="nofollow sponsored">Search ${route.origin}→${route.destination} Flights</a> · <a href="${esc(links.travala.url)}" rel="nofollow sponsored">Book with Crypto (Travala)</a></p>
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
