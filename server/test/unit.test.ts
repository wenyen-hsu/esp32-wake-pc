import { describe, expect, test } from "bun:test";
import { createSession, LoginLimiter, readCookie, safeEqual, verifySession } from "../src/auth";
import { loadConfig } from "../src/config";
import { Store } from "../src/store";
import { DEFAULT_SETTINGS } from "../src/types";

describe("config", () => {
  const ok = { ESP_TOKEN: "x".repeat(24), UI_PIN: "123456" };
  test("accepts valid env and defaults the port", () => expect(loadConfig(ok).port).toBe(8787));
  test("rejects a short token", () => expect(() => loadConfig({ ...ok, ESP_TOKEN: "short" })).toThrow());
  test("rejects a non 6-digit PIN", () => expect(() => loadConfig({ ...ok, UI_PIN: "12ab56" })).toThrow());
  test("rejects a bad port", () => expect(() => loadConfig({ ...ok, PORT: "99999" })).toThrow());
});

describe("sessions", () => {
  test("verifies a fresh token and rejects tampered or expired ones", () => {
    const t = createSession("secret", 1_000_000);
    expect(verifySession("secret", t, 1_000_000)).toBe(true);
    expect(verifySession("other", t, 1_000_000)).toBe(false);
    expect(verifySession("secret", t + "0", 1_000_000)).toBe(false);
    expect(verifySession("secret", t, 1_000_000 + 31 * 24 * 3600 * 1000)).toBe(false);
    expect(verifySession("secret", undefined, 0)).toBe(false);
  });
  test("safeEqual handles different lengths", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
  test("readCookie finds a named cookie", () => expect(readCookie("a=1; wp_session=x.y", "wp_session")).toBe("x.y"));
});

describe("login limiter", () => {
  test("blocks after the limit and frees after the window", () => {
    const l = new LoginLimiter(2, 10, 1000);
    l.fail("a", 0); l.fail("a", 10);
    expect(l.blocked("a", 20)).toBe(true);
    expect(l.blocked("b", 20)).toBe(false);
    expect(l.blocked("a", 2000)).toBe(false);
  });
  test("global cap blocks everyone", () => {
    const l = new LoginLimiter(5, 2, 1000);
    l.fail("a", 0); l.fail("b", 1);
    expect(l.blocked("c", 2)).toBe(true);
  });
});

describe("store", () => {
  test("never mutates previous snapshots and expires caffeinate", () => {
    let now = 1000;
    const s = new Store(DEFAULT_SETTINGS, () => now);
    const before = s.snapshot();
    s.setCaffeinate({ active: true, until: 2000 });
    expect(before.caffeinate.active).toBe(false);
    expect(s.snapshot().caffeinate.active).toBe(true);
    now = 3000;
    expect(s.snapshot().caffeinate.active).toBe(false);
  });
  test("keeps only the last 50 log entries", () => {
    const s = new Store(DEFAULT_SETTINGS);
    for (let i = 0; i < 60; i++) s.log("info", `m${i}`);
    expect(s.snapshot().log).toHaveLength(50);
    expect(s.snapshot().log[49]?.msg).toBe("m59");
  });
});
