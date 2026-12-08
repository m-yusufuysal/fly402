import "dotenv/config";
import { createApp } from "./app.js";
import { BoundedTtlCache } from "./cache.js";
import { loadConfig } from "./config.js";
import { broadcastTopStealDeals } from "./steals.js";

const config = loadConfig();
const app = createApp({ config });

app.listen(config.port, "0.0.0.0", () => {
  console.log(
    `[Fly402] v${config.serviceVersion} listening on :${config.port} (network=${config.network}, payTo=${config.payTo})`
  );

  // Built-in daily 09:00 UTC Steal Deal auto-broadcaster (Telegram & Discord)
  if ((process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) || process.env.DISCORD_WEBHOOK_URL) {
    const schedulerCache = new BoundedTtlCache<unknown>(15 * 60 * 1000, 100);
    let lastBroadcastDay = "";
    const timer = setInterval(async () => {
      const now = new Date();
      const dayKey = now.toISOString().slice(0, 10);
      if (now.getUTCHours() === 9 && now.getUTCMinutes() === 0 && lastBroadcastDay !== dayKey) {
        lastBroadcastDay = dayKey;
        try {
          const result = await broadcastTopStealDeals(config, schedulerCache);
          console.log(`[Fly402] Daily Steal Deal broadcast (${dayKey}):`, JSON.stringify(result));
        } catch (err) {
          console.error("[Fly402] Daily Steal Deal broadcast failed:", err);
        }
      }
    }, 60_000);
    timer.unref();
  }
});
