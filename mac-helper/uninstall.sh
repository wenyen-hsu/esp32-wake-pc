#!/usr/bin/env bash
set -euo pipefail
LABEL="com.wakepc.hotkey"
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
rm -f "$HOME/Library/LaunchAgents/$LABEL.plist" "$HOME/.local/bin/wakekey-hotkey" "$HOME/.local/bin/WakeKey.terminal"
echo "Removed."
