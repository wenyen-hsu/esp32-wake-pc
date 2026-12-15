import type { AppState } from "../types";
import type { Connection } from "../useAppState";

function Dot({ ok, label }: { readonly ok: boolean; readonly label: string }) {
  return (
    <li>
      <span className={`dot ${ok ? "ok" : "bad"}`} aria-hidden="true" />
      <span>{label}</span>
    </li>
  );
}

export function caffeinateLabel(c: AppState["caffeinate"]): string {
  if (!c.active) return "Caffeinate off";
  if (c.until === null) return "Caffeinate on until stopped";
  return `Caffeinate on until ${new Date(c.until).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

export function StatusCard({ state, connection }: { readonly state: AppState; readonly connection: Connection }) {
  const { esp, caffeinate } = state;
  return (
    <section className="card" aria-label="Status">
      <h2>Status</h2>
      <ul className="status">
        <Dot ok={connection === "live"} label={connection === "live" ? "Live updates" : "Reconnecting…"} />
        <Dot ok={esp.online} label={esp.online ? "ESP online" : "ESP offline"} />
        <Dot ok={esp.ble} label={esp.ble ? "Bluetooth linked to Mac" : "Bluetooth not linked"} />
        <Dot ok={caffeinate.active} label={caffeinateLabel(caffeinate)} />
      </ul>
      {esp.busy && <p className="muted">Typing on the Mac…</p>}
    </section>
  );
}
