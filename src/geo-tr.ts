import { buildFlightAffiliateLinks } from "./affiliate.js";
import { getAirportByIata, haversineDistanceKm } from "./airports.js";
import type { AppConfig } from "./config.js";
import { computeFlightDealMetrics } from "./services.js";

export interface TurkishFlightRoute {
  slug: string;
  enSlug: string;
  origin: string;
  destination: string;
  originTr: string;
  destTr: string;
  sampleFairUsd: number;
  sampleStealUsd: number;
}

export const TURKISH_FLIGHT_ROUTES: readonly TurkishFlightRoute[] = [
  { slug: "istanbul-londra", enSlug: "ist-to-lhr", origin: "IST", destination: "LHR", originTr: "İstanbul", destTr: "Londra", sampleFairUsd: 185, sampleStealUsd: 115 },
  { slug: "istanbul-paris", enSlug: "ist-to-cdg", origin: "IST", destination: "CDG", originTr: "İstanbul", destTr: "Paris", sampleFairUsd: 175, sampleStealUsd: 110 },
  { slug: "istanbul-dubai", enSlug: "ist-to-dxb", origin: "IST", destination: "DXB", originTr: "İstanbul", destTr: "Dubai", sampleFairUsd: 210, sampleStealUsd: 135 },
  { slug: "istanbul-new-york", enSlug: "ist-to-jfk", origin: "IST", destination: "JFK", originTr: "İstanbul", destTr: "New York", sampleFairUsd: 540, sampleStealUsd: 380 },
  { slug: "istanbul-barselona", enSlug: "ist-to-bcn", origin: "IST", destination: "BCN", originTr: "İstanbul", destTr: "Barselona", sampleFairUsd: 165, sampleStealUsd: 105 },
  { slug: "istanbul-roma", enSlug: "ist-to-fco", origin: "IST", destination: "FCO", originTr: "İstanbul", destTr: "Roma", sampleFairUsd: 145, sampleStealUsd: 90 },
  { slug: "istanbul-amsterdam", enSlug: "ist-to-ams", origin: "IST", destination: "AMS", originTr: "İstanbul", destTr: "Amsterdam", sampleFairUsd: 170, sampleStealUsd: 105 },
  { slug: "istanbul-berlin", enSlug: "ist-to-ber", origin: "IST", destination: "BER", originTr: "İstanbul", destTr: "Berlin", sampleFairUsd: 160, sampleStealUsd: 98 },
  { slug: "istanbul-frankfurt", enSlug: "ist-to-fra", origin: "IST", destination: "FRA", originTr: "İstanbul", destTr: "Frankfurt", sampleFairUsd: 155, sampleStealUsd: 95 },
  { slug: "istanbul-munih", enSlug: "ist-to-muc", origin: "IST", destination: "MUC", originTr: "İstanbul", destTr: "Münih", sampleFairUsd: 150, sampleStealUsd: 92 },
  { slug: "istanbul-viyana", enSlug: "ist-to-vie", origin: "IST", destination: "VIE", originTr: "İstanbul", destTr: "Viyana", sampleFairUsd: 135, sampleStealUsd: 85 },
  { slug: "istanbul-zurih", enSlug: "ist-to-zrh", origin: "IST", destination: "ZRH", originTr: "İstanbul", destTr: "Zürih", sampleFairUsd: 165, sampleStealUsd: 104 },
  { slug: "istanbul-prag", enSlug: "ist-to-prg", origin: "IST", destination: "PRG", originTr: "İstanbul", destTr: "Prag", sampleFairUsd: 145, sampleStealUsd: 89 },
  { slug: "istanbul-budapeste", enSlug: "ist-to-bud", origin: "IST", destination: "BUD", originTr: "İstanbul", destTr: "Budapeşte", sampleFairUsd: 130, sampleStealUsd: 79 },
  { slug: "istanbul-atina", enSlug: "ist-to-ath", origin: "IST", destination: "ATH", originTr: "İstanbul", destTr: "Atina", sampleFairUsd: 110, sampleStealUsd: 68 },
  { slug: "istanbul-lizbon", enSlug: "ist-to-lis", origin: "IST", destination: "LIS", originTr: "İstanbul", destTr: "Lizbon", sampleFairUsd: 205, sampleStealUsd: 132 },
  { slug: "istanbul-madrid", enSlug: "ist-to-mad", origin: "IST", destination: "MAD", originTr: "İstanbul", destTr: "Madrid", sampleFairUsd: 185, sampleStealUsd: 118 },
  { slug: "istanbul-milano", enSlug: "ist-to-mxp", origin: "IST", destination: "MXP", originTr: "İstanbul", destTr: "Milano", sampleFairUsd: 140, sampleStealUsd: 88 },
  { slug: "istanbul-kopenhag", enSlug: "ist-to-cph", origin: "IST", destination: "CPH", originTr: "İstanbul", destTr: "Kopenhag", sampleFairUsd: 175, sampleStealUsd: 112 },
  { slug: "istanbul-stockholm", enSlug: "ist-to-arn", origin: "IST", destination: "ARN", originTr: "İstanbul", destTr: "Stockholm", sampleFairUsd: 180, sampleStealUsd: 115 },
  { slug: "istanbul-doha", enSlug: "ist-to-doh", origin: "IST", destination: "DOH", originTr: "İstanbul", destTr: "Doha", sampleFairUsd: 225, sampleStealUsd: 145 },
  { slug: "istanbul-riyad", enSlug: "ist-to-ruh", origin: "IST", destination: "RUH", originTr: "İstanbul", destTr: "Riyad", sampleFairUsd: 215, sampleStealUsd: 138 },
  { slug: "istanbul-kahire", enSlug: "ist-to-cai", origin: "IST", destination: "CAI", originTr: "İstanbul", destTr: "Kahire", sampleFairUsd: 155, sampleStealUsd: 96 },
  { slug: "istanbul-tiflis", enSlug: "ist-to-tbs", origin: "IST", destination: "TBS", originTr: "İstanbul", destTr: "Tiflis", sampleFairUsd: 120, sampleStealUsd: 74 },
  { slug: "istanbul-baku", enSlug: "ist-to-gyd", origin: "IST", destination: "GYD", originTr: "İstanbul", destTr: "Bakü", sampleFairUsd: 135, sampleStealUsd: 84 },
  { slug: "istanbul-bangkok", enSlug: "ist-to-bkk", origin: "IST", destination: "BKK", originTr: "İstanbul", destTr: "Bangkok", sampleFairUsd: 480, sampleStealUsd: 335 },
  { slug: "istanbul-tokyo", enSlug: "ist-to-hnd", origin: "IST", destination: "HND", originTr: "İstanbul", destTr: "Tokyo", sampleFairUsd: 640, sampleStealUsd: 455 },
  { slug: "istanbul-seul", enSlug: "ist-to-icn", origin: "IST", destination: "ICN", originTr: "İstanbul", destTr: "Seul", sampleFairUsd: 590, sampleStealUsd: 415 },
  { slug: "istanbul-singapur", enSlug: "ist-to-sin", origin: "IST", destination: "SIN", originTr: "İstanbul", destTr: "Singapur", sampleFairUsd: 520, sampleStealUsd: 365 },
  { slug: "istanbul-antalya", enSlug: "ist-to-ayt", origin: "IST", destination: "AYT", originTr: "İstanbul", destTr: "Antalya", sampleFairUsd: 65, sampleStealUsd: 39 },
] as const;

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderTurkishHubHtml(config: AppConfig): string {
  const cards = TURKISH_FLIGHT_ROUTES.map(
    (r) => `<a class="card" href="/tr/${r.slug}">
      <div class="route">${esc(r.originTr)} (${r.origin}) &rarr; ${esc(r.destTr)} (${r.destination})</div>
      <div class="meta">Fırsat Eşiği: <strong>$${r.sampleStealUsd}</strong> &middot; Normal: ~$${r.sampleFairUsd}</div>
      <div class="cta">Canlı Fiyatları Gör &rarr;</div>
    </a>`
  ).join("\n");

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>En Ucuz Yurtdışı Uçak Bileti &amp; Otel Fırsatları — Fly402 Türkiye</title>
  <meta name="description" content="İstanbul çıkışlı Londra, Paris, Dubai, New York, Barselona, Roma ve 30 popüler destinasyona en ucuz uçak bileti fırsatlarını gizli komisyon olmadan karşılaştırın." />
  <link rel="canonical" href="${esc(config.publicBaseUrl)}/tr" />
  <link rel="alternate" hreflang="en" href="${esc(config.publicBaseUrl)}/" />
  <link rel="alternate" hreflang="tr" href="${esc(config.publicBaseUrl)}/tr" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <style>
    body{margin:0;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;line-height:1.6}
    .wrap{max-width:1100px;margin:0 auto;padding:36px 20px 80px}
    .top{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:24px}
    a{color:#0369a1;text-decoration:none}
    h1{font-size:clamp(1.8rem,3.5vw,2.6rem);margin:0 0 10px;letter-spacing:-0.02em}
    .lead{color:#475569;max-width:740px;margin:0 0 26px}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px}
    .card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:18px;display:flex;flex-direction:column;gap:8px;transition:transform .15s,border-color .15s}
    .card:hover{transform:translateY(-2px);border-color:#0369a1}
    .route{font-weight:800;font-size:1.05rem;color:#0f172a}
    .meta{font-size:0.9rem;color:#475569}
    .cta{font-size:0.88rem;font-weight:700;color:#0369a1;margin-top:4px}
    .tg{display:inline-block;padding:10px 16px;border-radius:10px;background:#0369a1;color:#fff;font-weight:700}
  </style>
</head>
<body>
  <div class="wrap">
    <div class="top">
      <a href="/"><strong>&larr; Fly402 Ana Sayfa (EN)</strong></a>
      <a class="tg" href="https://t.me/fly402deal" target="_blank" rel="noopener">Telegram Günlük Fırsat Kanalı (@fly402deal)</a>
    </div>
    <h1>En Ucuz Uçak Bileti &amp; Otel Fırsatları (Türkiye)</h1>
    <p class="lead">İstanbul çıkışlı en popüler 30 uluslararası ve yurtiçi rotada canlı havayolu fiyatlarını karşılaştırın. Gizli hizmet bedeli yok, doğrudan rezervasyon linkleri.</p>
    <div class="grid">${cards}</div>
  </div>
</body>
</html>`;
}

export function renderTurkishRouteHtml(slug: string, config: AppConfig): string | null {
  const route = TURKISH_FLIGHT_ROUTES.find((r) => r.slug === slug.toLowerCase());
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

  const departSample = new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10);
  const links = buildFlightAffiliateLinks(
    { origin: route.origin, destination: route.destination, departDate: departSample, adults: 1 },
    config.affiliate
  );

  const pageUrl = `${config.publicBaseUrl}/tr/${route.slug}`;
  const enUrl = `${config.publicBaseUrl}/routes/${route.enSlug}`;
  const title = `${route.originTr} ${route.destTr} En Ucuz Uçak Bileti (${route.origin}→${route.destination}) & Otel — Fly402`;
  const description = `${route.originTr} (${route.origin}) - ${route.destTr} (${route.destination}) arası en ucuz uçak bileti fiyatları. Ortalama fiyat ~$${metrics.expectedFairPriceUsd}, fırsat eşiği $${route.sampleStealUsd} ve altı. Gizli komisyonsuz canlı karşılaştırma.`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: `${route.originTr} - ${route.destTr} uçak bileti ne kadar olunca ucuz sayılır?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: `${route.originTr} (${route.origin}) ile ${route.destTr} (${route.destination}) arası uçuş mesafesi ${metrics.distanceKm} km'dir. Ekonomi sınıfı normal fiyat ~$${metrics.expectedFairPriceUsd} USD civarındadır; $${route.sampleStealUsd} USD ve altındaki biletler FIRSAT (STEAL) sınıfındadır.`,
        },
      },
      {
        "@type": "Question",
        name: `${route.originTr} ${route.destTr} ucuz uçak bileti nasıl bulunur?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: `Fly402 üzerindeki canlı tarih seçiciyle gidiş-dönüş tarihini seçip yüzlerce havayolunu anında karşılaştırabilir veya günlük fırsat bildirimleri için @fly402deal Telegram kanalını takip edebilirsiniz.`,
        },
      },
    ],
  };

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${esc(pageUrl)}" />
  <link rel="alternate" hreflang="tr" href="${esc(pageUrl)}" />
  <link rel="alternate" hreflang="en" href="${esc(enUrl)}" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <style>
    body{margin:0;font-family:ui-sans-serif,system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;line-height:1.6}
    .wrap{max-width:900px;margin:0 auto;padding:36px 20px 80px}
    .card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:22px;margin:18px 0;box-shadow:0 4px 16px rgba(15,23,42,.05)}
    a{color:#0369a1;text-decoration:none}
    .badge{display:inline-block;padding:4px 10px;border-radius:999px;background:#e0f2fe;color:#0369a1;font-size:12px;font-weight:700}
    h1{font-size:clamp(1.7rem,3.2vw,2.4rem);margin:10px 0 8px}
    .form{display:flex;flex-wrap:wrap;gap:12px;align-items:end;margin:16px 0}
    label{display:block;font-size:12px;font-weight:700;color:#475569;margin-bottom:4px}
    input{padding:10px 12px;border-radius:8px;border:1px solid #cbd5e1;font-size:0.95rem}
    button{padding:11px 18px;border-radius:8px;background:#0369a1;color:#fff;font-weight:700;border:none;cursor:pointer;font-size:0.95rem}
    button:hover{background:#075985}
  </style>
</head>
<body>
  <div class="wrap">
    <p><a href="/tr">&larr; Tüm Türkçe Rotalar</a> &middot; <a href="/">Fly402 Ana Sayfa</a> &middot; <a href="${esc(enUrl)}">English Version</a></p>
    <span class="badge">CANLI FİYAT KARŞILAŞTIRMA &middot; GİZLİ KOMİSYON YOK</span>
    <h1>${esc(route.originTr)} (${route.origin}) &rarr; ${esc(route.destTr)} (${route.destination}) En Ucuz Uçak Bileti</h1>
    <p style="color:#475569;">${esc(description)}</p>

    <div class="card">
      <h2 style="margin-top:0;">Canlı Bilet Fiyatlarını Karşılaştır</h2>
      <form id="tr-search" class="form">
        <div>
          <label for="tr-dep">Gidiş Tarihi</label>
          <input id="tr-dep" type="date" value="${departSample}" required />
        </div>
        <div>
          <label for="tr-ret">Dönüş Tarihi (İsteğe Bağlı)</label>
          <input id="tr-ret" type="date" />
        </div>
        <button type="submit">En Ucuz Biletleri Bul &rarr;</button>
      </form>
      <script>
        (function(){
          var f = document.getElementById("tr-search");
          if (f) f.addEventListener("submit", function(e){
            e.preventDefault();
            var d = document.getElementById("tr-dep").value;
            var r = document.getElementById("tr-ret").value;
            window.open("/go/${route.origin}-${route.destination}?depart=" + encodeURIComponent(d) + (r ? "&return=" + encodeURIComponent(r) : ""), "_blank", "noopener");
          });
        })();
      </script>
      <ul>
        <li><strong>Uçuş Mesafesi:</strong> ${metrics.distanceKm} km</li>
        <li><strong>Normal Ekonomi Fiyatı:</strong> ~$${metrics.expectedFairPriceUsd} USD</li>
        <li><strong>Fırsat (STEAL) Eşiği:</strong> $${route.sampleStealUsd} USD ve altı</li>
      </ul>
      <p>
        <a href="/go/${route.origin}-${route.destination}" rel="nofollow sponsored"><strong>Doğrudan ${esc(route.originTr)}→${esc(route.destTr)} Uçuşlarını Gör &rarr;</strong></a> &middot;
        <a href="${esc(links.travala.url)}" rel="nofollow sponsored">Kripto ile Otel &amp; Uçuş (Travala)</a>
      </p>
    </div>

    <div class="card">
      <h3 style="margin-top:0;">Günlük Hata &amp; Fırsat Biletlerini Kaçırma</h3>
      <p style="margin-bottom:0;">Her gün 09:00 UTC'de en ucuz yurtdışı biletlerini otomatik tarayıp paylaşıyoruz: <a href="https://t.me/fly402deal" target="_blank" rel="noopener"><strong>t.me/fly402deal</strong></a></p>
    </div>
  </div>
</body>
</html>`;
}
