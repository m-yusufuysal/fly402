import "dotenv/config";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";

const config = loadConfig();
const app = createApp({ config });

app.listen(config.port, "0.0.0.0", () => {
  console.log(
    `[Fly402] v${config.serviceVersion} listening on :${config.port} (network=${config.network}, payTo=${config.payTo})`
  );
});
