#pragma once
#include <Arduino.h>

namespace ble_kb {
void begin(const char *name);
bool connected();
uint32_t dropCount();  // disconnects since boot
void tick();           // call from loop(): keeps the keyboard advertising
void tapShift();
void pressEnter();
void chord(uint8_t mods, uint8_t key);
void typeText(const char *text, uint16_t perKeyMs = 35);
}  // namespace ble_kb
