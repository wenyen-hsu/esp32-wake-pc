import { expect, test, type Page } from "@playwright/test";
import WebSocket from "ws";
import { PIN, PORT, TOKEN } from "./playwright.config";

function connectEsp(): Promise<{ ws: WebSocket; received: any[] }> {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/esp`, { headers: { Authorization: `Bearer ${TOKEN}` } });
  const received: any[] = [];
  ws.on("message", (raw) => {
    const msg = JSON.parse(String(raw));
    received.push(msg);
    ws.send(JSON.stringify({ type: "ack", id: msg.id }));
    setTimeout(() => ws.send(JSON.stringify({ type: "done", id: msg.id })), 100);
  });
  return new Promise((resolve, reject) => {
    ws.on("open", () => {
      ws.send(JSON.stringify({ type: "status", ble: true, busy: false, rssi: -48, uptime: 1 }));
      resolve({ ws, received });
    });
    ws.on("error", reject);
  });
}

async function signIn(page: Page) {
  await page.goto("/");
  await page.getByLabel("PIN").fill(PIN);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("heading", { name: "Wake Mac" })).toBeVisible();
}

test("login, wake with caffeinate, sleep, and live status from the ESP", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("PIN").fill("000000");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("alert")).toContainText("Wrong PIN");

  await page.getByLabel("PIN").fill(PIN);
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("heading", { name: "Wake Mac" })).toBeVisible();
  await expect(page.getByText("ESP offline")).toBeVisible();
  await expect(page.getByRole("button", { name: "Wake Mac" })).toBeDisabled();

  const { ws, received } = await connectEsp();
  await expect(page.getByText("ESP online")).toBeVisible();
  await expect(page.getByText("Bluetooth linked to Mac")).toBeVisible();

  await page.getByRole("button", { name: "4h" }).click();
  await page.getByRole("button", { name: "Wake Mac" }).click();
  await expect(page.getByText(/Caffeinate on until/)).toBeVisible();
  expect(received[0]).toMatchObject({ type: "wake", params: { caffeinate: true, seconds: 14400 } });
  await expect(page.getByText("wake done")).toBeVisible();

  await page.getByRole("button", { name: "Sleep Mac" }).click();
  await expect(page.getByText("Caffeinate off")).toBeVisible();
  expect(received[1]).toMatchObject({ type: "sleep" });

  ws.close();
  await expect(page.getByText("ESP offline")).toBeVisible();
  await page.screenshot({ path: "test-results/phone-final.png", fullPage: true });
});

test("session persists across reloads (30-day cookie)", async ({ page }) => {
  await signIn(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Wake Mac" })).toBeVisible();
});

test("saved settings change what Wake sends", async ({ page }) => {
  await signIn(page);
  await page.getByText("Defaults & timing").click();
  await page.getByLabel("Default caffeinate minutes (0 = until stopped)").fill("45");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  const { ws, received } = await connectEsp();
  await page.reload();
  await page.getByRole("button", { name: "Wake Mac" }).click();
  await expect(page.getByText("wake done")).toBeVisible();
  expect(received[0].params.seconds).toBe(45 * 60);
  ws.close();
});

test("phone controls fit narrow screens and stay usable at larger widths", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("PIN").waitFor();
  await page.screenshot({ path: "test-results/pin.png" });
  await signIn(page);
  const { ws } = await connectEsp();
  await expect(page.getByText("ESP online")).toBeVisible();
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 812 });
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.getByRole("button", { name: "Start now" })).toBeInViewport();
    if (width === 375) await page.screenshot({ path: "test-results/online.png" });
  }
  ws.close();
});
