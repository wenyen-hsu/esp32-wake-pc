# esp32-wake-pc — Implementation Plan

## Goal
From my phone (on Tailscale), open a page and press **Wake**: an ESP32-C3 acting as a
Bluetooth keyboard wakes my MacBook, types the login password, opens Terminal and starts
`caffeinate`. A **Sleep** button stops caffeinate and puts the Mac to sleep.

## Architecture

```
iPhone (tailnet)
   │ https://homeserver.<tailnet>.ts.net:8443   (tailscale serve, tailnet-only)
   ▼
homeserver ── Docker: wakepc (Bun + Hono, serves React build)  :8787
   ▲  WebSocket /esp  (LAN 192.168.1.50:8787, shared ESP_TOKEN)
   │  ESP dials OUT; no ports open on the ESP
ESP32-C3 (Wi-Fi + NimBLE HID keyboard)
   │ BLE HID
   ▼
MacBook Pro (lid open, asleep, on charger, no external display)
```

- The **Mac password and Wi-Fi credentials live only on the ESP**, baked in from `.env` at build
  time. The server only ever sends the command `wake`; the password never leaves the device.
- The server is the only thing that talks to the phone, and it is protected by a PIN.

## Repo layout

```
.env.example          WIFI_SSID, WIFI_PASSWORD, MAC_PASSWORD, ESP_TOKEN,
                      SERVER_HOST=192.168.1.50, SERVER_PORT=8787, UI_PIN
firmware/             PlatformIO, Arduino core, NimBLE-Arduino
  scripts/gen_secrets.py   .env -> include/secrets.h (gitignored)
  src/main.cpp             boot, loop
  src/wifi_link.*          Wi-Fi connect + reconnect
  src/server_link.*        WebSocket client, JSON protocol, heartbeat
  src/ble_keyboard.*       NimBLE HID keyboard, pairing/bonding, connection state
  src/sequences.*          pure "action -> list of key steps" builder (unit-tested natively)
  src/runner.*             executes steps with delays, one action at a time
  test/                    pio test -e native (sequence builder)
server/               Bun + Hono + TypeScript
  src/esp-hub.ts           single ESP connection, command ids, acks, timeouts
  src/auth.ts              PIN -> signed cookie (30 days), rate limit + lockout
  src/settings.ts          persisted JSON (volume): caffeinate default, delays
  src/routes.ts            REST: POST /api/wake|caffeinate|stop|sleep, GET/PUT /api/settings
  src/events.ts            SSE stream to browsers: esp online, ble connected, busy, log
  test/                    bun test (+ fake ESP client)
web/                  React + Vite + TypeScript, mobile-first
  status card · Wake button · caffeinate toggle + presets (30m/1h/2h/4h/∞)
  Stop caffeinate · Sleep · delay settings · live action log
deploy/               Dockerfile, compose.yaml, tailscale-serve.sh
e2e/                  Playwright: phone viewport, fake ESP, full wake/sleep flow
```

## ESP <-> server protocol (JSON over WebSocket)

- Server → ESP: `{id, type: "wake" | "caffeinate" | "stop_caffeinate" | "sleep", params}`
- ESP → server: `{type: "hello", fw}`, `{type: "status", ble, busy, rssi}` every 5 s,
  `{type: "ack" | "done" | "error", id, msg?}`
- Auth: `Authorization: Bearer ESP_TOKEN` on connect. The server rejects a second ESP and any
  command while the ESP is busy.

## Key sequences (US layout; every delay can be changed on the page)

| Action | Steps |
|---|---|
| wake | Shift → wait 1.5 s → type password → Enter → wait 3 s → *(if caffeinate on)* open Terminal → caffeinate cmd |
| open Terminal | Cmd+Space → wait 0.6 s → type `Terminal` → Enter → wait 1.5 s |
| caffeinate cmd | `caffeinate -dimsu -t <secs> </dev/null >/dev/null 2>&1 & disown; exit` + Enter (no `-t` for "until stopped") |
| stop caffeinate | open Terminal → `killall caffeinate; exit` + Enter |
| sleep | open Terminal → `killall caffeinate; (sleep 1; pmset sleepnow) & disown; exit` + Enter |

## Phases

0. **Spike (go/no-go gate).** Minimal BLE keyboard firmware. Pair with the Mac, put the Mac to
   sleep, send Shift and the password from a serial command. This proves Bluetooth wakes the
   Mac from sleep and that the lock screen accepts the typed password. If it fails, the fallback
   is an ESP32-S3 as a USB keyboard.
1. **Firmware**: Wi-Fi, WebSocket client, sequence builder (tests first), runner, status.
2. **Server**: ESP hub, PIN auth, settings, SSE, REST (tests first, with a fake ESP).
3. **Web**: React UI against the server, then Playwright E2E with a fake ESP.
4. **Deploy**: `docker compose up -d` on homeserver; `tailscale serve --bg --https=8443
   http://127.0.0.1:8787`; flash the ESP from the Mac with `pio run -t upload`.
5. **Hardening**: Tailscale ACL limiting :8443 to my devices; code + security review;
   ESP flash encryption (permanent eFuse burn; needs explicit confirmation).

## Needs from the user
- Fill in `.env` from `.env.example` (never committed).
- Click "Connect" on the Mac in Bluetooth settings when the ESP shows up as "WakeKey".
- Possibly the homeserver sudo password (for `tailscale set --operator` if serve refuses).
- Edit the Tailscale ACL in the admin console (I'll give the exact snippet).
- Keep the ESP powered when the Mac sleeps (a USB wall charger is safer than the Mac's port),
  within Bluetooth range.
