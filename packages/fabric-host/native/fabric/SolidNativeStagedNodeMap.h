#pragma once

#include <cassert>
#include <cstdint>
#include <limits>
#include <stdexcept>
#include <unordered_map>
#include <unordered_set>
#include <utility>

namespace solid_native::fabric::react_native {

// A transaction-local overlay. Reads never copy records, edits copy each
// existing record at most once, and destruction without publish discards all
// edits. The owner must hold its graph mutex for the overlay's entire lifetime.
template <typename Record>
class StagedNodeMap final {
 public:
  using Handle = int64_t;
  using Map = std::unordered_map<Handle, Record>;

  explicit StagedNodeMap(Map &committed) : committed_(committed) {}
  StagedNodeMap(const StagedNodeMap &) = delete;
  StagedNodeMap &operator=(const StagedNodeMap &) = delete;

  const Record *get(Handle handle) const {
    const auto changed = changes_.find(handle);
    if (changed != changes_.end()) return &changed->second;
    if (removed_.contains(handle)) return nullptr;
    const auto existing = committed_.find(handle);
    return existing == committed_.end() ? nullptr : &existing->second;
  }

  bool contains(Handle handle) const { return get(handle) != nullptr; }

  Record *edit(Handle handle) {
    prepared_ = false;
    const auto changed = changes_.find(handle);
    if (changed != changes_.end()) return &changed->second;
    const auto *existing = get(handle);
    if (existing == nullptr) return nullptr;
    return &changes_.emplace(handle, *existing).first->second;
  }

  bool insert(Handle handle, Record record) {
    prepared_ = false;
    if (contains(handle)) return false;
    changes_.emplace(handle, std::move(record));
    removed_.erase(handle);
    return true;
  }

  bool erase(Handle handle) {
    prepared_ = false;
    if (!contains(handle)) return false;
    // Allocate the tombstone before discarding a staged edit, so allocation
    // failure cannot expose the old committed value within this overlay.
    if (committed_.contains(handle)) removed_.insert(handle);
    changes_.erase(handle);
    return true;
  }

  // Reserve before crossing the native commit boundary. With integer keys,
  // the default nonthrowing hash/equality and equal standard allocators, the
  // subsequent node-handle transfers need no allocation or Record copies.
  // Only growth can rehash the committed map; prop updates never do.
  void preparePublish() {
    size_t additions = 0;
    for (const auto &[handle, record] : changes_) {
      if (!committed_.contains(handle)) ++additions;
    }
    if (additions > committed_.max_size() - committed_.size()) {
      throw std::length_error("The native node map is too large.");
    }
    const auto required = committed_.size() + additions;
    if (additions != 0 &&
        static_cast<double>(required) >
            static_cast<double>(committed_.bucket_count()) *
                committed_.max_load_factor()) {
      committed_.reserve(required);
    }
    prepared_ = true;
  }

  void publish() noexcept {
    assert(prepared_);
    for (const auto handle : removed_) committed_.erase(handle);
    while (!changes_.empty()) {
      auto node = changes_.extract(changes_.begin());
      committed_.erase(node.key());
      committed_.insert(std::move(node));
    }
    removed_.clear();
    prepared_ = false;
  }

 private:
  Map &committed_;
  Map changes_;
  std::unordered_set<Handle> removed_;
  bool prepared_{false};
};

} // namespace solid_native::fabric::react_native
