import { Coffee, Moon, Power, Play, Square } from "lucide-react";
import { caffeinateLabel } from "./StatusCard";
import { useState } from "react";
import { api, ApiError } from "../api";
import type { AppState } from "../types";

const PRESETS: readonly { readonly label: string; readonly minutes: number }[] = [
  { label: "10m", minutes: 10 }, { label: "30m", minutes: 30 }, { label: "1h", minutes: 60 }, { label: "2h", minutes: 120 },
  { label: "4h", minutes: 240 }, { label: "∞", minutes: 0 },
];

export function Actions({ state, connected = true }: { readonly state: AppState; readonly connected?: boolean }) {
  const { settings, esp } = state;
  const [caffeinate, setCaffeinate] = useState(settings.caffeinateOnWake);
  const [minutes, setMinutes] = useState(settings.caffeinateMinutes);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const idle = connected && esp.online && !esp.busy && pending === null;
  const ready = idle && esp.ble; // typing into the Mac needs the Bluetooth link
  const wakeReady = idle;        // Wake waits for the Mac to (re)connect, so it only needs the ESP

  async function run(name: string, fn: () => Promise<unknown>) {
    setPending(name);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reach the server");
    } finally {
      setPending(null);
    }
  }

  return (
    <section className="actions" aria-label="Actions">
      <div className="grid2 power">
        <button className="primary" disabled={!wakeReady} onClick={() => run("wake", () => api.wake({ caffeinate, minutes }))}>
          <Power />{pending === "wake" ? "Waking…" : "Wake Mac"}
        </button>
        <button disabled={!ready} onClick={() => run("sleep", () => api.sleep())}>
          <Moon />{pending === "sleep" ? "Sleeping…" : "Sleep Mac"}
        </button>
      </div>
      <div role="status" className="feedback">
        {esp.busy && <p>Typing on the Mac…</p>}
        {!esp.online && <p>Waiting for the ESP to connect.</p>}
        {!esp.ble && esp.online && <p>The Mac isn't linked over Bluetooth. Wake waits up to 10 seconds for it to reconnect.</p>}
        {error && <p role="alert" className="error">{error}</p>}
      </div>
      <div className="card coffee">
        <div className="row">
          <div><h2><Coffee />Keep awake</h2>
            <p className="muted" role="status">{caffeinateLabel(state.caffeinate)}</p>
          </div>
          <label className="switch">
            <span>On wake</span>
            <input aria-label="Run caffeinate" type="checkbox" checked={caffeinate} onChange={(e) => setCaffeinate(e.target.checked)} />
          </label>
        </div>
        {!PRESETS.some(p => p.minutes === minutes) && <p className="muted">Custom duration · {minutes} min</p>}
        <div className="chips" role="group" aria-label="Caffeinate duration">
          {PRESETS.map((p) => (
            <button
              aria-label={p.minutes === 0 ? "Until stopped" : undefined} key={p.label} type="button" className={`chip ${minutes === p.minutes ? "on" : ""}`}
              aria-pressed={minutes === p.minutes} onClick={() => setMinutes(p.minutes)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid2">
          <button aria-label="Start now" disabled={!ready} onClick={() => run("caffeinate", () => api.caffeinate(minutes))}><Play />{pending === "caffeinate" ? "Starting…" : "Start now"}</button>
          <button aria-label="Stop caffeinate" disabled={!ready} onClick={() => run("stop", () => api.stopCaffeinate())}><Square />{pending === "stop" ? "Stopping…" : "Stop"}</button>
        </div>
      </div>
    </section>
  );
}
