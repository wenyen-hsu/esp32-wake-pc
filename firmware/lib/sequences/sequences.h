#pragma once
// Pure builders: action -> list of keyboard steps. No hardware access, so they run in native tests.
#include <stdint.h>

#include <string>
#include <vector>

namespace seq {

constexpr uint8_t kModCtrl = 0x01;
constexpr uint8_t kModAlt = 0x04;  // Option
constexpr uint8_t kModGui = 0x08;  // left Cmd
constexpr uint8_t kKeyT = 0x17;
// Global hotkey served by mac-helper/ (Ctrl+Option+Cmd+T) that opens a fresh Terminal window.
constexpr uint8_t kTerminalHotkeyMods = kModCtrl | kModAlt | kModGui;

enum class Kind { TapShift, Delay, Type, Enter, Chord };

struct Step {
  Kind kind;
  uint32_t ms;        // Delay
  std::string text;   // Type
  uint8_t mods;       // Chord
  uint8_t key;        // Chord
};

struct Delays {
  uint32_t afterWakeMs = 1500;      // Shift tap -> password
  uint32_t afterPasswordMs = 4000;  // Enter -> desktop usable
  uint32_t terminalOpenMs = 1500;   // hotkey -> Terminal ready for typing
  uint32_t afterCommandMs = 500;    // command Enter -> done
};

struct Caffeinate {
  bool enabled = false;
  uint32_t seconds = 0;  // 0 = until stopped
};

using Steps = std::vector<Step>;

Steps buildWake(const std::string &password, const Caffeinate &caff, const Delays &d);
Steps buildCaffeinate(const Caffeinate &caff, const Delays &d);
Steps buildStopCaffeinate(const Delays &d);
Steps buildSleep(const Delays &d);

std::string caffeinateCommand(const Caffeinate &caff);

}  // namespace seq
