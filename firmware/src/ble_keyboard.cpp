#include "ble_keyboard.h"

#include <NimBLEDevice.h>
#include <NimBLEHIDDevice.h>

#include "hid_keymap.h"

namespace ble_kb {
namespace {
constexpr uint8_t kReportId = 1;
constexpr uint8_t kModShift = 0x02;
constexpr uint8_t kKeyEnter = 0x28;
constexpr uint8_t kKeyLeftShift = 0xE1;

const uint8_t kReportMap[] = {
    0x05, 0x01, 0x09, 0x06, 0xA1, 0x01, 0x85, kReportId,
    0x05, 0x07, 0x19, 0xE0, 0x29, 0xE7, 0x15, 0x00, 0x25, 0x01,
    0x75, 0x01, 0x95, 0x08, 0x81, 0x02,        // modifiers
    0x95, 0x01, 0x75, 0x08, 0x81, 0x01,        // reserved
    0x95, 0x06, 0x75, 0x08, 0x15, 0x00, 0x25, 0x65,
    0x05, 0x07, 0x19, 0x00, 0x29, 0x65, 0x81, 0x00,  // 6 keys
    0xC0};

NimBLEServer *server = nullptr;
NimBLECharacteristic *input = nullptr;
volatile bool isConnected = false;
volatile uint32_t drops = 0;
uint32_t lastAdvCheck = 0;

class Callbacks : public NimBLEServerCallbacks {
  void onConnect(NimBLEServer *, NimBLEConnInfo &info) override {
    isConnected = true;
    Serial.printf("[ble] connected %s\n", info.getAddress().toString().c_str());
    // 15-30 ms interval, no latency, 4 s supervision timeout: responsive, and tolerant of Wi-Fi
    // using the shared radio for a few events.
    server->updateConnParams(info.getConnHandle(), 12, 24, 0, 400);
  }
  void onDisconnect(NimBLEServer *, NimBLEConnInfo &, int reason) override {
    isConnected = false;
    drops = drops + 1;
    Serial.printf("[ble] disconnected reason=%d (drop #%u), advertising again\n", reason, (unsigned)drops);
    NimBLEDevice::startAdvertising();
  }
  void onAuthenticationComplete(NimBLEConnInfo &info) override {
    Serial.printf("[ble] auth %s\n", info.isEncrypted() ? "encrypted/bonded" : "FAILED");
  }
} callbacks;

void sendReport(uint8_t mods, uint8_t key) {
  if (!isConnected || !input) return;
  uint8_t report[8] = {mods, 0, key, 0, 0, 0, 0, 0};
  input->setValue(report, sizeof(report));
  // notify() fails when the stack is out of buffers (Wi-Fi shares the radio); a lost report is a lost
  // keystroke, so retry briefly instead of dropping it.
  for (int attempt = 0; attempt < 20 && isConnected; attempt++) {
    if (input->notify()) return;
    delay(10);
  }
  Serial.println("[ble] report dropped after retries");
}

void tap(uint8_t mods, uint8_t key, uint16_t holdMs) {
  sendReport(mods, key);
  delay(holdMs);
  sendReport(0, 0);
  delay(holdMs);
}
}  // namespace

void begin(const char *name) {
  NimBLEDevice::init(name);
  NimBLEDevice::setSecurityAuth(true, false, true);  // bonding, no MITM, secure connections
  NimBLEDevice::setSecurityIOCap(BLE_HS_IO_NO_INPUT_OUTPUT);
  server = NimBLEDevice::createServer();
  server->setCallbacks(&callbacks);

  NimBLEHIDDevice hid(server);
  input = hid.getInputReport(kReportId);
  hid.setManufacturer("esp32-wake-pc");
  hid.setHidInfo(0x00, 0x01);
  hid.setReportMap(const_cast<uint8_t *>(kReportMap), sizeof(kReportMap));
  hid.startServices();

  NimBLEAdvertising *adv = NimBLEDevice::getAdvertising();
  adv->setAppearance(0x03C1);  // keyboard
  adv->setMinInterval(32);     // 20 ms: lets the Mac find us quickly after sleep or a drop
  adv->setMaxInterval(48);     // 30 ms
  adv->addServiceUUID(hid.getHidService()->getUUID());
  adv->setName(name);  // NimBLE 2.x does not advertise the name by default; macOS hides unnamed devices
  adv->start();
  Serial.printf("[ble] advertising as '%s'\n", name);
}

bool connected() { return isConnected; }
uint32_t dropCount() { return drops; }

void tick() {
  if (isConnected || millis() - lastAdvCheck < 2000) return;
  lastAdvCheck = millis();
  NimBLEAdvertising *adv = NimBLEDevice::getAdvertising();
  if (!adv->isAdvertising()) {
    Serial.println("[ble] watchdog: not advertising while disconnected, restarting");
    adv->start();
  }
}

void tapShift() { tap(0, kKeyLeftShift, 40); }
void pressEnter() { tap(0, kKeyEnter, 30); }
void chord(uint8_t mods, uint8_t key) { tap(mods, key, 40); }

void typeText(const char *text, uint16_t perKeyMs) {
  for (const char *p = text; *p; p++) {
    HidKey k;
    if (!asciiToHid(*p, k)) continue;
    tap(k.shift ? kModShift : 0, k.code, perKeyMs);
  }
}
}  // namespace ble_kb
