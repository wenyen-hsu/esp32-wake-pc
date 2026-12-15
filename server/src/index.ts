import { startServer } from "./app";
import { loadConfig } from "./config";

try {
  const config = loadConfig(process.env);
  const app = startServer(config);
  console.log(`[server] listening on :${app.server.port}`);
} catch (err) {
  console.error("[server] failed to start:", err instanceof Error ? err.message : err);
  process.exit(1);
}
