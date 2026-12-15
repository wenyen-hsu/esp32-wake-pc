# syntax=docker/dockerfile:1
FROM oven/bun:1 AS web
WORKDIR /app/web
COPY web/package.json web/bun.lock* ./
RUN bun install --frozen-lockfile
COPY web ./
RUN bun run build

FROM oven/bun:1 AS server-deps
WORKDIR /app/server
COPY server/package.json server/bun.lock* ./
RUN bun install --frozen-lockfile --production

FROM oven/bun:1-slim
WORKDIR /app/server
ENV NODE_ENV=production PORT=8787 DATA_DIR=/data WEB_DIR=/app/web/dist
COPY --from=server-deps /app/server/node_modules ./node_modules
COPY server/package.json ./
COPY server/src ./src
COPY --from=web /app/web/dist /app/web/dist
RUN mkdir -p /data && chown bun:bun /data
USER bun
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s CMD bun -e "fetch('http://127.0.0.1:8787/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["bun", "src/index.ts"]
