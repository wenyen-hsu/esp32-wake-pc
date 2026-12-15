import { useState } from "react";
import { api, ApiError } from "../api";
import type { AppState } from "../types";

const PRESETS: readonly { readonly label: string; readonly minutes: number }[] = [
  { label: "30m", minutes: 30 }, { label: "1h", minutes: 60 }, { label: "2h", minutes: 120 },
  { label: "4h", minutes: 240 }, { label: "∞", minutes: 0 },
];

export function Actions({ state }: { readonly state: AppState }) {
  const { settings, esp } = state;
  const [caffeinate, setCaffeinate] = useState(settings.caffeinateOnWake);
  const [minutes, setMinutes] = useState(settings.caffeinateMinutes);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const idle = esp.online && !esp.busy && pending === null;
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
    <section className="card" aria-label="Actions">
      <button className="primary big" disabled={!wakeReady} onClick={() => run("wake", () => api.wake({ caffeinate, minutes }))}>
        {pending === "wake" ? "Waking…" : "Wake Mac"}
      </button>

      <div className="row">
        <label className="switch">
          <input type="checkbox" checked={caffeinate} onChange={(e) => setCaffeinate(e.target.checked)} />
          <span>Run caffeinate</span>
        </label>
      </div>
      <div className="chips" role="group" aria-label="Caffeinate duration">
        {PRESETS.map((p) => (
          <button
            key={p.label} type="button" className={`chip ${minutes === p.minutes ? "on" : ""}`}
            aria-pressed={minutes === p.minutes} disabled={!caffeinate} onClick={() => setMinutes(p.minutes)}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid2">
        <button disabled={!ready} onClick={() => run("caffeinate", () => api.caffeinate(minutes))}>Caffeinate only</button>
        <button disabled={!ready} onClick={() => run("stop", () => api.stopCaffeinate())}>Stop caffeinate</button>
      </div>
      <button className="danger" disabled={!ready} onClick={() => run("sleep", () => api.sleep())}>
        {pending === "sleep" ? "Sleeping…" : "Sleep Mac"}
      </button>
      {!esp.ble && esp.online && <p className="muted">The Mac isn't linked over Bluetooth. Wake will wait up to 10 s for it to reconnect.</p>}
      {error && <p role="alert" className="error">{error}</p>}
    </section>
  );
}
