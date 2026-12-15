import { z } from "zod";

export const delaysSchema = z.object({
  afterWakeMs: z.number().int().min(200).max(10_000),
  afterPasswordMs: z.number().int().min(500).max(20_000),
  spotlightMs: z.number().int().min(200).max(5_000),
  terminalOpenMs: z.number().int().min(500).max(10_000),
  afterCommandMs: z.number().int().min(100).max(5_000),
});

export const settingsSchema = z.object({
  caffeinateOnWake: z.boolean(),
  caffeinateMinutes: z.number().int().min(0).max(24 * 60), // 0 = until stopped
  delays: delaysSchema,
});

export type Delays = z.infer<typeof delaysSchema>;
export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = {
  caffeinateOnWake: true,
  caffeinateMinutes: 60,
  delays: {
    afterWakeMs: 1500,
    afterPasswordMs: 4000,
    spotlightMs: 700,
    terminalOpenMs: 2000,
    afterCommandMs: 500,
  },
};

export type CommandType = "wake" | "caffeinate" | "stop_caffeinate" | "sleep";

export interface CommandParams {
  readonly caffeinate?: boolean;
  readonly seconds?: number;
  readonly delays?: Delays;
}

export interface EspState {
  readonly online: boolean;
  readonly ble: boolean;
  readonly busy: boolean;
  readonly rssi: number | null;
  readonly lastSeen: number | null;
}

export interface CaffeinateState {
  readonly active: boolean;
  readonly until: number | null; // epoch ms; null + active = until stopped
}

export interface LogEntry {
  readonly ts: number;
  readonly level: "info" | "error";
  readonly msg: string;
}

export interface AppState {
  readonly esp: EspState;
  readonly caffeinate: CaffeinateState;
  readonly settings: Settings;
  readonly log: readonly LogEntry[];
}
