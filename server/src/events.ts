import type { Store } from "./store";

const HEARTBEAT_MS = 15_000;

export function eventStream(store: Store): Response {
  const encoder = new TextEncoder();
  let cleanup = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const push = (chunk: string) => {
        try { controller.enqueue(encoder.encode(chunk)); } catch { cleanup(); }
      };
      const sendState = () => push(`event: state\ndata: ${JSON.stringify(store.snapshot())}\n\n`);
      sendState();
      const unsubscribe = store.subscribe(sendState);
      const beat = setInterval(() => push(": ping\n\n"), HEARTBEAT_MS);
      cleanup = () => { clearInterval(beat); unsubscribe(); };
    },
    cancel() { cleanup(); },
  });
  return new Response(body, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive", "x-accel-buffering": "no" },
  });
}
