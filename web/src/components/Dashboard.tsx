import type { AppState } from "../types";
import type { Connection } from "../useAppState";
import { Actions } from "./Actions";
import { LogList } from "./LogList";
import { SettingsPanel } from "./SettingsPanel";
import { StatusCard } from "./StatusCard";

export function Dashboard({ state, connection }: { readonly state: AppState; readonly connection: Connection }) {
  return (
    <main className="shell">
      <h1>Wake Mac</h1>
      <StatusCard state={state} connection={connection} />
      <Actions state={state} />
      <LogList log={state.log} />
      <SettingsPanel settings={state.settings} />
    </main>
  );
}
