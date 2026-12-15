export interface Config {
  readonly espToken: string;
  readonly uiPin: string;
  readonly sessionSecret: string;
  readonly port: number;
  readonly dataDir: string;
  readonly webDir: string;
}

export function loadConfig(env: Record<string, string | undefined>): Config {
  const espToken = env.ESP_TOKEN ?? "";
  const uiPin = env.UI_PIN ?? "";
  if (espToken.length < 16) throw new Error("ESP_TOKEN must be set (16+ chars)");
  if (!/^\d{6}$/.test(uiPin)) throw new Error("UI_PIN must be exactly 6 digits");
  const port = Number(env.PORT ?? 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT is invalid");
  return {
    espToken,
    uiPin,
    // Derived by default so the PIN alone never signs cookies; override with SESSION_SECRET.
    sessionSecret: env.SESSION_SECRET ?? `${espToken}:session:${uiPin}`,
    port,
    dataDir: env.DATA_DIR ?? "./data",
    webDir: env.WEB_DIR ?? "../web/dist",
  };
}
