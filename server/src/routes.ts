import { z } from "zod";
import {
  createSession, LoginLimiter, readCookie, safeEqual, sessionCookie, SESSION_COOKIE, verifySession,
} from "./auth";
import type { Config } from "./config";
import type { EspHub } from "./esp-hub";
import { HttpError, json, readJson } from "./http";
import { saveSettings } from "./settings-store";
import type { Store } from "./store";
import { settingsSchema, type CommandParams, type CommandType } from "./types";

export interface Deps {
  readonly config: Config;
  readonly store: Store;
  readonly hub: EspHub;
  readonly limiter: LoginLimiter;
  readonly now: () => number;
  readonly clientKey: (req: Request) => string;
}

const loginSchema = z.object({ pin: z.string().regex(/^\d{6}$/) });
const wakeSchema = z.object({
  caffeinate: z.boolean().optional(),
  minutes: z.number().int().min(0).max(24 * 60).optional(),
});
const caffeinateSchema = z.object({ minutes: z.number().int().min(0).max(24 * 60) });

export function isAuthed(deps: Deps, req: Request): boolean {
  const token = readCookie(req.headers.get("cookie"), SESSION_COOKIE);
  return verifySession(deps.config.sessionSecret, token, deps.now());
}

async function login(deps: Deps, req: Request): Promise<Response> {
  const client = deps.clientKey(req);
  const now = deps.now();
  if (deps.limiter.blocked(client, now)) throw new HttpError(429, "Too many attempts, try again later");
  const parsed = loginSchema.safeParse(await readJson(req));
  if (!parsed.success || !safeEqual(parsed.data.pin, deps.config.uiPin)) {
    deps.limiter.fail(client, now);
    throw new HttpError(401, "Wrong PIN");
  }
  deps.limiter.reset(client);
  const secure = req.headers.get("x-forwarded-proto") === "https";
  const token = createSession(deps.config.sessionSecret, now);
  return json({ ok: true }, 200, { "set-cookie": sessionCookie(token, secure) });
}

async function command(deps: Deps, type: CommandType, params: CommandParams): Promise<Response> {
  const id = await deps.hub.sendCommand(type, params);
  return json({ id }, 202);
}

export async function handleApi(deps: Deps, req: Request, path: string): Promise<Response> {
  const { store } = deps;
  if (path === "/api/login" && req.method === "POST") return login(deps, req);
  if (!isAuthed(deps, req)) throw new HttpError(401, "Not signed in");

  if (path === "/api/state" && req.method === "GET") return json(store.snapshot());

  if (path === "/api/settings" && req.method === "PUT") {
    const parsed = settingsSchema.safeParse(await readJson(req));
    if (!parsed.success) throw new HttpError(400, "Invalid settings");
    saveSettings(deps.config.dataDir, parsed.data);
    store.setSettings(parsed.data);
    return json(parsed.data);
  }

  if (req.method !== "POST") throw new HttpError(404, "Not found");
  const settings = store.snapshot().settings;
  const body = await readJson(req);

  switch (path) {
    case "/api/wake": {
      const p = wakeSchema.safeParse(body);
      if (!p.success) throw new HttpError(400, "Invalid request");
      const caffeinate = p.data.caffeinate ?? settings.caffeinateOnWake;
      const minutes = p.data.minutes ?? settings.caffeinateMinutes;
      return command(deps, "wake", { caffeinate, seconds: minutes * 60, delays: settings.delays });
    }
    case "/api/caffeinate": {
      const p = caffeinateSchema.safeParse(body);
      if (!p.success) throw new HttpError(400, "Invalid request");
      return command(deps, "caffeinate", { seconds: p.data.minutes * 60, delays: settings.delays });
    }
    case "/api/stop-caffeinate":
      return command(deps, "stop_caffeinate", { delays: settings.delays });
    case "/api/sleep":
      return command(deps, "sleep", { delays: settings.delays });
    default:
      throw new HttpError(404, "Not found");
  }
}
