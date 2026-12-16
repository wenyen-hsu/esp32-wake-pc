#!/usr/bin/env bash
# Deploy the server+UI to the home server (ssh host "homeserver", override with DEPLOY_HOST) and publish it on the tailnet.
# Only ESP_TOKEN and UI_PIN are copied from the local .env (never the Wi-Fi or Mac passwords).
set -euo pipefail
HOST="${DEPLOY_HOST:-homeserver}"
DIR="${DEPLOY_DIR:-wakepc}"
cd "$(dirname "$0")/.."

rsync -az --delete --exclude-from=.dockerignore --exclude='.env' --exclude='.git' \
  --include='Dockerfile' --include='compose.yaml' --include='.dockerignore' ./ "$HOST:$DIR/"
grep -E '^(ESP_TOKEN|UI_PIN)=' .env | ssh "$HOST" "umask 077; cat > $DIR/.env"
ssh "$HOST" "cd $DIR && docker compose up -d --build"
ssh "$HOST" "tailscale serve --bg --https=8443 http://127.0.0.1:8787"
ssh "$HOST" "tailscale serve status"
