import { z } from "zod";
import { HttpError } from "./http";
import type { Store } from "./store";
import type { CommandParams, CommandType } from "./types";

const ACK_TIMEOUT_MS = 5_000;
const DONE_TIMEOUT_MS = 120_000;

const messageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("hello"), fw: z.string().optional() }),
  z.object({
    type: z.literal("status"),
    ble: z.boolean(),
    busy: z.boolean(),
    bleDrops: z.number().optional(),
    rssi: z.number().nullable().optional(),
  }),
  z.object({ type: z.literal("ack"), id: z.string() }),
  z.object({ type: z.literal("done"), id: z.string() }),
  z.object({ type: z.literal("error"), id: z.string(), msg: z.string().optional() }),
]);

export interface EspSocket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

interface Pending {
  readonly type: CommandType;
  readonly params: CommandParams;
  readonly onAck: () => void;
  readonly onFail: (err: HttpError) => void;
  readonly timer: ReturnType<typeof setTimeout>;
  acked: boolean;
}

export class EspHub {
  private socket: EspSocket | null = null;
  private pending = new Map<string, Pending>();

  constructor(
    private readonly store: Store,
    private readonly now: () => number = Date.now,
  ) {}

  attach(ws: EspSocket): void {
    const old = this.socket;
    this.socket = ws;
    this.failAll("ESP reconnected");
    old?.close(4000, "replaced");
    this.store.setEsp({ online: true, lastSeen: this.now() });
    this.store.log("info", "ESP connected");
  }

  detach(ws: EspSocket): void {
    if (this.socket !== ws) return; // an already-replaced socket closing
    this.socket = null;
    this.failAll("ESP disconnected");
    this.store.setEsp("offline");
    this.store.log("error", "ESP disconnected");
  }

  handleMessage(ws: EspSocket, raw: string): void {
    if (ws !== this.socket) return;
    let msg: z.infer<typeof messageSchema>;
    try {
      msg = messageSchema.parse(JSON.parse(raw));
    } catch {
      this.store.log("error", "ignored malformed ESP message");
      return;
    }
    const lastSeen = this.now();
    switch (msg.type) {
      case "hello":
        this.store.setEsp({ lastSeen });
        break;
      case "status":
        this.store.setEsp({ ble: msg.ble, busy: msg.busy, rssi: msg.rssi ?? null, bleDrops: msg.bleDrops ?? 0, lastSeen });
        break;
      case "ack":
        this.pending.get(msg.id)?.onAck();
        break;
      case "done":
        this.complete(msg.id);
        break;
      case "error":
        this.fail(msg.id, msg.msg ?? "unknown ESP error");
        break;
    }
  }

  /** Resolves with the command id once the ESP acknowledges it. */
  sendCommand(type: CommandType, params: CommandParams): Promise<string> {
    const socket = this.socket;
    if (!socket) return Promise.reject(new HttpError(503, "ESP is offline"));
    if (this.pending.size > 0) return Promise.reject(new HttpError(409, "ESP is busy with another action"));

    const id = crypto.randomUUID();
    return new Promise<string>((resolve, reject) => {
      const ackTimer = setTimeout(() => {
        clearTimeout(entry.timer);
        this.pending.delete(id);
        reject(new HttpError(504, "ESP did not acknowledge the command"));
      }, ACK_TIMEOUT_MS);

      const entry: Pending = {
        type,
        params,
        acked: false,
        timer: setTimeout(() => this.fail(id, "timed out waiting for completion"), DONE_TIMEOUT_MS),
        onAck: () => {
          entry.acked = true;
          clearTimeout(ackTimer);
          this.store.log("info", `${type} started`);
          resolve(id);
        },
        onFail: (err) => {
          clearTimeout(ackTimer);
          reject(err);
        },
      };
      this.pending.set(id, entry);
      socket.send(JSON.stringify({ id, type, params }));
    });
  }

  private complete(id: string): void {
    const p = this.pending.get(id);
    if (!p) return;
    clearTimeout(p.timer);
    this.pending.delete(id);
    this.store.log("info", `${p.type} done`);
    this.applyCaffeinate(p);
  }

  private fail(id: string, reason: string): void {
    const p = this.pending.get(id);
    if (!p) return;
    clearTimeout(p.timer);
    this.pending.delete(id);
    this.store.log("error", `${p.type} failed: ${reason}`);
    p.onFail(new HttpError(reason === "busy" ? 409 : 502, reason));
  }

  private failAll(reason: string): void {
    for (const id of [...this.pending.keys()]) this.fail(id, reason);
  }

  private applyCaffeinate(p: Pending): void {
    const starts = (p.type === "wake" && p.params.caffeinate) || p.type === "caffeinate";
    if (starts) {
      const secs = p.params.seconds ?? 0;
      this.store.setCaffeinate({ active: true, until: secs > 0 ? this.now() + secs * 1000 : null });
    } else if (p.type === "stop_caffeinate" || p.type === "sleep") {
      this.store.setCaffeinate({ active: false, until: null });
    }
  }
}
