import { useState, type FormEvent } from "react";
import { api, ApiError } from "../api";

export function Login({ onSuccess }: { readonly onSuccess: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.login(pin);
      onSuccess();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reach the server");
      setPin("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="shell narrow">
      <form className="card" onSubmit={submit}>
        <h1>Wake Mac</h1>
        <label htmlFor="pin">PIN</label>
        <input
          id="pin" className="pin" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
          pattern="\d{6}" value={pin} autoFocus
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
        />
        {error && <p role="alert" className="error">{error}</p>}
        <button className="primary" disabled={busy || pin.length !== 6}>Unlock</button>
      </form>
    </main>
  );
}
