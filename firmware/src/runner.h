#pragma once
#include <functional>

#include "sequences.h"

// Non-blocking executor: start() queues a sequence, tick() advances it from loop().
namespace runner {
using DoneFn = std::function<void(bool ok, const char *msg)>;

bool busy();
// waitForBleMs: how long to wait for the Mac link before the first key (0 = fail immediately).
bool start(seq::Steps steps, DoneFn onDone, uint32_t waitForBleMs = 0);
void tick();
}  // namespace runner
