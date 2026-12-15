#include "server_link.h"

#include <ArduinoJson.h>
#include <WebSocketsClient.h>
#include <WiFi.h>

#include "ble_keyboard.h"
#include "runner.h"
#include "secrets.h"
#include "sequences.h"

namespace server_link {
namespace {
constexpr uint32_t kStatusEveryMs = 5000;
constexpr uint32_t kMaxCaffeinateSecs = 24UL * 3600;
constexpr uint32_t kWakeBleWaitMs = 10000;  // the Mac may still be reconnecting when Wake is pressed

WebSocketsClient ws;
uint32_t lastStatusAt = 0;
bool lastBle = false;
bool lastBusy = false;
char authHeader[160];

void send(const JsonDocument &doc) {
  String out;
  serializeJson(doc, out);
  ws.sendTXT(out);
}

void sendStatus() {
  JsonDocument doc;
  doc["type"] = "status";
  doc["ble"] = ble_kb::connected();
  doc["busy"] = runner::busy();
  doc["bleDrops"] = ble_kb::dropCount();
  doc["rssi"] = WiFi.RSSI();
  doc["uptime"] = millis() / 1000;
  send(doc);
  lastStatusAt = millis();
  lastBle = ble_kb::connected();
  lastBusy = runner::busy();
}

void reply(const char *type, const char *id, const char *msg = nullptr) {
  JsonDocument doc;
  doc["type"] = type;
  doc["id"] = id;
  if (msg) doc["msg"] = msg;
  send(doc);
}

seq::Delays readDelays(JsonVariantConst v) {
  seq::Delays d;
  d.afterWakeMs = v["afterWakeMs"] | d.afterWakeMs;
  d.afterPasswordMs = v["afterPasswordMs"] | d.afterPasswordMs;
  d.terminalOpenMs = v["terminalOpenMs"] | d.terminalOpenMs;
  d.afterCommandMs = v["afterCommandMs"] | d.afterCommandMs;
  return d;
}

bool buildFor(const String &type, JsonVariantConst params, seq::Steps &out) {
  seq::Delays delays = readDelays(params["delays"]);
  seq::Caffeinate caff;
  caff.enabled = params["caffeinate"] | false;
  caff.seconds = min<uint32_t>(params["seconds"] | 0, kMaxCaffeinateSecs);
  if (type == "wake") out = seq::buildWake(MAC_PASSWORD, caff, delays);
  else if (type == "caffeinate") {
    caff.enabled = true;
    out = seq::buildCaffeinate(caff, delays);
  }
  else if (type == "stop_caffeinate") out = seq::buildStopCaffeinate(delays);
  else if (type == "sleep") out = seq::buildSleep(delays);
  else return false;
  return true;
}

void onCommand(const char *payload) {
  JsonDocument doc;
  if (deserializeJson(doc, payload)) return;
  String id = doc["id"] | "";
  String type = doc["type"] | "";
  if (id.isEmpty()) return;

  seq::Steps steps;
  if (!buildFor(type, doc["params"], steps)) return reply("error", id.c_str(), "unknown command");
  if (runner::busy()) return reply("error", id.c_str(), "busy");
  const bool isWake = type == "wake";
  if (!isWake && !ble_kb::connected()) return reply("error", id.c_str(), "ble not connected to the Mac");

  reply("ack", id.c_str());
  runner::start(
      std::move(steps),
      [id](bool ok, const char *msg) { reply(ok ? "done" : "error", id.c_str(), ok ? nullptr : msg); },
      isWake ? kWakeBleWaitMs : 0);
}

void onEvent(WStype_t type, uint8_t *payload, size_t) {
  switch (type) {
    case WStype_CONNECTED: {
      Serial.println("[ws] connected");
      JsonDocument doc;
      doc["type"] = "hello";
      doc["fw"] = "0.1.0";
      send(doc);
      sendStatus();
      break;
    }
    case WStype_DISCONNECTED: Serial.println("[ws] disconnected"); break;
    case WStype_TEXT: onCommand(reinterpret_cast<const char *>(payload)); break;
    default: break;
  }
}
}  // namespace

void begin() {
  snprintf(authHeader, sizeof(authHeader), "Authorization: Bearer %s", ESP_TOKEN);
  ws.setExtraHeaders(authHeader);
  ws.onEvent(onEvent);
  ws.setReconnectInterval(3000);
  ws.enableHeartbeat(15000, 8000, 2);
  ws.begin(SERVER_HOST, SERVER_PORT, "/esp");
}

bool connected() { return ws.isConnected(); }

void loop() {
  ws.loop();
  if (!ws.isConnected()) return;
  bool changed = lastBle != ble_kb::connected() || lastBusy != runner::busy();
  if (changed || millis() - lastStatusAt >= kStatusEveryMs) sendStatus();
}
}  // namespace server_link
