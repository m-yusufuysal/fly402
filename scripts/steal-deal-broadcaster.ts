import "dotenv/config";

const FLY402_URL = (process.env.FLY402_URL || "https://fly.baseguard.xyz").replace(/\/+$/, "");
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN?.trim();
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID?.trim();
const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL?.trim();

interface StealFeedItem {
  origin: string;
  destination: string;
  destinationCity: string;
  airline: string;
  stops: number;
  departDate: string;
  price: number;
  dealGrade: string;
  dealScore: number;
  bookingLinks: {
    travelpayouts: { url: string };
    travala: { url: string };
  };
}

async function main() {
  const res = await fetch(`${FLY402_URL}/api/v1/steal-deals/feed.json`);
  if (!res.ok) {
    throw new Error(`Fly402 feed returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as { count: number; deals: StealFeedItem[] };
  const top = (data.deals || []).slice(0, 5);
  if (top.length === 0) {
    console.log("No live steal deals available right now.");
    return;
  }

  const lines = top.map(
    (d, i) =>
      `${i + 1}. [${d.dealGrade}] ${d.origin} -> ${d.destination} (${d.destinationCity}) — $${d.price} USD | ${d.airline} (${d.stops === 0 ? "Direct" : `${d.stops} stop`}) | ${d.departDate}\n   Book: ${d.bookingLinks.travelpayouts.url}`
  );
  const message = `✈️ Fly402 Today's Top Flight Steals\n\n${lines.join("\n\n")}\n\nSearch more: ${FLY402_URL}`;

  if (TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID) {
    const tgRes = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: TELEGRAM_CHAT_ID,
        text: message,
        disable_web_page_preview: true,
      }),
    });
    console.log("Telegram broadcast:", tgRes.status);
  }

  if (DISCORD_WEBHOOK_URL) {
    const dcRes = await fetch(DISCORD_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: message }),
    });
    console.log("Discord broadcast:", dcRes.status);
  }

  if (!TELEGRAM_BOT_TOKEN && !DISCORD_WEBHOOK_URL) {
    console.log("=== DRY-RUN BROADCAST OUTPUT ===");
    console.log(message);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
