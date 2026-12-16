import { Bluetooth, Wifi } from "lucide-react";
import { Horizon } from "./Horizon";
import type { AppState } from "../types";
import type { Connection } from "../useAppState";

export function caffeinateLabel(c: AppState["caffeinate"]): string {
  if (!c.active) return "Caffeinate off";
  if (c.until === null) return "Caffeinate on until stopped";
  return `Caffeinate on until ${new Date(c.until).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

export function StatusCard({ state, connection }: { readonly state: AppState; readonly connection: Connection }) {
  const { esp } = state;
  const live = connection === "live";
  return (
    <section className="card device" aria-label="Status">
      <Horizon />
      <div className="status" role="status">
        <span className={live && esp.online ? "ok" : "warn"}><Wifi />{!live ? "ESP unknown" : esp.online ? "ESP online" : "ESP offline"}</span>
        <span className={live && esp.ble ? "ok" : "warn"}><Bluetooth />{!live ? "Bluetooth unknown" : esp.ble ? "Bluetooth linked to Mac" : "Bluetooth not linked"}</span>
      </div>
    </section>
  );
}
