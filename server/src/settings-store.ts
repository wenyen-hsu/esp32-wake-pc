import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_SETTINGS, settingsSchema, type Settings } from "./types";

export function loadSettings(dataDir: string): Settings {
  const file = join(dataDir, "settings.json");
  if (!existsSync(file)) return DEFAULT_SETTINGS;
  try {
    return settingsSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  } catch (err) {
    console.error("[settings] invalid settings.json, using defaults:", err);
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(dataDir: string, settings: Settings): void {
  mkdirSync(dataDir, { recursive: true });
  const file = join(dataDir, "settings.json");
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(settings, null, 2));
  renameSync(tmp, file);
}
