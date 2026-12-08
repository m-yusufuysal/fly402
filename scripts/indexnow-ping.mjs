#!/usr/bin/env node
/**
 * Submit all Fly402 sitemap URLs (homepage + 105 route pages + guides) to IndexNow
 * (Bing, Yandex, Seznam, Naver, AI Search).
 * Usage: node scripts/indexnow-ping.mjs
 */

const HOST = "fly.baseguard.xyz";
const KEY = "fly402indexnowkey2026baseguard";
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;
const SITEMAP_URL = `https://${HOST}/sitemap.xml`;

async function main() {
  const xml = await (await fetch(SITEMAP_URL)).text();
  const urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]);
  if (urls.length === 0) {
    throw new Error("No URLs found in sitemap.xml");
  }
  console.log(`Submitting ${urls.length} URLs to IndexNow...`);
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: HOST,
      key: KEY,
      keyLocation: KEY_LOCATION,
      urlList: urls,
    }),
  });
  const text = await res.text();
  console.log(`IndexNow status: ${res.status} ${res.statusText} ${text}`);
  if (!res.ok) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
