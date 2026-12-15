#pragma once
#include <stdint.h>

// US-layout ASCII -> HID usage. Returns false for unsupported characters.
struct HidKey {
  uint8_t code;
  bool shift;
};

inline bool asciiToHid(char c, HidKey &out) {
  if (c >= 'a' && c <= 'z') { out = {(uint8_t)(0x04 + (c - 'a')), false}; return true; }
  if (c >= 'A' && c <= 'Z') { out = {(uint8_t)(0x04 + (c - 'A')), true}; return true; }
  if (c >= '1' && c <= '9') { out = {(uint8_t)(0x1E + (c - '1')), false}; return true; }
  if (c == '0') { out = {0x27, false}; return true; }
  static const char shiftedDigits[] = ")!@#$%^&*(";
  for (int i = 0; i < 10; i++) {
    if (c == shiftedDigits[i]) { out = {(uint8_t)(i == 0 ? 0x27 : 0x1E + i - 1), true}; return true; }
  }
  struct Row { char plain, shifted; uint8_t code; };
  static const Row rows[] = {
    {'-', '_', 0x2D}, {'=', '+', 0x2E}, {'[', '{', 0x2F}, {']', '}', 0x30},
    {'\\', '|', 0x31}, {';', ':', 0x33}, {'\'', '"', 0x34}, {'`', '~', 0x35},
    {',', '<', 0x36}, {'.', '>', 0x37}, {'/', '?', 0x38},
  };
  for (const Row &r : rows) {
    if (c == r.plain) { out = {r.code, false}; return true; }
    if (c == r.shifted) { out = {r.code, true}; return true; }
  }
  if (c == ' ') { out = {0x2C, false}; return true; }
  if (c == '\n') { out = {0x28, false}; return true; }
  return false;
}
