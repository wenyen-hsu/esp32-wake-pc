#include "runner.h"

#include <Arduino.h>

#include "ble_keyboard.h"

namespace runner {
namespace {
seq::Steps steps;
size_t index = 0;
bool running = false;
uint32_t resumeAt = 0;
uint32_t bleDeadline = 0;
bool started = false;
DoneFn onDone;

void finish(bool ok, const char *msg) {
  running = false;
  DoneFn cb = onDone;
  onDone = nullptr;
  if (cb) cb(ok, msg);
}

void execute(const seq::Step &s) {
  switch (s.kind) {
    case seq::Kind::TapShift: ble_kb::tapShift(); break;
    case seq::Kind::Delay: resumeAt = millis() + s.ms; break;
    case seq::Kind::Type: ble_kb::typeText(s.text.c_str()); break;
    case seq::Kind::Enter: ble_kb::pressEnter(); break;
    case seq::Kind::Chord: ble_kb::chord(s.mods, s.key); break;
  }
}
}  // namespace

bool busy() { return running; }

bool start(seq::Steps next, DoneFn done, uint32_t waitForBleMs) {
  if (running) return false;
  if (!ble_kb::connected() && waitForBleMs == 0) {
    if (done) done(false, "ble not connected to the Mac");
    return true;  // handled (failed fast)
  }
  steps = std::move(next);
  index = 0;
  resumeAt = 0;
  started = false;
  bleDeadline = millis() + waitForBleMs;
  onDone = std::move(done);
  running = true;
  return true;
}

void tick() {
  if (!running) return;
  if (!ble_kb::connected()) {
    if (started) return finish(false, "ble disconnected mid-sequence");
    if ((int32_t)(millis() - bleDeadline) >= 0) return finish(false, "ble not connected to the Mac");
    return;  // still waiting for the Mac to (re)connect
  }
  if ((int32_t)(millis() - resumeAt) < 0) return;
  started = true;
  if (index >= steps.size()) return finish(true, "ok");
  execute(steps[index++]);
}
}  // namespace runner
