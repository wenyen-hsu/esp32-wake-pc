#!/usr/bin/env bash
# Installs the Ctrl+Option+Cmd+T "open Terminal" hotkey as a per-user LaunchAgent. No sudo.
set -euo pipefail
cd "$(dirname "$0")"
BIN="$HOME/.local/bin/wakekey-hotkey"
PLIST="$HOME/Library/LaunchAgents/com.wakepc.hotkey.plist"
LABEL="com.wakepc.hotkey"

mkdir -p "$(dirname "$BIN")" "$(dirname "$PLIST")"
install -m 600 WakeKey.terminal "$(dirname "$BIN")/WakeKey.terminal"
swiftc -O wakekey-hotkey.swift -o "$BIN"

cat > "$PLIST" <<PLIST_EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>$BIN</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ProcessType</key><string>Interactive</string>
</dict></plist>
PLIST_EOF

launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
# bootout returns before launchd finishes unregistering the old job.
for attempt in 1 2 3 4 5; do
  if launchctl bootstrap "gui/$(id -u)" "$PLIST" 2>/dev/null; then
    break
  fi
  sleep 0.5
done
launchctl print "gui/$(id -u)/$LABEL" >/dev/null
echo "Installed. Hotkey: Ctrl+Option+Cmd+T opens a new Terminal window."
