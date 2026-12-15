import { LoginLimiter, safeEqual } from "./auth";
import type { Config } from "./config";
import { EspHub, type EspSocket } from "./esp-hub";
import { eventStream } from "./events";
import { HttpError, json } from "./http";
import { handleApi, isAuthed, type Deps } from "./routes";
import { loadSettings } from "./settings-store";
import { serveStatic } from "./static";
import { Store } from "./store";

export interface RunningServer {
  readonly server: ReturnType<typeof Bun.serve>;
  readonly store: Store;
  stop(): void;
}

interface SocketData { readonly kind: "esp" }

function bearer(req: Request): string {
  const h = req.headers.get("authorization") ?? "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
}

export function startServer(config: Config): RunningServer {
  const now = () => Date.now();
  const store = new Store(loadSettings(config.dataDir), now);
  const hub = new EspHub(store, now);
  const limiter = new LoginLimiter();
  const deps: Deps = {
    config, store, hub, limiter, now,
    clientKey: (req) => (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "local",
  };

  const server = Bun.serve<SocketData>({
    port: config.port,
    idleTimeout: 120,
    async fetch(req, srv) {
      const url = new URL(req.url);
      try {
        if (url.pathname === "/esp") {
          if (!safeEqual(bearer(req), config.espToken)) throw new HttpError(401, "Bad token");
          if (srv.upgrade(req, { data: { kind: "esp" } })) return undefined as unknown as Response;
          throw new HttpError(400, "WebSocket upgrade required");
        }
        if (url.pathname === "/api/events") {
          if (!isAuthed(deps, req)) throw new HttpError(401, "Not signed in");
          return eventStream(store);
        }
        if (url.pathname.startsWith("/api/")) return await handleApi(deps, req, url.pathname);
        return serveStatic(config.webDir, url.pathname);
      } catch (err) {
        if (err instanceof HttpError) return json({ error: err.message }, err.status);
        console.error("[server] unhandled error:", err);
        return json({ error: "Internal error" }, 500);
      }
    },
    websocket: {
      idleTimeout: 60,
      sendPings: true,
      open(ws) { hub.attach(ws as unknown as EspSocket); },
      message(ws, data) { hub.handleMessage(ws as unknown as EspSocket, String(data)); },
      close(ws) { hub.detach(ws as unknown as EspSocket); },
    },
  });

  return { server, store, stop: () => server.stop(true) };
}
