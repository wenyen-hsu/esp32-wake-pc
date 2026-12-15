#pragma once
#include <Arduino.h>

namespace ble_kb {
void begin(const char *name);
bool connected();
void tapShift();
void pressEnter();
void chord(uint8_t mods, uint8_t key);
void typeText(const char *text, uint16_t perKeyMs = 12);
}  // namespace ble_kb
