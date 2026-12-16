import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { api, ApiError } from "../api";
import type { Delays, Settings } from "../types";

const DELAY_FIELDS: readonly { readonly key: keyof Delays; readonly label: string }[] = [
  { key: "afterWakeMs", label: "Shift → password (ms)" },
  { key: "afterPasswordMs", label: "Login → Terminal hotkey (ms)" },
  { key: "terminalOpenMs", label: "Hotkey → Terminal ready (ms)" },
  { key: "afterCommandMs", label: "After command (ms)" },
];

export function SettingsPanel({ settings }: { readonly settings: Settings }) {
  const [draft, setDraft] = useState<Settings>(settings);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | string>("idle");

  async function save() {
    setStatus("saving");
    try {
      await api.saveSettings(draft);
      setStatus("saved");
    } catch (err) {
      setStatus(err instanceof ApiError ? err.message : "Could not reach the server");
    }
  }

  const setDelay = (key: keyof Delays, value: number) =>
    setDraft((d) => ({ ...d, delays: { ...d.delays, [key]: value } }));

  return (
    <details className="card">
      <summary><SlidersHorizontal />Defaults &amp; timing</summary>
      <label className="switch">
        <input
          type="checkbox" checked={draft.caffeinateOnWake}
          onChange={(e) => setDraft((d) => ({ ...d, caffeinateOnWake: e.target.checked }))}
        />
        <span>Run caffeinate on wake</span>
      </label>
      <label htmlFor="mins">Default caffeinate minutes (0 = until stopped)</label>
      <input
        id="mins" type="number" min={0} max={1440} value={draft.caffeinateMinutes}
        onChange={(e) => setDraft((d) => ({ ...d, caffeinateMinutes: Number(e.target.value) }))}
      />
      {DELAY_FIELDS.map((f) => (
        <div key={f.key}>
          <label htmlFor={f.key}>{f.label}</label>
          <input
            id={f.key} type="number" min={100} step={100} value={draft.delays[f.key]}
            onChange={(e) => setDelay(f.key, Number(e.target.value))}
          />
        </div>
      ))}
      <button className="primary" disabled={status === "saving"} onClick={save}>Save</button>
      {status === "saved" && <p className="muted">Saved.</p>}
      {status !== "idle" && status !== "saving" && status !== "saved" && <p role="alert" className="error">{status}</p>}
    </details>
  );
}
