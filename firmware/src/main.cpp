// Phase 0 spike: BLE keyboard driven from serial. Proves Bluetooth wakes a sleeping Mac.
#include <Arduino.h>

#include "ble_keyboard.h"
#include "secrets.h"

static unsigned long wakeAtMs = 0;  // 0 = no scheduled wake

static void help() {
  Serial.println("commands: status | shift | enter | type <text> | wake <delay_ms> | after <seconds> | help");
}

static void runWake(long waitMs) {
  Serial.printf("wake: shift, wait %ldms, password, enter (ble=%s)\n", waitMs,
                ble_kb::connected() ? "yes" : "no");
  ble_kb::tapShift();
  delay(waitMs);
  ble_kb::typeText(MAC_PASSWORD);
  ble_kb::pressEnter();
  Serial.println("wake: done");
}

void setup() {
  Serial.begin(115200);
  delay(1500);
  ble_kb::begin("WakeKey");
  help();
}

void loop() {
  if (wakeAtMs && (long)(millis() - wakeAtMs) >= 0) {
    wakeAtMs = 0;
    runWake(3000);
  }
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\n');
  line.trim();
  if (line == "status") {
    Serial.printf("ble connected: %s\n", ble_kb::connected() ? "yes" : "no");
  } else if (line == "shift") {
    ble_kb::tapShift();
  } else if (line == "enter") {
    ble_kb::pressEnter();
  } else if (line.startsWith("type ")) {
    ble_kb::typeText(line.substring(5).c_str());
  } else if (line.startsWith("wake")) {
    runWake(line.length() > 5 ? line.substring(5).toInt() : 1500);
  } else if (line.startsWith("after ")) {
    long sec = line.substring(6).toInt();
    wakeAtMs = millis() + sec * 1000UL;
    Serial.printf("scheduled wake in %lds\n", sec);
  } else {
    help();
  }
}
