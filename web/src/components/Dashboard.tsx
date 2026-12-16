import { Sunrise } from "lucide-react";
import type { AppState } from "../types";
import type { Connection } from "../useAppState";
import { Actions } from "./Actions";
import { LogList } from "./LogList";
import { SettingsPanel } from "./SettingsPanel";
import { StatusCard } from "./StatusCard";

export function Dashboard({ state, connection }: { readonly state: AppState; readonly connection: Connection }) {
  const live = connection === "live";
  return (
    <main className="shell">
      <header>
        <h1><Sunrise />Wake Mac</h1>
        <span className={live ? "live" : "warn"} role="status">{live ? "Live" : "Reconnecting…"}</span>
      </header>
      <StatusCard state={state} connection={connection} />
      <Actions state={state} connected={live} key={`${state.settings.caffeinateOnWake}-${state.settings.caffeinateMinutes}`} />
      <SettingsPanel settings={state.settings} />
      <LogList log={state.log} />
    </main>
  );
}
