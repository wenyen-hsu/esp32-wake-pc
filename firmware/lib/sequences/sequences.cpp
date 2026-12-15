#include "sequences.h"

namespace seq {
namespace {

Step delayStep(uint32_t ms) { return Step{Kind::Delay, ms, "", 0, 0}; }
Step typeStep(const std::string &text) { return Step{Kind::Type, 0, text, 0, 0}; }
Step enterStep() { return Step{Kind::Enter, 0, "", 0, 0}; }

// Spotlight -> Terminal, ready for a command.
Steps openTerminal(const Delays &d) {
  return {
      Step{Kind::Chord, 0, "", kModGui, kKeySpace},
      delayStep(d.spotlightMs),
      typeStep("Terminal"),
      enterStep(),
      delayStep(d.terminalOpenMs),
  };
}

Steps runInTerminal(const std::string &command, const Delays &d) {
  Steps steps = openTerminal(d);
  steps.push_back(typeStep(command));
  steps.push_back(enterStep());
  steps.push_back(delayStep(d.afterCommandMs));
  return steps;
}

Steps concat(Steps a, const Steps &b) {
  a.insert(a.end(), b.begin(), b.end());
  return a;
}

}  // namespace

std::string caffeinateCommand(const Caffeinate &caff) {
  std::string cmd = "caffeinate -dimsu";
  if (caff.seconds > 0) cmd += " -t " + std::to_string(caff.seconds);
  return cmd + " </dev/null >/dev/null 2>&1 & disown; exit";
}

Steps buildCaffeinate(const Caffeinate &caff, const Delays &d) {
  return runInTerminal(caffeinateCommand(caff), d);
}

Steps buildWake(const std::string &password, const Caffeinate &caff, const Delays &d) {
  Steps unlock = {
      Step{Kind::TapShift, 0, "", 0, 0},
      delayStep(d.afterWakeMs),
      typeStep(password),
      enterStep(),
  };
  if (!caff.enabled) return unlock;
  unlock.push_back(delayStep(d.afterPasswordMs));
  return concat(unlock, buildCaffeinate(caff, d));
}

Steps buildStopCaffeinate(const Delays &d) { return runInTerminal("killall caffeinate; exit", d); }

Steps buildSleep(const Delays &d) {
  return runInTerminal("killall caffeinate 2>/dev/null; (sleep 1; pmset sleepnow) & disown; exit", d);
}

}  // namespace seq
