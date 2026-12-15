export interface Delays {
  readonly afterWakeMs: number;
  readonly afterPasswordMs: number;
  readonly spotlightMs: number;
  readonly terminalOpenMs: number;
  readonly afterCommandMs: number;
}
export interface Settings {
  readonly caffeinateOnWake: boolean;
  readonly caffeinateMinutes: number;
  readonly delays: Delays;
}
export interface EspState {
  readonly online: boolean;
  readonly ble: boolean;
  readonly busy: boolean;
  readonly rssi: number | null;
  readonly lastSeen: number | null;
}
export interface LogEntry { readonly ts: number; readonly level: "info" | "error"; readonly msg: string }
export interface AppState {
  readonly esp: EspState;
  readonly caffeinate: { readonly active: boolean; readonly until: number | null };
  readonly settings: Settings;
  readonly log: readonly LogEntry[];
}
