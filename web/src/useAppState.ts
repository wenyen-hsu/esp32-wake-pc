import { useEffect, useState } from "react";
import type { AppState } from "./types";

export type Connection = "connecting" | "live" | "unauthorized";

/** Subscribes to the server's SSE stream. Reconnects automatically (EventSource) and detects a lost session. */
export function useAppState(enabled: boolean): { state: AppState | null; connection: Connection } {
  const [state, setState] = useState<AppState | null>(null);
  const [connection, setConnection] = useState<Connection>("connecting");

  useEffect(() => {
    if (!enabled) return;
    const source = new EventSource("/api/events");
    source.addEventListener("state", (ev) => {
      setState(JSON.parse((ev as MessageEvent<string>).data) as AppState);
      setConnection("live");
    });
    source.onerror = () => {
      setConnection("connecting");
      fetch("/api/state").then((r) => r.status === 401 && setConnection("unauthorized")).catch(() => {});
    };
    return () => source.close();
  }, [enabled]);

  return { state, connection };
}
