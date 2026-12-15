import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "wp_session";
export const SESSION_SECONDS = 30 * 24 * 3600;

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  const padded = Buffer.alloc(Math.max(ab.length, bb.length));
  const padded2 = Buffer.alloc(padded.length);
  ab.copy(padded);
  bb.copy(padded2);
  return timingSafeEqual(padded, padded2) && ab.length === bb.length;
}

const sign = (secret: string, payload: string) =>
  createHmac("sha256", secret).update(payload).digest("hex");

export function createSession(secret: string, nowMs: number): string {
  const exp = Math.floor(nowMs / 1000) + SESSION_SECONDS;
  return `${exp}.${sign(secret, String(exp))}`;
}

export function verifySession(secret: string, token: string | undefined, nowMs: number): boolean {
  if (!token) return false;
  const [exp, mac] = token.split(".");
  if (!exp || !mac || !/^\d+$/.test(exp)) return false;
  if (Number(exp) * 1000 < nowMs) return false;
  return safeEqual(mac, sign(secret, exp));
}

export function readCookie(header: string | null, name: string): string | undefined {
  for (const part of (header ?? "").split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return undefined;
}

export function sessionCookie(token: string, secure: boolean): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_SECONDS}${secure ? "; Secure" : ""}`;
}

/** Counts failed logins per client plus a global cap, within a rolling window. */
export class LoginLimiter {
  private readonly perClient = new Map<string, number[]>();
  private global: number[] = [];

  constructor(
    private readonly maxPerClient = 5,
    private readonly maxGlobal = 20,
    private readonly windowMs = 15 * 60_000,
  ) {}

  private recent(list: number[], now: number): number[] {
    return list.filter((t) => now - t < this.windowMs);
  }

  blocked(client: string, now: number): boolean {
    this.global = this.recent(this.global, now);
    const mine = this.recent(this.perClient.get(client) ?? [], now);
    return mine.length >= this.maxPerClient || this.global.length >= this.maxGlobal;
  }

  fail(client: string, now: number): void {
    this.perClient.set(client, [...this.recent(this.perClient.get(client) ?? [], now), now]);
    this.global = [...this.recent(this.global, now), now];
  }

  reset(client: string): void {
    this.perClient.delete(client);
  }
}
