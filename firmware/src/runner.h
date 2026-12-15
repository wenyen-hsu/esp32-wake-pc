#pragma once
#include <functional>

#include "sequences.h"

// Non-blocking executor: start() queues a sequence, tick() advances it from loop().
namespace runner {
using DoneFn = std::function<void(bool ok, const char *msg)>;

bool busy();
bool start(seq::Steps steps, DoneFn onDone);
void tick();
}  // namespace runner
