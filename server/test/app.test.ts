import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { connectFakeEsp, login, post, startHarness, TOKEN, type Harness } from "./helpers";

let h: Harness;
beforeEach(() => { h = startHarness(); });
afterEach(() => h.cleanup());

describe("auth", () => {
  test("rejects a wrong PIN and sets no cookie", async () => {
    const res = await fetch(`${h.base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pin: "000000" }) });
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  test("correct PIN sets a 30-day HttpOnly strict cookie", async () => {
    const res = await fetch(`${h.base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pin: "123456" }) });
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain(`Max-Age=${30 * 24 * 3600}`);
  });

  test("API requires a valid session", async () => {
    expect((await fetch(`${h.base}/api/state`)).status).toBe(401);
    expect((await fetch(`${h.base}/api/state`, { headers: { cookie: "wp_session=999.bad" } })).status).toBe(401);
  });

  test("locks out after 5 wrong PINs", async () => {
    for (let i = 0; i < 5; i++) await fetch(`${h.base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pin: "000000" }) });
    const res = await fetch(`${h.base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pin: "123456" }) });
    expect(res.status).toBe(429);
  });

  test("rejects non-JSON POSTs (CSRF hardening)", async () => {
    const cookie = await login(h);
    const res = await fetch(`${h.base}/api/sleep`, { method: "POST", headers: { cookie, "content-type": "text/plain" }, body: "x" });
    expect(res.status).toBe(415);
  });
});

describe("esp socket", () => {
  test("rejects a bad token", async () => {
    const res = await fetch(`${h.base}/esp`, { headers: { Authorization: "Bearer nope", Upgrade: "websocket", Connection: "Upgrade", "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==", "Sec-WebSocket-Version": "13" } });
    expect(res.status).toBe(401);
  });

  test("status message makes the ESP show online with ble and rssi", async () => {
    const cookie = await login(h);
    const esp = await connectFakeEsp(h);
    const state = await (await fetch(`${h.base}/api/state`, { headers: { cookie } })).json() as any;
    expect(state.esp).toMatchObject({ online: true, ble: true, busy: false, rssi: -50 });
    esp.close();
  });

  test("goes offline when the socket closes", async () => {
    const cookie = await login(h);
    const esp = await connectFakeEsp(h);
    esp.close();
    await Bun.sleep(50);
    const state = await (await fetch(`${h.base}/api/state`, { headers: { cookie } })).json() as any;
    expect(state.esp.online).toBe(false);
  });
});

describe("actions", () => {
  test("wake forwards command with default caffeinate settings and tracks caffeinate", async () => {
    const cookie = await login(h);
    const esp = await connectFakeEsp(h);
    const res = await post(h, "/api/wake", cookie);
    expect(res.status).toBe(202);
    expect(esp.received[0]).toMatchObject({ type: "wake", params: { caffeinate: true, seconds: 3600 } });
    expect(esp.received[0].params.delays.afterWakeMs).toBe(1500);
    expect(JSON.stringify(esp.received)).not.toContain("password");
    await Bun.sleep(30);
    const state = await (await fetch(`${h.base}/api/state`, { headers: { cookie } })).json() as any;
    expect(state.caffeinate.active).toBe(true);
    expect(state.caffeinate.until).toBeGreaterThan(Date.now());
  });

  test("wake can override caffeinate off and minutes", async () => {
    const cookie = await login(h);
    const esp = await connectFakeEsp(h);
    await post(h, "/api/wake", cookie, { caffeinate: false });
    expect(esp.received[0].params.caffeinate).toBe(false);
    await post(h, "/api/wake", cookie, { caffeinate: true, minutes: 0 });
    expect(esp.received[1].params).toMatchObject({ caffeinate: true, seconds: 0 });
  });

  test("sleep and stop clear the caffeinate state", async () => {
    const cookie = await login(h);
    await connectFakeEsp(h);
    await post(h, "/api/wake", cookie);
    await Bun.sleep(30);
    await post(h, "/api/stop-caffeinate", cookie);
    await Bun.sleep(30);
    const state = await (await fetch(`${h.base}/api/state`, { headers: { cookie } })).json() as any;
    expect(state.caffeinate.active).toBe(false);
  });

  test("503 when the ESP is offline", async () => {
    const cookie = await login(h);
    expect((await post(h, "/api/wake", cookie)).status).toBe(503);
  });

  test("409 when the ESP reports busy", async () => {
    const cookie = await login(h);
    await connectFakeEsp(h, "busy");
    expect((await post(h, "/api/sleep", cookie)).status).toBe(409);
  });

  test("400 on invalid minutes", async () => {
    const cookie = await login(h);
    await connectFakeEsp(h);
    expect((await post(h, "/api/wake", cookie, { minutes: -5 })).status).toBe(400);
  });

  test("a second ESP connection replaces the first", async () => {
    const cookie = await login(h);
    const a = await connectFakeEsp(h);
    const b = await connectFakeEsp(h);
    await post(h, "/api/sleep", cookie);
    expect(b.received.length).toBe(1);
    expect(a.received.length).toBe(0);
  });
});

describe("settings", () => {
  test("validates, persists and returns new settings immutably", async () => {
    const cookie = await login(h);
    const cur = (await (await fetch(`${h.base}/api/state`, { headers: { cookie } })).json() as any).settings;
    const bad = await fetch(`${h.base}/api/settings`, { method: "PUT", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ ...cur, caffeinateMinutes: -1 }) });
    expect(bad.status).toBe(400);
    const next = { ...cur, caffeinateMinutes: 120, caffeinateOnWake: false };
    const ok = await fetch(`${h.base}/api/settings`, { method: "PUT", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(next) });
    expect(ok.status).toBe(200);
    const state = await (await fetch(`${h.base}/api/state`, { headers: { cookie } })).json() as any;
    expect(state.settings).toEqual(next);
  });
});

describe("events", () => {
  test("SSE sends the current state first", async () => {
    const cookie = await login(h);
    const res = await fetch(`${h.base}/api/events`, { headers: { cookie } });
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const reader = res.body!.getReader();
    const { value } = await reader.read();
    const text = new TextDecoder().decode(value);
    expect(text).toContain("event: state");
    expect(text).toContain('"settings"');
    await reader.cancel();
  });

  test("unauthenticated SSE is rejected", async () => {
    expect((await fetch(`${h.base}/api/events`)).status).toBe(401);
  });
});

test("token constant is long enough for config validation", () => expect(TOKEN.length).toBeGreaterThanOrEqual(16));
