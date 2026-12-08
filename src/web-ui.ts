import type { AppConfig } from "./config.js";

export function renderHumanTravelUiHtml(config: AppConfig): string {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Fly402 — Live Cheap Flights & Hotel Deals",
    applicationCategory: "TravelApplication",
    operatingSystem: "Any",
    url: `${config.publicBaseUrl}/`,
    description:
      "Compare live cheap flights and hotel deals worldwide with transparent deal grades and direct booking.",
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name='impact-site-verification' value='82a9b445-a8e2-4e18-b104-2d60604e35bb'>
  <title>Fly402 — Find Cheap Flights &amp; Hotel Deals Worldwide</title>
  <meta name="description" content="Compare live flight prices and hotel deals across hundreds of airlines and booking sites. Zero hidden markups, instant deal grades, and direct booking." />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="Fly402 — Find Cheap Flights & Hotel Deals Worldwide" />
  <meta property="og:description" content="Live flight steals from $67 and multi-vendor hotel rates worldwide. Instant STEAL/FAIR deal grading and direct booking." />
  <meta property="og:url" content="${config.publicBaseUrl}/" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="Fly402 — Live Cheap Flights & Hotel Deals" />
  <meta name="twitter:description" content="Compare live airline fares and hotel steals with transparent deal grading and direct checkout." />
  <link rel="canonical" href="${config.publicBaseUrl}/" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="icon" href="/favicon.ico" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --ink: #0f172a;
      --ink-2: #475569;
      --ink-3: #64748b;
      --border: #e2e8f0;
      --border-strong: #cbd5e1;
      --brand: #0369a1;
      --brand-hover: #075985;
      --brand-soft: #e0f2fe;
      --emerald: #047857;
      --emerald-soft: #d1fae5;
      --amber: #b45309;
      --amber-soft: #fef3c7;
      --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.05);
      --shadow-md: 0 10px 30px -10px rgba(15, 23, 42, 0.10);
      --radius: 14px;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: var(--bg);
      color: var(--ink);
      -webkit-font-smoothing: antialiased;
    }
    a { color: inherit; text-decoration: none; }

    /* Top Nav */
    .nav {
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      position: sticky;
      top: 0;
      z-index: 40;
    }
    .nav-inner {
      max-width: 1120px;
      margin: 0 auto;
      padding: 14px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .logo {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 800;
      font-size: 1.15rem;
      letter-spacing: -0.02em;
      color: var(--ink);
    }
    .logo-mark {
      width: 32px;
      height: 32px;
      border-radius: 9px;
      background: var(--ink);
      display: grid;
      place-items: center;
    }
    .nav-links {
      display: flex;
      align-items: center;
      gap: 22px;
      font-size: 0.9rem;
      font-weight: 600;
      color: var(--ink-2);
    }
    .nav-links a:hover { color: var(--brand); }

    /* Hero */
    .hero {
      background: linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%);
      border-bottom: 1px solid var(--border);
      padding: 44px 20px 54px;
    }
    .hero-inner {
      max-width: 1120px;
      margin: 0 auto;
    }
    .hero h1 {
      margin: 0 0 10px;
      font-size: clamp(1.9rem, 3.6vw, 2.85rem);
      font-weight: 800;
      letter-spacing: -0.03em;
      line-height: 1.12;
      color: var(--ink);
    }
    .hero-sub {
      margin: 0 0 28px;
      font-size: 1.05rem;
      color: var(--ink-2);
      max-width: 620px;
    }

    /* Search Card */
    .search-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 18px;
      box-shadow: var(--shadow-md);
      padding: 20px;
    }
    .tabs {
      display: flex;
      gap: 8px;
      margin-bottom: 18px;
    }
    .tab-btn {
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--ink-2);
      padding: 9px 18px;
      border-radius: 999px;
      font: inherit;
      font-size: 0.9rem;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      transition: all 0.15s ease;
    }
    .tab-btn.active {
      background: var(--ink);
      color: #ffffff;
      border-color: var(--ink);
    }
    .form-grid {
      display: grid;
      grid-template-columns: 1.2fr auto 1.2fr 1fr 0.7fr auto;
      gap: 10px;
      align-items: end;
    }
    .form-grid.hotels-grid {
      grid-template-columns: 1.6fr 1fr 1fr 0.7fr auto;
    }
    .field {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .field label {
      font-size: 0.76rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--ink-3);
    }
    .field input, .field select {
      height: 48px;
      padding: 0 14px;
      border: 1px solid var(--border-strong);
      border-radius: 11px;
      font: inherit;
      font-size: 0.95rem;
      font-weight: 600;
      color: var(--ink);
      background: #ffffff;
      outline: none;
      width: 100%;
    }
    .field input:focus, .field select:focus {
      border-color: var(--brand);
      box-shadow: 0 0 0 3px rgba(3, 105, 161, 0.14);
    }
    .swap-btn {
      height: 48px;
      width: 44px;
      border-radius: 11px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--ink-2);
      font-size: 1.1rem;
      cursor: pointer;
      display: grid;
      place-items: center;
    }
    .swap-btn:hover { background: var(--brand-soft); color: var(--brand); }
    .submit-btn {
      height: 48px;
      padding: 0 26px;
      border: none;
      border-radius: 11px;
      background: var(--brand);
      color: #ffffff;
      font: inherit;
      font-size: 0.96rem;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.15s ease;
    }
    .submit-btn:hover { background: var(--brand-hover); }
    .submit-btn:disabled { opacity: 0.65; cursor: wait; }

    /* Autocomplete Dropdown */
    .ac-list {
      position: absolute;
      top: 76px;
      left: 0;
      right: 0;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      box-shadow: var(--shadow-md);
      z-index: 50;
      overflow: hidden;
      display: none;
    }
    .ac-item {
      padding: 10px 14px;
      cursor: pointer;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.88rem;
      border-bottom: 1px solid #f1f5f9;
    }
    .ac-item:last-child { border-bottom: none; }
    .ac-item:hover { background: var(--bg); }
    .ac-code {
      font-weight: 800;
      color: var(--brand);
      background: var(--brand-soft);
      padding: 2px 7px;
      border-radius: 6px;
      font-size: 0.8rem;
    }

    /* Trust Strip */
    .trust-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 22px;
      margin-top: 18px;
      font-size: 0.85rem;
      color: var(--ink-3);
      font-weight: 500;
    }

    /* Main Content */
    .main {
      max-width: 1120px;
      margin: 0 auto;
      padding: 36px 20px 80px;
    }
    .section-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 18px;
    }
    .section-head h2 {
      margin: 0;
      font-size: 1.4rem;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .pill-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .pill {
      padding: 7px 14px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink-2);
      font: inherit;
      font-size: 0.84rem;
      font-weight: 600;
      cursor: pointer;
    }
    .pill.active, .pill:hover {
      border-color: var(--brand);
      color: var(--brand);
      background: var(--brand-soft);
    }

    /* Result & Deal Cards */
    .results-box { margin-bottom: 44px; display: none; }
    .cards-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
      gap: 16px;
    }
    .deal-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 18px;
      box-shadow: var(--shadow-sm);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 14px;
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
    .deal-card:hover {
      transform: translateY(-2px);
      box-shadow: var(--shadow-md);
    }
    .deal-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 10px;
    }
    .route-title {
      font-size: 1.08rem;
      font-weight: 800;
      color: var(--ink);
      margin: 0 0 4px;
    }
    .route-meta {
      font-size: 0.85rem;
      color: var(--ink-3);
      margin: 0;
    }
    .grade {
      font-size: 0.72rem;
      font-weight: 800;
      padding: 4px 9px;
      border-radius: 999px;
      letter-spacing: 0.03em;
      white-space: nowrap;
    }
    .grade-STEAL, .grade-GREAT_DEAL { background: var(--emerald-soft); color: var(--emerald); }
    .grade-FAIR { background: var(--brand-soft); color: var(--brand); }
    .grade-OVERPRICED { background: var(--amber-soft); color: var(--amber); }

    .price-row {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      border-top: 1px solid #f1f5f9;
      padding-top: 12px;
    }
    .price-val {
      font-size: 1.55rem;
      font-weight: 800;
      color: var(--ink);
      letter-spacing: -0.02em;
    }
    .price-unit {
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--ink-3);
    }
    .actions {
      display: flex;
      gap: 8px;
    }
    .btn-book {
      flex: 1;
      text-align: center;
      padding: 10px 14px;
      border-radius: 10px;
      background: var(--brand);
      color: #ffffff;
      font-size: 0.88rem;
      font-weight: 700;
    }
    .btn-book:hover { background: var(--brand-hover); }
    .btn-crypto {
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid var(--border-strong);
      background: var(--surface);
      color: var(--ink-2);
      font-size: 0.82rem;
      font-weight: 700;
    }
    .btn-crypto:hover { border-color: var(--ink); color: var(--ink); }
    .btn-share {
      padding: 10px 11px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: var(--bg);
      color: var(--ink-2);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .btn-share:hover { border-color: var(--brand); color: var(--brand); }

    .status-msg {
      background: var(--surface);
      border: 1px dashed var(--border-strong);
      border-radius: var(--radius);
      padding: 24px;
      text-align: center;
      color: var(--ink-2);
      font-size: 0.95rem;
    }

    /* Footer */
    footer {
      border-top: 1px solid var(--border);
      background: var(--surface);
      padding: 28px 20px;
      color: var(--ink-3);
      font-size: 0.85rem;
    }
    .footer-inner {
      max-width: 1120px;
      margin: 0 auto;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 16px;
      align-items: center;
    }
    .footer-links { display: flex; flex-wrap: wrap; gap: 16px; }
    .footer-links a:hover { color: var(--brand); }

    @media (max-width: 860px) {
      .form-grid, .form-grid.hotels-grid { grid-template-columns: 1fr; }
      .swap-btn { width: 100%; height: 38px; }
    }
  </style>
</head>
<body>
  <header class="nav">
    <div class="nav-inner">
      <a class="logo" href="/">
        <span class="logo-mark">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M21 3L3 10.5l7 2.8 2.8 7L21 3z" fill="#38bdf8"/>
            <path d="M10 13.3L21 3l-8.2 17.3-2.8-7z" fill="#34d399"/>
          </svg>
        </span>
        Fly402
      </a>
      <nav class="nav-links">
        <a href="#deals">Today's Deals</a>
        <a href="#regions">Regions</a>
        <a href="/guides/ai-agent-flight-search-x402">Guides</a>
        <a href="/llms.txt">Developers &amp; MCP</a>
      </nav>
    </div>
  </header>

  <section class="hero">
    <div class="hero-inner">
      <h1>Find genuinely cheap flights &amp; hotels — fast.</h1>
      <p class="hero-sub">Live fares compared across airlines and major booking sites, scored against historical route benchmarks so you know when a price is a real steal.</p>

      <div class="search-card">
        <div class="tabs">
          <button class="tab-btn active" id="tabFlights" type="button">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>
            Flights
          </button>
          <button class="tab-btn" id="tabHotels" type="button">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M10 22v-6.57"/><path d="M12 11h.01"/><path d="M12 7h.01"/><path d="M14 15.43V22"/><path d="M15 16a5 5 0 0 0-6 0"/><path d="M16 11h.01"/><path d="M16 7h.01"/><path d="M8 11h.01"/><path d="M8 7h.01"/><rect x="4" y="2" width="16" height="20" rx="2"/></svg>
            Hotels
          </button>
        </div>

        <form id="flightForm" class="form-grid" autocomplete="off">
          <div class="field">
            <label for="fOrigin">From</label>
            <input id="fOrigin" value="IST" placeholder="City or airport (e.g. IST)" required />
            <div class="ac-list" id="acOrigin"></div>
          </div>
          <button class="swap-btn" id="swapBtn" type="button" title="Swap airports">⇄</button>
          <div class="field">
            <label for="fDest">To</label>
            <input id="fDest" value="LHR" placeholder="City or airport (e.g. LHR)" required />
            <div class="ac-list" id="acDest"></div>
          </div>
          <div class="field">
            <label for="fDate">Departure</label>
            <input id="fDate" type="date" required />
          </div>
          <div class="field">
            <label for="fAdults">Travelers</label>
            <select id="fAdults">
              <option value="1" selected>1 Adult</option>
              <option value="2">2 Adults</option>
              <option value="3">3 Adults</option>
              <option value="4">4 Adults</option>
            </select>
          </div>
          <button class="submit-btn" id="flightSubmit" type="submit">Search Flights</button>
        </form>

        <form id="hotelForm" class="form-grid hotels-grid" style="display:none" autocomplete="off">
          <div class="field">
            <label for="hCity">Destination</label>
            <input id="hCity" value="Istanbul" placeholder="City or IATA (e.g. London, IST)" required />
            <div class="ac-list" id="acHotel"></div>
          </div>
          <div class="field">
            <label for="hIn">Check-in</label>
            <input id="hIn" type="date" required />
          </div>
          <div class="field">
            <label for="hOut">Check-out</label>
            <input id="hOut" type="date" required />
          </div>
          <div class="field">
            <label for="hGuests">Guests</label>
            <select id="hGuests">
              <option value="1">1 Guest</option>
              <option value="2" selected>2 Guests</option>
              <option value="3">3 Guests</option>
              <option value="4">4 Guests</option>
            </select>
          </div>
          <button class="submit-btn" id="hotelSubmit" type="submit">Find Hotels</button>
        </form>

        <div class="trust-strip">
          <span>✓ Live airline &amp; hotel rates</span>
          <span>✓ Transparent STEAL / FAIR price grading</span>
          <span>✓ Direct checkout — zero booking fees from us</span>
          <span>✓ Card or Crypto (Travala) options</span>
        </div>
      </div>
    </div>
  </section>

  <main class="main">
    <section class="results-box" id="resultsBox">
      <div class="section-head">
        <h2 id="resultsTitle">Search Results</h2>
      </div>
      <div id="resultsContent"></div>
    </section>

    <section id="deals">
      <div class="section-head">
        <h2>Today's Live Flight Steals</h2>
        <div class="pill-row" id="hubPills">
          <button class="pill active" data-hub="IST" type="button">From Istanbul (IST)</button>
          <button class="pill" data-hub="LHR" type="button">From London (LHR)</button>
          <button class="pill" data-hub="DXB" type="button">From Dubai (DXB)</button>
          <button class="pill" data-hub="JFK" type="button">From New York (JFK)</button>
        </div>
      </div>
      <div id="stealDealsGrid" class="cards-grid">
        <div class="status-msg">Loading live cheapest fares...</div>
      </div>
    </section>

    <section id="regions" style="margin-top:42px;">
      <div class="section-head">
        <h2>Explore by Region (105 Global Corridors)</h2>
        <a href="https://t.me/fly402deal" target="_blank" rel="noopener" style="font-size:0.88rem;font-weight:700;color:var(--brand);">Daily 09:00 UTC Alerts on Telegram (@fly402deal) &rarr;</a>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:16px;">
        <a class="pill active" href="/regions/europe">Europe</a>
        <a class="pill" href="/regions/americas">US &amp; Americas</a>
        <a class="pill" href="/regions/asia">Asia-Pacific</a>
        <a class="pill" href="/regions/middle-east">Middle East</a>
        <a class="pill" href="/tr">Türkiye (TR)</a>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;">
        <a class="pill" href="/routes/ist-to-lhr">Istanbul → London</a>
        <a class="pill" href="/routes/ist-to-cdg">Istanbul → Paris</a>
        <a class="pill" href="/routes/ist-to-dxb">Istanbul → Dubai</a>
        <a class="pill" href="/routes/ist-to-jfk">Istanbul → New York</a>
        <a class="pill" href="/routes/ist-to-bcn">Istanbul → Barcelona</a>
        <a class="pill" href="/routes/lhr-to-jfk">London → New York</a>
        <a class="pill" href="/routes/lhr-to-bcn">London → Barcelona</a>
        <a class="pill" href="/routes/jfk-to-cdg">New York → Paris</a>
        <a class="pill" href="/routes/dxb-to-bkk">Dubai → Bangkok</a>
        <a class="pill" href="/routes/lax-to-hnd">Los Angeles → Tokyo</a>
        <a class="pill" href="/routes/sin-to-hnd">Singapore → Tokyo</a>
        <a class="pill" href="/sitemap.xml">All 105 Routes &rarr;</a>
      </div>
    </section>

    <section style="margin-top:42px;background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:24px;box-shadow:var(--shadow-sm);">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;">
        <div>
          <div style="font-size:0.78rem;font-weight:800;letter-spacing:0.05em;color:var(--brand);text-transform:uppercase;">For AI Agents &amp; Developers</div>
          <h2 style="margin:4px 0 0;font-size:1.35rem;">Connect Fly402 via MCP, x402 v2 (Base + Solana), or UCP 1.0</h2>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <a class="pill" href="/api/v1/trust">Ed25519 Trust Proof</a>
          <a class="pill" href="/api/v1/free-flight-preview?origin=IST&destination=LHR">Free Preview ($0)</a>
          <a class="pill" href="https://www.npmjs.com/package/@baseguard1324/fly402-oracle" target="_blank" rel="noopener">npm Package</a>
        </div>
      </div>
      <p style="margin:0 0 16px;color:var(--ink-2);font-size:0.95rem;">
        6 pay-per-call x402 v2 endpoints (<strong>$0.001–$0.020 USDC</strong> on <strong>Base &amp; Solana</strong>) + <strong>8 Remote MCP tools</strong> including 1-call <code>/api/v1/trip-bundle</code> (<strong>$0.008</strong> — Flight + Live Hotel + Airalo eSIM + Kiwitaxi Transfer). Protected by <strong>Paid-on-Proof HTTP 503</strong> ($0.00 charged on upstream outage) and verifiable <strong>Ed25519 JWKS</strong> signatures.
      </p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;">
        <div style="background:#f8fafc;border:1px solid var(--border);border-radius:10px;padding:14px;">
          <div style="font-size:0.8rem;font-weight:700;color:var(--ink-3);margin-bottom:6px;">1-LINE NPM / MCP INSTALL</div>
          <code style="font-size:0.85rem;color:var(--ink);word-break:break-all;">npx -y @baseguard1324/fly402-oracle</code>
        </div>
        <div style="background:#f8fafc;border:1px solid var(--border);border-radius:10px;padding:14px;">
          <div style="font-size:0.8rem;font-weight:700;color:var(--ink-3);margin-bottom:6px;">REMOTE MCP ENDPOINT (8 TOOLS)</div>
          <code style="font-size:0.85rem;color:var(--ink);word-break:break-all;">${config.publicBaseUrl}/mcp</code>
        </div>
        <div style="background:#f8fafc;border:1px solid var(--border);border-radius:10px;padding:14px;">
          <div style="font-size:0.8rem;font-weight:700;color:var(--ink-3);margin-bottom:6px;">OFFICIAL MCP REGISTRY</div>
          <code style="font-size:0.85rem;color:var(--ink);word-break:break-all;">xyz.baseguard/fly402-oracle</code>
        </div>
      </div>
    </section>
  </main>

  <footer>
    <div class="footer-inner">
      <div><strong>Fly402</strong> · Live Flight &amp; Hotel Price Comparison · Powered by <a href="https://baseguard.xyz" style="color:var(--brand);font-weight:700;">BaseGuard</a></div>
      <div class="footer-links">
        <a href="https://t.me/fly402deal" target="_blank" rel="noopener">Telegram @fly402deal</a>
        <a href="/api/v1/trust">Trust &amp; SLA</a>
        <a href="/.well-known/x402">x402 Manifest</a>
        <a href="/.well-known/ucp.json">UCP 1.0</a>
        <a href="/openapi.json">OpenAPI</a>
        <a href="/llms.txt">llms.txt</a>
        <a href="/sitemap.xml">105 Routes</a>
      </div>
    </div>
  </footer>

  <script>
    (function () {
      // Set sensible default dates (+30 days for flight, +14/+17 for hotel)
      const fmtDate = (d) => d.toISOString().slice(0, 10);
      const d30 = new Date(Date.now() + 30 * 86400000);
      const d14 = new Date(Date.now() + 14 * 86400000);
      const d17 = new Date(Date.now() + 17 * 86400000);
      document.getElementById("fDate").value = fmtDate(d30);
      document.getElementById("hIn").value = fmtDate(d14);
      document.getElementById("hOut").value = fmtDate(d17);

      const tabFlights = document.getElementById("tabFlights");
      const tabHotels = document.getElementById("tabHotels");
      const flightForm = document.getElementById("flightForm");
      const hotelForm = document.getElementById("hotelForm");

      tabFlights.onclick = () => {
        tabFlights.classList.add("active");
        tabHotels.classList.remove("active");
        flightForm.style.display = "grid";
        hotelForm.style.display = "none";
      };
      tabHotels.onclick = () => {
        tabHotels.classList.add("active");
        tabFlights.classList.remove("active");
        hotelForm.style.display = "grid";
        flightForm.style.display = "none";
      };

      document.getElementById("swapBtn").onclick = () => {
        const a = document.getElementById("fOrigin");
        const b = document.getElementById("fDest");
        const tmp = a.value;
        a.value = b.value;
        b.value = tmp;
      };

      function wireAutocomplete(inputEl, listEl, useCity) {
        let timer;
        inputEl.addEventListener("input", () => {
          clearTimeout(timer);
          const q = inputEl.value.trim();
          if (q.length < 2) { listEl.style.display = "none"; return; }
          timer = setTimeout(async () => {
            try {
              const r = await fetch("/api/public/airports?q=" + encodeURIComponent(q));
              const d = await r.json();
              const items = d.matches || [];
              if (!items.length) { listEl.style.display = "none"; return; }
              listEl.innerHTML = items.map((a) =>
                '<div class="ac-item" data-val="' + (useCity ? a.city : a.iata) + '"><span>' +
                a.city + ', ' + a.country + '</span><span class="ac-code">' + a.iata + '</span></div>'
              ).join("");
              listEl.style.display = "block";
              listEl.querySelectorAll(".ac-item").forEach((el) => {
                el.onclick = () => {
                  inputEl.value = el.getAttribute("data-val");
                  listEl.style.display = "none";
                };
              });
            } catch {}
          }, 160);
        });
        document.addEventListener("click", (e) => {
          if (!inputEl.contains(e.target) && !listEl.contains(e.target)) listEl.style.display = "none";
        });
      }
      wireAutocomplete(document.getElementById("fOrigin"), document.getElementById("acOrigin"), false);
      wireAutocomplete(document.getElementById("fDest"), document.getElementById("acDest"), false);
      wireAutocomplete(document.getElementById("hCity"), document.getElementById("acHotel"), true);

      function gradeLabel(g) {
        if (g === "STEAL") return "STEAL DEAL";
        if (g === "GREAT_DEAL") return "GREAT DEAL";
        if (g === "FAIR") return "FAIR PRICE";
        return "STANDARD";
      }

      window.shareDeal = async function (text, url, btn) {
        if (navigator.share) {
          try { await navigator.share({ title: "Fly402 Flight Deal", text, url }); return; } catch {}
        }
        try {
          await navigator.clipboard.writeText(text + " " + url);
          const orig = btn.innerHTML;
          btn.textContent = "Copied";
          setTimeout(() => { btn.innerHTML = orig; }, 1400);
        } catch {}
      };

      function renderFlightCard(o) {
        const stopsText = o.stops === 0 ? "Direct" : (o.stops + " stop" + (o.stops > 1 ? "s" : ""));
        const tpUrl = o.bookingLinks && o.bookingLinks.travelpayouts ? o.bookingLinks.travelpayouts.url : "#";
        const trUrl = o.bookingLinks && o.bookingLinks.travala ? o.bookingLinks.travala.url : "#";
        const grade = o.dealGrade || "FAIR";
        const shareText = (o.origin + " -> " + o.destination + " for $" + Math.round(o.price) + " (" + (o.departDate || "") + ") on Fly402").replace(/'/g, "");
        return '<div class="deal-card">' +
          '<div class="deal-top">' +
            '<div><p class="route-title">' + o.origin + ' → ' + o.destination + (o.destinationCity ? ' · ' + o.destinationCity : '') + '</p>' +
            '<p class="route-meta">' + (o.airline || 'Airline') + ' · ' + stopsText + ' · ' + (o.departDate || '') + '</p></div>' +
            '<span class="grade grade-' + grade + '">' + gradeLabel(grade) + '</span>' +
          '</div>' +
          '<div class="price-row"><div><span class="price-val">$' + Math.round(o.price) + '</span> <span class="price-unit">USD</span></div></div>' +
          '<div class="actions">' +
            '<a class="btn-book" href="' + tpUrl + '" target="_blank" rel="noopener sponsored">Book Deal →</a>' +
            '<a class="btn-crypto" href="' + trUrl + '" target="_blank" rel="noopener sponsored">Crypto</a>' +
            '<button class="btn-share" type="button" title="Share this deal" onclick="window.shareDeal(\\'' + shareText + '\\', \\'' + window.location.origin + '\\', this)"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg></button>' +
          '</div>' +
        '</div>';
      }

      function renderHotelCard(h) {
        const tpUrl = h.bookingLinks && h.bookingLinks.travelpayouts ? h.bookingLinks.travelpayouts.url : "#";
        const trUrl = h.bookingLinks && h.bookingLinks.travala ? h.bookingLinks.travala.url : "#";
        const grade = h.dealGrade || "FAIR";
        const stars = "★".repeat(Math.max(1, Math.min(5, h.stars || 4)));
        return '<div class="deal-card">' +
          '<div class="deal-top">' +
            '<div><p class="route-title">' + h.hotelName + '</p>' +
            '<p class="route-meta">' + stars + ' · ' + h.location + ' · ' + h.nights + ' nights</p></div>' +
            '<span class="grade grade-' + grade + '">' + gradeLabel(grade) + '</span>' +
          '</div>' +
          '<div class="price-row"><div><span class="price-val">$' + Math.round(h.pricePerNightUsd) + '</span> <span class="price-unit">/ night ($' + Math.round(h.totalPriceUsd) + ' total)</span></div></div>' +
          '<div class="actions">' +
            '<a class="btn-book" href="' + tpUrl + '" target="_blank" rel="noopener sponsored">View Hotel →</a>' +
            '<a class="btn-crypto" href="' + trUrl + '" target="_blank" rel="noopener sponsored">Crypto</a>' +
          '</div>' +
        '</div>';
      }

      const resultsBox = document.getElementById("resultsBox");
      const resultsTitle = document.getElementById("resultsTitle");
      const resultsContent = document.getElementById("resultsContent");

      flightForm.onsubmit = async (e) => {
        e.preventDefault();
        const origin = document.getElementById("fOrigin").value.trim().toUpperCase().slice(0, 3);
        const dest = document.getElementById("fDest").value.trim().toUpperCase().slice(0, 3);
        const departDate = document.getElementById("fDate").value;
        const adults = document.getElementById("fAdults").value;
        const btn = document.getElementById("flightSubmit");
        btn.disabled = true;
        btn.textContent = "Searching...";
        resultsBox.style.display = "block";
        resultsTitle.textContent = "Live Flights: " + origin + " → " + dest + " (" + departDate + ")";
        resultsContent.innerHTML = '<div class="status-msg">Checking live airline prices...</div>';
        try {
          const r = await fetch("/api/public/flights?origin=" + encodeURIComponent(origin) + "&destination=" + encodeURIComponent(dest) + "&departDate=" + encodeURIComponent(departDate) + "&adults=" + encodeURIComponent(adults));
          const d = await r.json();
          if (r.ok && d.offers && d.offers.length) {
            resultsContent.innerHTML = '<div class="cards-grid">' + d.offers.slice(0, 9).map(renderFlightCard).join("") + '</div>';
          } else {
            resultsContent.innerHTML = '<div class="status-msg">No cached fares for that exact date — try another date or check Today\\'s Live Steals below.</div>';
          }
        } catch {
          resultsContent.innerHTML = '<div class="status-msg">Could not reach live flight feed right now. Please try again.</div>';
        } finally {
          btn.disabled = false;
          btn.textContent = "Search Flights";
        }
      };

      hotelForm.onsubmit = async (e) => {
        e.preventDefault();
        const city = document.getElementById("hCity").value.trim();
        const checkIn = document.getElementById("hIn").value;
        const checkOut = document.getElementById("hOut").value;
        const guests = document.getElementById("hGuests").value;
        const btn = document.getElementById("hotelSubmit");
        btn.disabled = true;
        btn.textContent = "Searching...";
        resultsBox.style.display = "block";
        resultsTitle.textContent = "Live Hotel Deals in " + city + " (" + checkIn + " → " + checkOut + ")";
        resultsContent.innerHTML = '<div class="status-msg">Comparing live multi-vendor hotel rates...</div>';
        try {
          const r = await fetch("/api/public/hotels?city=" + encodeURIComponent(city) + "&checkIn=" + encodeURIComponent(checkIn) + "&checkOut=" + encodeURIComponent(checkOut) + "&guests=" + encodeURIComponent(guests));
          const d = await r.json();
          if (r.ok && d.hotels && d.hotels.length) {
            resultsContent.innerHTML = '<div class="cards-grid">' + d.hotels.slice(0, 9).map(renderHotelCard).join("") + '</div>';
          } else {
            resultsContent.innerHTML = '<div class="status-msg">No live hotel quotes returned for that query. Try a major city like Istanbul, London, Paris, Dubai, or New York.</div>';
          }
        } catch {
          resultsContent.innerHTML = '<div class="status-msg">Could not reach live hotel feed right now. Please try again.</div>';
        } finally {
          btn.disabled = false;
          btn.textContent = "Find Hotels";
        }
      };

      async function loadStealDeals(hub) {
        const grid = document.getElementById("stealDealsGrid");
        grid.innerHTML = '<div class="status-msg">Scanning live cheapest flights from ' + hub + '...</div>';
        try {
          const r = await fetch("/api/public/steal-deals?origin=" + encodeURIComponent(hub));
          const d = await r.json();
          if (r.ok && d.deals && d.deals.length) {
            grid.innerHTML = d.deals.map(renderFlightCard).join("");
          } else {
            grid.innerHTML = '<div class="status-msg">Refreshing live deals for ' + hub + '...</div>';
          }
        } catch {
          grid.innerHTML = '<div class="status-msg">Unable to load live deals right now.</div>';
        }
      }

      document.querySelectorAll("#hubPills .pill").forEach((btn) => {
        btn.onclick = () => {
          document.querySelectorAll("#hubPills .pill").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          loadStealDeals(btn.getAttribute("data-hub"));
        };
      });

      loadStealDeals("IST");
    })();
  </script>
</body>
</html>`;
}
