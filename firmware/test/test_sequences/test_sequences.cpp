#include <unity.h>

#include "hid_keymap.h"
#include "sequences.h"

using namespace seq;

void setUp() {}
void tearDown() {}

static int count(const Steps &s, Kind k) {
  int n = 0;
  for (const Step &x : s) n += x.kind == k;
  return n;
}
static bool hasType(const Steps &s, const std::string &text) {
  for (const Step &x : s)
    if (x.kind == Kind::Type && x.text == text) return true;
  return false;
}

void test_wake_without_caffeinate_types_password_only() {
  Steps s = buildWake("p@ss w0rd", Caffeinate{}, Delays{});
  TEST_ASSERT_EQUAL(Kind::TapShift, s[0].kind);
  TEST_ASSERT_EQUAL(Kind::Delay, s[1].kind);
  TEST_ASSERT_EQUAL_UINT32(1500, s[1].ms);
  TEST_ASSERT_EQUAL(Kind::Type, s[2].kind);
  TEST_ASSERT_EQUAL_STRING("p@ss w0rd", s[2].text.c_str());
  TEST_ASSERT_EQUAL(Kind::Enter, s[3].kind);
  TEST_ASSERT_EQUAL(0, count(s, Kind::Chord));
}

void test_wake_with_caffeinate_opens_terminal_by_hotkey_and_runs_command() {
  Steps s = buildWake("pw", Caffeinate{true, 3600}, Delays{});
  TEST_ASSERT_EQUAL(1, count(s, Kind::Chord));
  TEST_ASSERT_EQUAL_UINT8(0x0D, s[5].mods);  // Ctrl+Option+Cmd, right after the post-password delay
  TEST_ASSERT_EQUAL_UINT8(0x17, s[5].key);   // T
  TEST_ASSERT_FALSE(hasType(s, "Terminal"));  // no Spotlight typing any more
  TEST_ASSERT_TRUE(hasType(s, "caffeinate -dimsu -t 3600 </dev/null >/dev/null 2>&1 & disown; exit"));
}

void test_caffeinate_until_stopped_has_no_timeout() {
  std::string c = caffeinateCommand(Caffeinate{true, 0});
  TEST_ASSERT_EQUAL_STRING("caffeinate -dimsu </dev/null >/dev/null 2>&1 & disown; exit", c.c_str());
}

void test_standalone_caffeinate_has_no_password() {
  Steps s = buildCaffeinate(Caffeinate{true, 60}, Delays{});
  TEST_ASSERT_EQUAL(0, count(s, Kind::TapShift));
  TEST_ASSERT_EQUAL(1, count(s, Kind::Chord));
}

void test_stop_caffeinate_kills_it() {
  Steps s = buildStopCaffeinate(Delays{});
  TEST_ASSERT_TRUE(hasType(s, "killall caffeinate; exit"));
}

void test_sleep_stops_caffeinate_then_sleeps() {
  Steps s = buildSleep(Delays{});
  TEST_ASSERT_TRUE(hasType(s, "killall caffeinate 2>/dev/null; (sleep 1; pmset sleepnow) & disown; exit"));
}

void test_custom_delays_are_used() {
  Delays d;
  d.afterWakeMs = 2222;
  Steps s = buildWake("x", Caffeinate{}, d);
  TEST_ASSERT_EQUAL_UINT32(2222, s[1].ms);
}

void test_keymap_us_layout() {
  HidKey k;
  TEST_ASSERT_TRUE(asciiToHid('a', k));
  TEST_ASSERT_EQUAL_UINT8(0x04, k.code);
  TEST_ASSERT_FALSE(k.shift);
  TEST_ASSERT_TRUE(asciiToHid('A', k));
  TEST_ASSERT_TRUE(k.shift);
  TEST_ASSERT_TRUE(asciiToHid('@', k));
  TEST_ASSERT_EQUAL_UINT8(0x1F, k.code);  // shift+2
  TEST_ASSERT_TRUE(k.shift);
  TEST_ASSERT_TRUE(asciiToHid('0', k));
  TEST_ASSERT_EQUAL_UINT8(0x27, k.code);
  TEST_ASSERT_TRUE(asciiToHid(')', k));
  TEST_ASSERT_EQUAL_UINT8(0x27, k.code);
  TEST_ASSERT_TRUE(k.shift);
  TEST_ASSERT_TRUE(asciiToHid('&', k));
  TEST_ASSERT_EQUAL_UINT8(0x24, k.code);  // shift+7
  TEST_ASSERT_FALSE(asciiToHid('\x01', k));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_wake_without_caffeinate_types_password_only);
  RUN_TEST(test_wake_with_caffeinate_opens_terminal_by_hotkey_and_runs_command);
  RUN_TEST(test_caffeinate_until_stopped_has_no_timeout);
  RUN_TEST(test_standalone_caffeinate_has_no_password);
  RUN_TEST(test_stop_caffeinate_kills_it);
  RUN_TEST(test_sleep_stops_caffeinate_then_sleeps);
  RUN_TEST(test_custom_delays_are_used);
  RUN_TEST(test_keymap_us_layout);
  return UNITY_END();
}
