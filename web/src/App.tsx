import { useEffect, useState } from "react";
import { Dashboard } from "./components/Dashboard";
import { Login } from "./components/Login";
import { useAppState } from "./useAppState";

type Auth = "checking" | "in" | "out";

export function App() {
  const [auth, setAuth] = useState<Auth>("checking");
  const { state, connection } = useAppState(auth === "in");

  useEffect(() => {
    fetch("/api/state").then((r) => setAuth(r.ok ? "in" : "out")).catch(() => setAuth("out"));
  }, []);

  useEffect(() => {
    if (connection === "unauthorized") setAuth("out");
  }, [connection]);

  if (auth === "checking") return <main className="shell"><p className="muted">Loading…</p></main>;
  if (auth === "out") return <Login onSuccess={() => setAuth("in")} />;
  if (!state) return <main className="shell"><p className="muted">Connecting…</p></main>;
  return <Dashboard state={state} connection={connection} />;
}
