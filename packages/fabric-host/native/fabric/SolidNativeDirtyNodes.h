#pragma once

#include <cstdint>
#include <stdexcept>

namespace solid_native::fabric::react_native {

// Mounted dirty nodes always have dirty ancestors. Structural mutations must
// invalidate both the old and new parent paths, including when a detached,
// already-dirty subtree is inserted into a previously clean tree.
template <typename Nodes>
void invalidateNodeAncestors(Nodes &nodes, int64_t handle) {
  for (;;) {
    const auto *node = nodes.get(handle);
    if (node == nullptr) {
      throw std::invalid_argument("Cannot invalidate a missing native node.");
    }
    if (node->dirty) return;
    const auto parent = node->parent;
    nodes.edit(handle)->dirty = true;
    if (!parent.has_value()) return;
    handle = *parent;
  }
}

} // namespace solid_native::fabric::react_native
