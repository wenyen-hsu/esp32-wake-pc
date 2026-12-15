import { defineConfig, devices } from "@playwright/test";

export const PORT = 8799;
export const PIN = "654321";
export const TOKEN = "e2e-token-0123456789abcdef0123";

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  workers: 1,
  use: { baseURL: `http://127.0.0.1:${PORT}`, ...devices["Pixel 7"] },
  webServer: {
    command: "bun ../server/src/index.ts",
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
    env: {
      PORT: String(PORT), UI_PIN: PIN, ESP_TOKEN: TOKEN,
      DATA_DIR: "/tmp/wakepc-e2e-data", WEB_DIR: "../web/dist",
    },
  },
});
