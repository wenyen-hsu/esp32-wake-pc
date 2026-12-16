# esp32-wake-pc

Wake and unlock a sleeping MacBook from your phone. An ESP32-C3 acts as a Bluetooth keyboard
(types the Mac password, opens Terminal, runs `caffeinate`), controlled from a React page
served over Tailscale. See `docs/PLAN.md` for the design.

## Layout
- `firmware/` PlatformIO (Arduino + NimBLE). `pio test -e native` for the key-sequence tests.
- `server/` Bun + TypeScript (`bun test`). ESP connects out over WebSocket `/esp`.
- `web/` React + Vite (`bun run test`, `bun run build`).
- `e2e/` Playwright with a simulated ESP (`bunx playwright test`).
- `mac-helper/` installs the Ctrl+Option+Cmd+T "open Terminal" hotkey the ESP presses (`./mac-helper/install.sh`, `uninstall.sh` to remove). The shortcut opens a dedicated WakeKey Terminal profile. Each command ends with `exit`, so its window closes immediately while background tasks such as `caffeinate` continue. Your default Terminal profile stays unchanged.
- `deploy/deploy.sh` rsync + `docker compose up` on `homeserver` + `tailscale serve --https=8443`.

## Setup
1. `cp .env.example .env` and fill it in (never committed).
2. Firmware: `cd firmware && pio run -t upload` (flashes with `--no-stub`, needed for the C3 USB port).
3. Pair "WakeKey" in macOS Bluetooth settings once, then run `./mac-helper/install.sh` on the Mac.
4. `./deploy/deploy.sh`, then open `https://homeserver.<tailnet>.ts.net:8443`.

## Serial commands (debug)
`status` (wifi/ble/busy) · `wifi` (diagnostics, scans networks).

## Notes
- The Mac password and Wi-Fi credentials exist only in the ESP firmware build; the server only
  sends command names and timing.
- Port 8787 on the server is reachable on the home LAN (the ESP needs it). The UI there is still
  PIN protected and rate limited; the tailnet URL is the intended entry point.
- Restrict `:8443` to your own devices with a Tailscale ACL, e.g. in the admin console:
  `{"action": "accept", "src": ["<your-login>"], "dst": ["homeserver:8443"]}`.
