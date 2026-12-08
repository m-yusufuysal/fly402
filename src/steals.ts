import { buildFlightAffiliateLinks } from "./affiliate.js";
import { getAirportByIata, haversineDistanceKm } from "./airports.js";
import type { BoundedTtlCache } from "./cache.js";
import type { AppConfig } from "./config.js";
import { computeFlightDealMetrics } from "./services.js";

export const STEAL_HUB_DESTINATIONS: Record<string, string[]> = {
  IST: ["LHR", "CDG", "FCO", "AMS", "DXB", "BCN"],
  LHR: ["IST", "CDG", "BCN", "FCO", "JFK", "DXB"],
  DXB: ["IST", "LHR", "BKK", "FCO", "CDG", "SIN"],
  JFK: ["LHR", "CDG", "FCO", "IST", "BCN", "MIA"],
};

export interface StealDealItem {
  origin: string;
  destination: string;
  destinationCity: string;
  airline: string;
  stops: number;
  departDate: string;
  price: number;
  dealGrade: string;
  dealScore: number;
  bookingLinks: ReturnType<typeof buildFlightAffiliateLinks>;
}

export async function getHubStealDeals(
  originRaw: string,
  config: AppConfig,
  cache: BoundedTtlCache<unknown>,
  fetchImpl?: typeof fetch
): Promise<{ origin: string; count: number; deals: StealDealItem[] }> {
  const origin = originRaw.trim().toUpperCase().slice(0, 3) || "IST";
  const cacheKey = `pub:steals:${origin}`;
  const cached = cache.get(cacheKey) as { origin: string; count: number; deals: StealDealItem[] } | undefined;
  if (cached) return cached;

  const dests = STEAL_HUB_DESTINATIONS[origin] ?? STEAL_HUB_DESTINATIONS.IST;
  const fetcher = fetchImpl ?? fetch;
  const token = config.upstream.travelpayoutsApiToken;
  const originAirport = getAirportByIata(origin);
  const deals: StealDealItem[] = [];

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
              link?: string;
            }>;
          };
          const best = json.data?.[0];
          if (!best || typeof best.price !== "number" || best.price <= 0) return;
          const depDate =
            (best.departure_at || "").slice(0, 10) ||
            new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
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
            dealScore: score.dealScore,
            bookingLinks: buildFlightAffiliateLinks(
              { origin, destination: dest, departDate: depDate, adults: 1, aviasalesDirectLink: best.link },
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
  return payload;
}

export async function getAllHubStealDeals(
  config: AppConfig,
  cache: BoundedTtlCache<unknown>,
  fetchImpl?: typeof fetch
): Promise<StealDealItem[]> {
  const hubs = Object.keys(STEAL_HUB_DESTINATIONS);
  const results = await Promise.all(hubs.map((hub) => getHubStealDeals(hub, config, cache, fetchImpl)));
  const all = results.flatMap((r) => r.deals);
  return all.sort((a, b) => b.dealScore - a.dealScore || a.price - b.price);
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function renderStealDealsRssXml(config: AppConfig, deals: StealDealItem[]): string {
  const now = new Date().toUTCString();
  const items = deals
    .slice(0, 20)
    .map((d) => {
      const link = d.bookingLinks.travelpayouts.url;
      const title = `[${d.dealGrade}] ${d.origin} -> ${d.destination} (${d.destinationCity}) $${d.price} USD (${d.departDate})`;
      const desc = `${d.airline}, ${d.stops === 0 ? "Direct" : `${d.stops} stop(s)`}, Deal Score ${d.dealScore}/100. Book direct or pay with crypto via Fly402.`;
      return `    <item>
      <title>${escapeXml(title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="false">${escapeXml(`${d.origin}-${d.destination}-${d.departDate}-${d.price}`)}</guid>
      <pubDate>${now}</pubDate>
      <description>${escapeXml(desc)}</description>
    </item>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Fly402 Daily Flight Steal Deals</title>
    <link>${escapeXml(config.publicBaseUrl)}</link>
    <description>Live verified cheap flight steals across IST, LHR, DXB, JFK hubs with direct booking links.</description>
    <lastBuildDate>${now}</lastBuildDate>
${items}
  </channel>
</rss>
`;
}

export async function broadcastTopStealDeals(
  config: AppConfig,
  cache: BoundedTtlCache<unknown>,
  fetchImpl?: typeof fetch
): Promise<{ sent: boolean; telegramStatus: number | null; discordStatus: number | null; dealCount: number }> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  const discordUrl = process.env.DISCORD_WEBHOOK_URL?.trim();
  const fetcher = fetchImpl ?? fetch;

  const deals = await getAllHubStealDeals(config, cache, fetchImpl);
  const top = deals.slice(0, 5);
  if (top.length === 0) {
    return { sent: false, telegramStatus: null, discordStatus: null, dealCount: 0 };
  }

  const lines = top.map(
    (d, i) =>
      `${i + 1}. [${d.dealGrade}] ${d.origin} -> ${d.destination} (${d.destinationCity}) — $${d.price} USD | ${d.airline} (${d.stops === 0 ? "Direct" : `${d.stops} stop`}) | ${d.departDate}\n   Book: ${config.publicBaseUrl}/go/${d.origin}-${d.destination}`
  );
  const message = `✈️ Fly402 Today's Top Flight Steals\n\n${lines.join("\n\n")}\n\nAll live deals: ${config.publicBaseUrl}`;

  let telegramStatus: number | null = null;
  let discordStatus: number | null = null;

  if (token && chatId) {
    const tgRes = await fetcher(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
        disable_web_page_preview: true,
      }),
    });
    telegramStatus = tgRes.status;
  }

  if (discordUrl) {
    const dcRes = await fetcher(discordUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: message }),
    });
    discordStatus = dcRes.status;
  }

  return {
    sent: Boolean((telegramStatus && telegramStatus >= 200 && telegramStatus < 300) || (discordStatus && discordStatus >= 200 && discordStatus < 300)),
    telegramStatus,
    discordStatus,
    dealCount: top.length,
  };
}
