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
  WiFi.setTxPower(WIFI_POWER_8_5dBm);  // C3 SuperMini-style boards often fail to join at full power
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

  ble_kb::tick();
  runner::tick();
  if (up) server_link::loop();

  if (Serial.available()) {
    String line = Serial.readStringUntil('\n');
    line.trim();
    if (line == "wifi") {
      Serial.printf("ssid_len=%d pass_len=%d status=%d (0=idle 1=no_ssid 3=ok 4=connect_failed 6=wrong_pass/disconnected)\n",
                    (int)strlen(WIFI_SSID), (int)strlen(WIFI_PASSWORD), (int)WiFi.status());
      WiFi.disconnect();
      delay(300);
      int n = WiFi.scanNetworks(false, true, false, 500);
      for (int i = 0; i < n && i < 12; i++) Serial.printf("  seen: [%s] rssi=%d ch=%d bssid=%s\n", WiFi.SSID(i).c_str(), WiFi.RSSI(i), WiFi.channel(i), WiFi.BSSIDstr(i).c_str());
      bool found = false;
      for (int i = 0; i < n; i++) {
        if (WiFi.SSID(i) == WIFI_SSID) {
          found = true;
          Serial.printf("ssid visible: rssi=%d channel=%d auth=%d\n", WiFi.RSSI(i), WiFi.channel(i), (int)WiFi.encryptionType(i));
        }
      }
      Serial.printf("scan: %d networks, configured ssid %s\n", n, found ? "FOUND" : "NOT FOUND (5GHz-only or wrong name?)");
    } else if (line == "status") {
      Serial.printf("wifi=%d ip=%s gw=%s rssi=%d ws=%d ble=%d drops=%u busy=%d server=%s:%d\n", up, WiFi.localIP().toString().c_str(),
                    WiFi.gatewayIP().toString().c_str(), WiFi.RSSI(), server_link::connected(), ble_kb::connected(),
                    (unsigned)ble_kb::dropCount(),
                    runner::busy(), SERVER_HOST, (int)SERVER_PORT);
    }
  }
  delay(2);
}
