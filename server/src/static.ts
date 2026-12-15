import { existsSync, statSync } from "node:fs";
import { join, normalize, resolve } from "node:path";

export function serveStatic(webDir: string, pathname: string): Response {
  const root = resolve(webDir);
  const requested = resolve(join(root, normalize(pathname)));
  const insideRoot = requested === root || requested.startsWith(root + "/");
  const isFile = insideRoot && existsSync(requested) && statSync(requested).isFile();
  const target = isFile ? requested : join(root, "index.html"); // SPA fallback
  if (!existsSync(target)) return new Response("Not found", { status: 404 });
  const immutable = pathname.startsWith("/assets/");
  return new Response(Bun.file(target), {
    headers: { "cache-control": immutable ? "public, max-age=31536000, immutable" : "no-cache" },
  });
}
