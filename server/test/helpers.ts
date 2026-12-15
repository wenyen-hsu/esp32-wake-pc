import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startServer, type RunningServer } from "../src/app";
import type { Config } from "../src/config";

export const PIN = "123456";
export const TOKEN = "t".repeat(32);

export interface Harness {
  readonly base: string;
  readonly wsUrl: string;
  readonly app: RunningServer;
  cleanup(): void;
}

export function startHarness(overrides: Partial<Config> = {}): Harness {
  const dataDir = mkdtempSync(join(tmpdir(), "wakepc-"));
  const config: Config = {
    espToken: TOKEN,
    uiPin: PIN,
    sessionSecret: "s".repeat(32),
    port: 0,
    dataDir,
    webDir: join(dataDir, "no-web"),
    ...overrides,
  };
  const app = startServer(config);
  const port = app.server.port;
  return {
    base: `http://127.0.0.1:${port}`,
    wsUrl: `ws://127.0.0.1:${port}/esp`,
    app,
    cleanup() {
      app.stop();
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

export async function login(h: Harness, pin = PIN): Promise<string> {
  const res = await fetch(`${h.base}/api/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ pin }),
  });
  const cookie = res.headers.get("set-cookie");
  if (!cookie) throw new Error(`login failed: ${res.status}`);
  return cookie.split(";")[0] as string;
}

export function post(h: Harness, path: string, cookie: string, body: unknown = {}) {
  return fetch(`${h.base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(body),
  });
}

export interface FakeEsp {
  readonly received: any[];
  send(msg: unknown): void;
  close(): void;
}

export async function connectFakeEsp(h: Harness, autoReply: "ack-done" | "none" | "busy" = "ack-done"): Promise<FakeEsp> {
  const ws = new WebSocket(h.wsUrl, { headers: { Authorization: `Bearer ${TOKEN}` } } as any);
  const received: any[] = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(String(ev.data));
    received.push(msg);
    if (autoReply === "busy") ws.send(JSON.stringify({ type: "error", id: msg.id, msg: "busy" }));
    if (autoReply === "ack-done") {
      ws.send(JSON.stringify({ type: "ack", id: msg.id }));
      ws.send(JSON.stringify({ type: "done", id: msg.id }));
    }
  };
  await new Promise<void>((resolve, reject) => {
    ws.onopen = () => resolve();
    ws.onerror = () => reject(new Error("ws failed"));
  });
  ws.send(JSON.stringify({ type: "status", ble: true, busy: false, rssi: -50, uptime: 5 }));
  await Bun.sleep(30);
  return { received, send: (m) => ws.send(JSON.stringify(m)), close: () => ws.close() };
}
