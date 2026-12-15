import type { AppState, CaffeinateState, EspState, LogEntry, Settings } from "./types";

const MAX_LOG = 50;

const OFFLINE: EspState = { online: false, ble: false, busy: false, rssi: null, lastSeen: null };

/** Single source of truth. State objects are never mutated, only replaced. */
export class Store {
  private state: AppState;
  private readonly listeners = new Set<(s: AppState) => void>();

  constructor(settings: Settings, private readonly now: () => number = Date.now) {
    this.state = {
      esp: OFFLINE,
      caffeinate: { active: false, until: null },
      settings,
      log: [],
    };
  }

  snapshot(): AppState {
    const { caffeinate } = this.state;
    const expired = caffeinate.active && caffeinate.until !== null && caffeinate.until < this.now();
    return expired ? { ...this.state, caffeinate: { active: false, until: null } } : this.state;
  }

  subscribe(fn: (s: AppState) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private set(next: AppState): void {
    this.state = next;
    const snap = this.snapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  setEsp(patch: Partial<EspState> | "offline"): void {
    const esp = patch === "offline" ? OFFLINE : { ...this.state.esp, ...patch };
    this.set({ ...this.state, esp });
  }

  setCaffeinate(caffeinate: CaffeinateState): void {
    this.set({ ...this.state, caffeinate });
  }

  setSettings(settings: Settings): void {
    this.set({ ...this.state, settings });
  }

  log(level: LogEntry["level"], msg: string): void {
    const entry: LogEntry = { ts: this.now(), level, msg };
    this.set({ ...this.state, log: [...this.state.log, entry].slice(-MAX_LOG) });
  }
}
