#include "../../native/fabric/SolidNativeStagedNodeMap.h"
#include "../../native/fabric/SolidNativeDirtyNodes.h"

#include <cassert>
#include <cstdlib>
#include <iostream>
#include <new>
#include <optional>
#include <random>
#include <stdexcept>
#include <string>

using solid_native::fabric::react_native::StagedNodeMap;
using solid_native::fabric::react_native::invalidateNodeAncestors;

static bool failAllocations = false;

void *operator new(std::size_t size) {
  if (failAllocations) throw std::bad_alloc();
  if (auto *memory = std::malloc(size == 0 ? 1 : size)) return memory;
  throw std::bad_alloc();
}
void operator delete(void *memory) noexcept { std::free(memory); }
void operator delete(void *memory, std::size_t) noexcept { std::free(memory); }

struct Record {
  static inline int copies = 0;
  static inline bool failCopy = false;
  int value;
  std::string payload;
  std::optional<int64_t> parent;
  bool dirty{false};

  explicit Record(int value) : value(value), payload(128, 'x') {}
  Record(const Record &other)
      : value(other.value), payload(other.payload), parent(other.parent), dirty(other.dirty) {
    if (failCopy) throw std::runtime_error("injected record copy failure");
    ++copies;
  }
  Record(Record &&) noexcept = default;
  Record &operator=(Record &&) noexcept = default;
};

int main() {
  using Stage = StagedNodeMap<Record>;
  Stage::Map committed;
  for (int index = 1; index <= 10000; ++index) {
    committed.emplace(index, Record(index));
  }
  const auto *untouched = &committed.at(9000);
  const auto buckets = committed.bucket_count();
  Record::copies = 0;
  {
    Stage stage(committed);
    for (int index = 1; index <= 10000; ++index) {
      assert(stage.get(index)->value == index);
    }
    assert(Record::copies == 0);
    stage.edit(1)->value = 42;
    stage.edit(1)->value = 43;
    assert(Record::copies == 1);
    assert(committed.at(1).value == 1);
    assert(stage.get(1)->value == 43);
    assert(stage.get(9000) == untouched);
    stage.preparePublish();
    assert(committed.bucket_count() == buckets);
    Record::failCopy = true; // Publication must not copy any Record.
    failAllocations = true;
    stage.publish();
    failAllocations = false;
    Record::failCopy = false;
  }
  assert(committed.at(1).value == 43);
  assert(&committed.at(9000) == untouched);

  {
    Stage rollback(committed);
    rollback.edit(1)->value = 99;
    assert(rollback.erase(2));
    assert(rollback.insert(10001, Record(10001)));
    assert(!rollback.contains(2));
    assert(rollback.get(10001)->value == 10001);
    rollback.preparePublish();
    // Simulate a failed Fabric commit: drop the prepared stage.
  }
  assert(committed.at(1).value == 43);
  assert(committed.at(2).value == 2);
  assert(!committed.contains(10001));
  assert(committed.size() == 10000);

  {
    Stage stage(committed);
    Record::failCopy = true;
    bool rejected = false;
    try {
      stage.edit(2);
    } catch (const std::runtime_error &) {
      rejected = true;
    }
    Record::failCopy = false;
    assert(rejected);
    assert(stage.get(2) == &committed.at(2));
    assert(stage.erase(1));
    assert(!stage.erase(1));
    assert(stage.edit(1) == nullptr);
    assert(stage.insert(1, Record(111)));
    assert(!stage.insert(1, Record(222)));
    assert(stage.get(1)->value == 111);
    assert(stage.insert(10001, Record(10001)));
    assert(stage.erase(10001));
    assert(stage.get(10001) == nullptr);
    stage.edit(2)->value = 222;
    assert(stage.erase(2));
    stage.preparePublish();
    stage.publish();
  }
  assert(committed.at(1).value == 111);
  assert(!committed.contains(2));
  assert(!committed.contains(10001));
  assert(committed.size() == 9999);

  {
    Stage stage(committed);
    for (int index = 10001; index <= 30000; ++index) {
      assert(stage.insert(index, Record(index)));
    }
    stage.preparePublish();
    const auto preparedBuckets = committed.bucket_count();
    const auto copies = Record::copies;
    failAllocations = true;
    stage.publish();
    failAllocations = false;
    assert(committed.bucket_count() == preparedBuckets);
    assert(Record::copies == copies);
    assert(committed.size() == 29999);
    assert(committed.at(30000).value == 30000);
  }

  {
    Stage::Map empty;
    Stage stage(empty);
    // libstdc++ starts an empty unordered_map with a 1-bucket inline array,
    // whereas libc++ starts with 0 buckets. Exceed the initial capacity so
    // preparePublish() always allocates across standard libraries.
    const int requiredGrowth = static_cast<int>(empty.bucket_count()) + 16;
    for (int index = 1; index <= requiredGrowth; ++index) {
      assert(stage.insert(index, Record(index)));
    }
    bool rejected = false;
    failAllocations = true;
    try {
      stage.preparePublish();
    } catch (const std::bad_alloc &) {
      rejected = true;
    }
    failAllocations = false;
    assert(rejected && empty.empty());
    assert(stage.get(1)->value == 1);
    assert(stage.get(requiredGrowth)->value == requiredGrowth);
    stage.preparePublish();
    stage.publish();
    assert(empty.size() == static_cast<std::size_t>(requiredGrowth));
  }

  // Exercise the production invalidation helper with a wide tree: only the
  // changed leaf and its ancestors may be copied; dirty paths share ancestors.
  committed.at(3).parent = 1;
  committed.at(4).parent = 3;
  committed.at(5).parent = 3;
  {
    Stage stage(committed);
    Record::copies = 0;
    invalidateNodeAncestors(stage, 4);
    assert(Record::copies == 3);
    assert(stage.get(4)->dirty && stage.get(3)->dirty && stage.get(1)->dirty);
    assert(!stage.get(5)->dirty && !stage.get(9000)->dirty);
    invalidateNodeAncestors(stage, 5);
    assert(Record::copies == 4);
    invalidateNodeAncestors(stage, 4);
    assert(Record::copies == 4);
    assert(!committed.at(1).dirty);
    // Discarding an invalidation must not poison a future transaction.
  }
  assert(!committed.at(1).dirty && !committed.at(4).dirty);

  // Inserting a detached already-dirty subtree into a clean mounted parent
  // must dirty the mounted parent path while leaving unrelated branches clean.
  committed.at(6).parent = 1;
  committed.at(7).parent = 6;
  {
    Stage stage(committed);
    Record detached(500);
    detached.dirty = true;
    assert(stage.insert(50001, std::move(detached)));
    Record detachedChild(501);
    detachedChild.parent = 50001;
    detachedChild.dirty = true;
    assert(stage.insert(50002, std::move(detachedChild)));
    Record::copies = 0;
    invalidateNodeAncestors(stage, 7);
    stage.edit(50001)->parent = 7;
    // Only the mounted target parent path (7 -> 6 -> 1) is copied from committed.
    assert(Record::copies == 3);
    assert(stage.get(1)->dirty && stage.get(6)->dirty && stage.get(7)->dirty);
    assert(stage.get(50001)->dirty && stage.get(50002)->dirty);
    assert(!stage.get(3)->dirty && !stage.get(4)->dirty && !stage.get(9000)->dirty);
    stage.preparePublish();
    stage.publish();
  }
  assert(committed.at(1).dirty && committed.at(6).dirty && committed.at(7).dirty);
  assert(committed.at(50001).parent == 7 && committed.at(50002).parent == 50001);
  assert(!committed.at(3).dirty && !committed.at(9000).dirty);
  // Reset dirty flags after simulated materialization so later checks start clean.
  committed.at(1).dirty = false;
  committed.at(6).dirty = false;
  committed.at(7).dirty = false;
  committed.at(50001).dirty = false;
  committed.at(50002).dirty = false;

  // Deterministic differential testing against the old full-copy semantics.
  std::minstd_rand random(613);
  std::unordered_map<int64_t, int> oracle;
  Stage::Map small;
  for (int transaction = 0; transaction < 200; ++transaction) {
    auto expected = oracle;
    Stage stage(small);
    for (int operation = 0; operation < 50; ++operation) {
      const int64_t key = random() % 100;
      switch (random() % 3) {
        case 0: {
          const int value = random() % 10000;
          assert(stage.insert(key, Record(value)) == expected.emplace(key, value).second);
          break;
        }
        case 1:
          assert(stage.erase(key) == (expected.erase(key) != 0));
          break;
        default:
          if (auto *record = stage.edit(key)) {
            record->value += 1;
            expected.at(key) += 1;
          } else {
            assert(!expected.contains(key));
          }
      }
      for (int64_t observed = 0; observed < 100; ++observed) {
        assert(stage.contains(observed) == expected.contains(observed));
        if (stage.contains(observed)) {
          assert(stage.get(observed)->value == expected.at(observed));
        }
      }
    }
    stage.preparePublish();
    if (transaction % 3 != 0) {
      failAllocations = true;
      stage.publish();
      failAllocations = false;
      oracle = std::move(expected);
    }
    assert(small.size() == oracle.size());
    for (const auto &[key, value] : oracle) assert(small.at(key).value == value);
  }
  std::cout << "staged-node-map: reads, sparse edits, rollback, failed copy, "
               "delete/recreate, and allocation-free publication passed\n";
}
