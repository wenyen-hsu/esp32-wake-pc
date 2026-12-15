#include <Arduino.h>
#include <WiFi.h>

#include "ble_keyboard.h"
#include "runner.h"
#include "secrets.h"
#include "server_link.h"

namespace {
constexpr uint32_t kWifiRetryMs = 15000;
uint32_t lastWifiAttempt = 0;

void connectWifi() {
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  lastWifiAttempt = millis();
  Serial.printf("[wifi] connecting to %s\n", WIFI_SSID);
}
}  // namespace

void setup() {
  Serial.begin(115200);
  delay(1000);
  ble_kb::begin("WakeKey");
  connectWifi();
  server_link::begin();
}

void loop() {
  static bool wasUp = false;
  bool up = WiFi.status() == WL_CONNECTED;
  if (up && !wasUp) Serial.printf("[wifi] up %s\n", WiFi.localIP().toString().c_str());
  wasUp = up;
  if (!up && millis() - lastWifiAttempt > kWifiRetryMs) connectWifi();

  runner::tick();
  if (up) server_link::loop();

  if (Serial.available()) {
    String line = Serial.readStringUntil('\n');
    line.trim();
    if (line == "status") {
      Serial.printf("wifi=%d ble=%d busy=%d\n", up, ble_kb::connected(), runner::busy());
    }
  }
  delay(2);
}
