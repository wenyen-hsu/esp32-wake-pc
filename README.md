# esp32-wake-pc

> Wake and unlock a sleeping MacBook from your phone, using a $5 ESP32 pretending to be a Bluetooth keyboard.

![ESP32-C3](https://img.shields.io/badge/ESP32--C3-BLE%20HID-e7352c)
![Bun](https://img.shields.io/badge/server-Bun%20%2B%20TypeScript-f9f1e1)
![React](https://img.shields.io/badge/web-React%20%2B%20Vite-61dafb)
![Tailscale](https://img.shields.io/badge/access-Tailscale-242424)

A sleeping Mac can't be woken over the network without Wake-on-LAN (which MacBooks on battery or Wi-Fi mostly don't support). But it *will* wake when a Bluetooth keyboard sends a keypress. So this project puts a tiny keyboard in the loop: you tap **Wake Mac** on a web page, and an ESP32-C3 taps Shift, types your login password, and (optionally) opens Terminal and runs `caffeinate` so the Mac stays awake for the next hour or so.

## Contents
[How it works](#how-it-works) · [What you need](#what-you-need) · [Setup](#setup) · [Using it](#using-it) · [Configuration](#configuration) · [Security](#security-model) · [Development](#development) · [Troubleshooting](#troubleshooting)

## How it works

```mermaid
flowchart LR
    Phone["📱 Phone<br/>(on your tailnet)"]
    TS["🔒 Tailscale Serve<br/>HTTPS :8443"]
    Server["🐳 Server in Docker<br/>Bun + React UI<br/>:8787"]
    ESP["📟 ESP32-C3<br/>Wi-Fi + BLE keyboard"]
    Mac["💻 MacBook<br/>(asleep)"]

    Phone -- "HTTPS + PIN cookie" --> TS --> Server
    ESP -- "outbound WebSocket /esp<br/>Bearer ESP_TOKEN" --> Server
    ESP -- "Bluetooth HID keystrokes" --> Mac
```

The ESP **dials out** to the server, so nothing listens on the ESP and your router needs no port forwarding. The server only ever sends *command names and timings* (`wake`, `sleep`, ...). The Mac password lives on the ESP and is never sent over the network.

### What happens when you press Wake

```mermaid
sequenceDiagram
    autonumber
    actor You as You (phone)
    participant S as Server
    participant E as ESP32-C3
    participant M as MacBook

    You->>S: POST /api/wake (PIN session cookie)
    S->>E: {type: "wake", params: {caffeinate, seconds, delays}}
    E-->>S: ack
    E->>M: Shift (wakes the display)
    Note over E: wait afterWakeMs (1.5 s)
    E->>M: types password + Enter
    Note over E: wait afterPasswordMs (4 s)
    opt "Keep awake" is on
        E->>M: Ctrl+Opt+Cmd+T (hotkey from mac-helper)
        M->>M: opens a WakeKey Terminal window
        E->>M: caffeinate -dimsu -t 3600 ... & disown; exit
    end
    E-->>S: done
    S-->>You: live status over SSE
```

<details>
<summary><b>Click for the full key-sequence table</b></summary>

| Action | Keystrokes sent by the ESP |
|---|---|
| **wake** | Shift → wait → password → Enter → *(if keep-awake)* wait → open Terminal → `caffeinate` command |
| **caffeinate** | open Terminal → `caffeinate -dimsu [-t secs] </dev/null >/dev/null 2>&1 & disown; exit` |
| **stop caffeinate** | open Terminal → `killall caffeinate; exit` |
| **sleep** | open Terminal → `killall caffeinate; (sleep 1; pmset sleepnow) & disown; exit` |

"Open Terminal" is the global hotkey **Ctrl+Option+Cmd+T**, installed by `mac-helper/`. Every command ends in `exit`, so the Terminal window closes right away while `caffeinate` keeps running in the background. Layout is US keyboard. All delays are editable in the web UI.

</details>

### The ESP's states

```mermaid
stateDiagram-v2
    [*] --> Booting
    Booting --> WiFi: begin BLE + connect Wi-Fi
    WiFi --> Linked: WebSocket /esp accepted
    Linked --> Busy: command received
    Busy --> Linked: all keys typed (done)
    Linked --> WiFi: link lost (auto-retry every 3 s)
    note right of Linked
        Status heartbeat to the server
        every 5 s: ble, busy, rssi
    end note
```

### Project layout

```mermaid
flowchart TB
    subgraph repo["esp32-wake-pc"]
        fw["firmware/<br/>PlatformIO · NimBLE · WebSockets"]
        srv["server/<br/>Bun · REST · SSE · ESP hub"]
        web["web/<br/>React + Vite mobile UI"]
        e2e["e2e/<br/>Playwright + fake ESP"]
        mh["mac-helper/<br/>Terminal hotkey LaunchAgent"]
        dep["deploy/ + Dockerfile + compose.yaml"]
    end
    web -- "built into" --> srv
    srv -- "packaged by" --> dep
    fw -. "speaks the protocol of" .-> srv
    e2e -. "tests" .-> srv
    mh -. "answers the hotkey from" .-> fw
```

| Path | What it is |
|---|---|
| `firmware/` | ESP32-C3 firmware (Arduino + NimBLE). `lib/sequences` is pure logic that builds the key steps, unit-tested natively with `pio test -e native`. |
| `server/` | Bun + TypeScript. PIN login, signed session cookies, the single-ESP hub, settings persistence, SSE live updates. `bun test`. |
| `web/` | Mobile-first React UI: status card, Wake / Sleep, keep-awake presets (10m, 30m, 1h, 2h, 4h, ∞), delay settings, live log. |
| `e2e/` | Playwright tests running the real server with a simulated ESP. |
| `mac-helper/` | Swift LaunchAgent that registers the Ctrl+Option+Cmd+T hotkey and a dedicated "WakeKey" Terminal profile that closes on exit. |
| `deploy/` | Optional script to rsync the project to a home server and publish it with Tailscale Serve. |
| `docs/PLAN.md` | The original design notes. |

## What you need

- A **MacBook** (lid open, ideally on power) and an **ESP32-C3** board with native USB (for example an ESP32-C3-DevKitM-1). Other ESP32 variants with BLE should work but the build config targets the C3.
- A machine that is always on to run the server (Raspberry Pi, home server, NAS...) with **Docker**. It must be reachable by the ESP on your LAN.
- **Tailscale** on the server and your phone, to reach the UI privately from anywhere.
- On your computer: [PlatformIO](https://platformio.org/install/cli) (`pio`) and [Bun](https://bun.sh).
- A 2.4 GHz Wi-Fi network (the ESP32-C3 cannot use 5 GHz). Keep the ESP powered from a wall charger, within Bluetooth range of the Mac.

## Setup

### 1. Configure secrets

```bash
cp .env.example .env
```

Fill in `.env` (it is gitignored):

| Variable | Meaning |
|---|---|
| `WIFI_SSID`, `WIFI_PASSWORD` | 2.4 GHz Wi-Fi for the ESP. Baked into the firmware only. |
| `MAC_PASSWORD` | Your Mac login password. Baked into the firmware only. |
| `ESP_TOKEN` | Shared secret between ESP and server. Generate with `openssl rand -hex 24`. |
| `SERVER_HOST`, `SERVER_PORT` | LAN address and port of the machine running the server (default port `8787`). |
| `UI_PIN` | 6-digit PIN for the web UI. |

### 2. Flash the ESP32

```bash
cd firmware
pio run -t upload
```

A pre-build script (`scripts/gen_secrets.py`) turns `.env` into `include/secrets.h` (also gitignored). Uploading uses `--no-stub` at 115200 baud, which the C3's USB-JTAG port needs. Open the serial monitor (`pio device monitor`) and type `status` to see Wi-Fi, WebSocket and Bluetooth state.

### 3. Pair the Mac and install the hotkey helper

1. On the Mac open **System Settings → Bluetooth** and connect to the device named **WakeKey**.
2. Install the Terminal hotkey helper (no sudo):

   ```bash
   ./mac-helper/install.sh      # ./mac-helper/uninstall.sh to remove
   ```

   It compiles a tiny Swift program and loads it as a LaunchAgent. It needs the Xcode command line tools (`xcode-select --install`).

### 4. Start the server

On the always-on machine, in this repo:

```bash
docker compose up -d --build
```

Only `ESP_TOKEN` and `UI_PIN` are read from `.env` there. Or let the included script do it over SSH:

```bash
DEPLOY_HOST=my-server ./deploy/deploy.sh
```

The script rsyncs the project, copies just `ESP_TOKEN` and `UI_PIN` (never the Wi-Fi or Mac password), runs `docker compose up -d --build` and publishes the UI with `tailscale serve --bg --https=8443`.

### 5. Open it on your phone

Visit `https://<your-server>.<your-tailnet>.ts.net:8443`, enter the PIN, and add the page to your home screen. The status card turns green once the ESP is online and linked to the Mac over Bluetooth.

## Using it

| Control | What it does |
|---|---|
| **Wake Mac** | Wakes and unlocks the Mac. Waits up to 10 s for the Mac to reconnect over Bluetooth first. |
| **Sleep Mac** | Stops caffeinate and puts the Mac to sleep. |
| **Keep awake** | Choose a duration (10m / 30m / 1h / 2h / 4h / until stopped) and whether Wake starts it. You can also start or stop it on its own. |
| **Settings** | Defaults for keep-awake and the timing of each step. Slow Mac? Increase the delays. |
| **Log** | Live feed of what the ESP is doing. |

## Configuration

<details>
<summary><b>Server environment variables</b></summary>

| Variable | Default | |
|---|---|---|
| `ESP_TOKEN` | required (16+ chars) | Bearer token the ESP must present on `/esp`. |
| `UI_PIN` | required (6 digits) | Web UI PIN. |
| `PORT` | `8787` | Listen port. |
| `DATA_DIR` | `./data` (`/data` in Docker) | Where settings are persisted. |
| `WEB_DIR` | `../web/dist` | Built UI to serve. |
| `SESSION_SECRET` | derived from token + PIN | Optional override for cookie signing. |

</details>

<details>
<summary><b>HTTP API</b></summary>

All routes except login need the session cookie. The ESP uses `GET /esp` (WebSocket).

| Route | Body |
|---|---|
| `POST /api/login` | `{ "pin": "123456" }` |
| `GET /api/state` | |
| `PUT /api/settings` | settings object |
| `POST /api/wake` | `{ caffeinate?, minutes? }` |
| `POST /api/caffeinate` | `{ minutes }` (0 = until stopped) |
| `POST /api/stop-caffeinate` | |
| `POST /api/sleep` | |

ESP → server messages: `hello`, `status {ble, busy, rssi}` every 5 s, `ack`, `done`, `error`. Server → ESP: `{id, type, params}`.

</details>

<details>
<summary><b>Serial debug commands</b></summary>

Over USB serial at 115200 baud: `status` prints Wi-Fi, IP, gateway, WebSocket and BLE state; `wifi` runs diagnostics and scans networks.

</details>

## Security model

- **Secrets stay put.** Wi-Fi and Mac passwords exist only in the ESP firmware build. The server holds only `ESP_TOKEN` and `UI_PIN`.
- **Auth.** PIN login with timing-safe comparison, HMAC-signed `HttpOnly`, `SameSite=Strict` cookies (30 days), and rate limiting: 5 failures per client and 20 globally per 15 minutes.
- **Network.** The UI is meant to be reached through Tailscale. Port `8787` must be reachable on your LAN for the ESP, and the UI there is still PIN-protected, but do not expose it to the internet.
- **Tighten it further** with a Tailscale ACL that limits the HTTPS port to your own devices:
  ```json
  {"action": "accept", "src": ["<your-login>"], "dst": ["<your-server>:8443"]}
  ```
- **Physical risk.** Anyone who can read the ESP flash can read the Mac password. Treat the board like a key. ESP32 flash encryption is possible but permanently burns eFuses.
- Typing a password over Bluetooth to a locked Mac is a real trade-off. Use a dedicated, strong, unique Mac login and decide whether you accept that risk.

## Development

```bash
# server
cd server && bun install && bun test
ESP_TOKEN=$(openssl rand -hex 16) UI_PIN=123456 bun run dev

# web (Vite dev server)
cd web && bun install && bun run dev
bun run test && bun run build

# firmware logic tests (no hardware needed)
cd firmware && pio test -e native

# end-to-end (real server + simulated ESP)
cd e2e && bun install && bunx playwright test
```

## Troubleshooting

- **ESP never goes online.** Check `status` over serial. The SSID must be 2.4 GHz and `SERVER_HOST` must be the server's LAN IP. `wifi` shows whether your network is visible.
- **Wake types the password but the Mac ignores it.** Raise "Shift → password" in Settings. The lock screen needs a moment to appear.
- **Terminal never opens.** Confirm `./mac-helper/install.sh` ran and that Ctrl+Option+Cmd+T works from your keyboard.
- **Bluetooth keeps dropping.** Wi-Fi and BLE share one radio. Move the ESP closer to the Mac and use a stable power supply.
- **Caffeinate command typed in the wrong place.** The ESP types blindly. Make sure the keyboard layout is US and nothing else grabs focus after unlock.
