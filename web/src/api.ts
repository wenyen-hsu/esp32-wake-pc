import type { Settings } from "./types";

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function request(method: string, path: string, body?: unknown): Promise<unknown> {
  const res = await fetch(path, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data;
}

export const api = {
  login: (pin: string) => request("POST", "/api/login", { pin }),
  wake: (opts: { caffeinate?: boolean; minutes?: number } = {}) => request("POST", "/api/wake", opts),
  caffeinate: (minutes: number) => request("POST", "/api/caffeinate", { minutes }),
  stopCaffeinate: () => request("POST", "/api/stop-caffeinate"),
  sleep: () => request("POST", "/api/sleep"),
  saveSettings: (s: Settings) => request("PUT", "/api/settings", s),
};
