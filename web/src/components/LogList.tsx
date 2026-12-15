import type { LogEntry } from "../types";

export function LogList({ log }: { readonly log: readonly LogEntry[] }) {
  const recent = [...log].reverse().slice(0, 15);
  return (
    <section className="card" aria-label="Activity">
      <h2>Activity</h2>
      {recent.length === 0 && <p className="muted">Nothing yet.</p>}
      <ul className="log">
        {recent.map((e) => (
          <li key={`${e.ts}-${e.msg}`} className={e.level}>
            <time>{new Date(e.ts).toLocaleTimeString()}</time> {e.msg}
          </li>
        ))}
      </ul>
    </section>
  );
}
