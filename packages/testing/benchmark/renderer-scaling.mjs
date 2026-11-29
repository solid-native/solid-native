import assert from "node:assert/strict";
import os from "node:os";
import { performance } from "node:perf_hooks";

import { CORE_COMPONENT_DESCRIPTORS, View } from "@solidnative-dev/core";
import {
  For,
  createComponent,
  createSignal,
  mount,
} from "@solidnative-dev/renderer";
import { onCleanup } from "solid-js";

import { InMemoryHost } from "../dist/index.js";

function readPositiveInteger(name, fallback) {
  const source = process.env[name];
  if (source === undefined) return fallback;
  const value = Number(source);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive integer.`);
  }
  return value;
}

function quantile(sorted, probability) {
  if (sorted.length === 0) throw new Error("Cannot summarize zero samples.");
  const position = (sorted.length - 1) * probability;
  const lowerIndex = Math.floor(position);
  const upperIndex = Math.ceil(position);
  const lower = sorted[lowerIndex];
  const upper = sorted[upperIndex];
  if (lower === undefined || upper === undefined) {
    throw new Error("The benchmark sample set is incomplete.");
  }
  return lower + (upper - lower) * (position - lowerIndex);
}

function round(value, places = 3) {
  const scale = 10 ** places;
  return Math.round(value * scale) / scale;
}

function summarize(durations) {
  const sorted = durations.toSorted((left, right) => left - right);
  const median = quantile(sorted, 0.5);
  const p95 = quantile(sorted, 0.95);
  return {
    sampleCount: sorted.length,
    minimumMilliseconds: round(sorted[0]),
    medianMilliseconds: round(median),
    p95Milliseconds: round(p95),
    maximumMilliseconds: round(sorted.at(-1)),
  };
}

async function measureSparseShape({ width, depth, warmups, samples }) {
  const host = new InMemoryHost({ descriptors: CORE_COMPONENT_DESCRIPTORS });
  const leaves = [];
  const buildTree = (level) => {
    if (level === depth) {
      const [opacity, setOpacity] = createSignal(0);
      leaves.push({ opacity, setOpacity });
      return createComponent(View, {
        get style() {
          return { opacity: opacity() };
        },
      });
    }
    const items = Array.from({ length: width }, (_, index) => index);
    return createComponent(View, {
      get children() {
        return createComponent(For, {
          each: items,
          children: () => buildTree(level + 1),
        });
      },
    });
  };

  const app = mount(() => buildTree(0), host, {
    surface: { name: `sparse-${String(width)}x${String(depth)}` },
    autoCommit: false,
  });
  await app.root.flush();
  const initialSnapshot = host.getSurfaceSnapshot(app.root.surfaceId);
  const totalNodes = initialSnapshot.nodes.length;
  assert.equal(leaves.length, width ** depth);

  const cases = [];
  let generation = 0;
  for (const changedLeaves of [
    1,
    Math.min(10, leaves.length),
    Math.min(100, leaves.length),
  ]) {
    const runStep = async () => {
      generation++;
      for (let index = 0; index < changedLeaves; index++) {
        const leaf =
          leaves[Math.floor((index * leaves.length) / changedLeaves)];
        leaf.setOpacity(generation);
      }
      const commit = await app.root.flush();
      assert.ok(commit !== undefined);
    };

    for (let index = 0; index < warmups; index++) await runStep();

    const durations = [];
    const commitsBefore = host.commits.length;
    let mutations = 0;
    for (let index = 0; index < samples; index++) {
      const startedAt = performance.now();
      await runStep();
      durations.push(performance.now() - startedAt);
      const lastCommit = host.commits.at(-1);
      assert.ok(lastCommit !== undefined);
      assert.equal(lastCommit.mutations.length, changedLeaves);
      for (const mutation of lastCommit.mutations) {
        assert.equal(mutation.type, "update-props");
      }
      mutations += lastCommit.mutations.length;
    }
    assert.equal(host.commits.length - commitsBefore, samples);
    cases.push({
      width,
      depth,
      totalNodes,
      leaves: leaves.length,
      changedLeaves,
      mutationsPerCommit: mutations / samples,
      ...summarize(durations),
    });
  }

  await app.dispose();
  assert.equal(host.hasSurface(app.root.surfaceId), false);
  return cases;
}

async function measureKeyedReversals({ rowCount, warmups, samples }) {
  const host = new InMemoryHost({ descriptors: CORE_COMPONENT_DESCRIPTORS });
  let liveOwners = 0;
  const rows = Array.from({ length: rowCount }, (_, id) => ({ id }));
  const [order, setOrder] = createSignal(rows);
  const app = mount(
    () =>
      createComponent(View, {
        get children() {
          return createComponent(For, {
            get each() {
              return order();
            },
            children: (row) => {
              liveOwners++;
              onCleanup(() => {
                liveOwners--;
              });
              return createComponent(View, {
                testID: String(row.id),
              });
            },
          });
        },
      }),
    host,
    {
      surface: { name: `keyed-reverse-${String(rowCount)}` },
      autoCommit: false,
    },
  );
  await app.root.flush();
  assert.equal(liveOwners, rowCount);

  const forward = rows;
  const reversed = rows.toReversed();
  let flip = false;
  const runStep = async () => {
    flip = !flip;
    setOrder(flip ? reversed : forward);
    const commit = await app.root.flush();
    assert.ok(commit !== undefined);
  };

  for (let index = 0; index < warmups; index++) await runStep();

  const durations = [];
  let totalMutations = 0;
  for (let index = 0; index < samples; index++) {
    const startedAt = performance.now();
    await runStep();
    durations.push(performance.now() - startedAt);
    const lastCommit = host.commits.at(-1);
    assert.ok(lastCommit !== undefined);
    assert.equal(liveOwners, rowCount);
    for (const mutation of lastCommit.mutations) {
      assert.equal(mutation.type, "insert-child");
    }
    totalMutations += lastCommit.mutations.length;
  }

  await app.dispose();
  assert.equal(liveOwners, 0);
  assert.equal(host.hasSurface(app.root.surfaceId), false);
  return {
    rows: rowCount,
    mutationsPerCommit: round(totalMutations / samples, 2),
    ...summarize(durations),
  };
}

async function runMountDisposeStress(cycles) {
  const startedAt = performance.now();
  let liveOwners = 0;
  for (let cycle = 0; cycle < cycles; cycle++) {
    const host = new InMemoryHost({ descriptors: CORE_COMPONENT_DESCRIPTORS });
    const items = Array.from({ length: 20 }, (_, index) => index);
    const app = mount(
      () =>
        createComponent(View, {
          get children() {
            return createComponent(For, {
              each: items,
              children: (item) => {
                liveOwners++;
                onCleanup(() => {
                  liveOwners--;
                });
                return createComponent(View, {
                  testID: `stress-${String(cycle)}-${String(item)}`,
                });
              },
            });
          },
        }),
      host,
      { surface: { name: `stress-${String(cycle)}` }, autoCommit: false },
    );
    await app.root.flush();
    assert.equal(liveOwners, 20);
    await app.dispose();
    assert.equal(liveOwners, 0);
    assert.equal(host.hasSurface(app.root.surfaceId), false);
  }
  return {
    cycles,
    totalMilliseconds: round(performance.now() - startedAt),
  };
}

async function main() {
  const unknownArguments = process.argv
    .slice(2)
    .filter((value) => value !== "--json");
  if (unknownArguments.length > 0) {
    throw new Error(
      `Unknown benchmark arguments: ${unknownArguments.join(", ")}`,
    );
  }
  const jsonOnly = process.argv.includes("--json");
  const warmups = readPositiveInteger("SOLID_NATIVE_SCALING_BENCH_WARMUPS", 5);
  const samples = readPositiveInteger("SOLID_NATIVE_SCALING_BENCH_SAMPLES", 20);
  const stressCycles = readPositiveInteger(
    "SOLID_NATIVE_SCALING_BENCH_STRESS_CYCLES",
    100,
  );

  const sparseShapes = [
    { width: 10_000, depth: 1 },
    { width: 100, depth: 2 },
    { width: 10, depth: 4 },
    { width: 3, depth: 8 },
  ];
  const sparseResults = [];
  for (const shape of sparseShapes) {
    globalThis.gc?.();
    sparseResults.push(
      ...(await measureSparseShape({ ...shape, warmups, samples })),
    );
  }

  const reversalResults = [];
  for (const rowCount of [100, 1_000, 5_000]) {
    globalThis.gc?.();
    reversalResults.push(
      await measureKeyedReversals({
        rowCount,
        warmups: Math.min(warmups, 3),
        samples: Math.min(samples, 10),
      }),
    );
  }

  globalThis.gc?.();
  const stress = await runMountDisposeStress(stressCycles);

  const cpu = os.cpus()[0];
  const result = {
    schemaVersion: 0,
    benchmark: "renderer-scaling-and-sparse-updates",
    measuredAt: new Date().toISOString(),
    interpretation: "javascript-in-memory-diagnostic-only",
    environment: {
      node: process.version,
      platform: process.platform,
      architecture: process.arch,
      cpuModel: cpu?.model ?? "unknown",
      logicalCpuCount: os.cpus().length,
    },
    sparse: sparseResults,
    keyedReversals: reversalResults,
    mountDisposeStress: stress,
  };

  if (jsonOnly) {
    console.log(JSON.stringify(result));
    return;
  }
  console.log("Renderer sparse updates & keyed reversal scaling");
  for (const entry of sparseResults) {
    console.log(
      `  sparse ${String(entry.width)}^${String(entry.depth)} (${String(entry.totalNodes)} nodes, ${String(entry.changedLeaves)} changed): ` +
        `median ${entry.medianMilliseconds.toFixed(3)} ms, p95 ${entry.p95Milliseconds.toFixed(3)} ms, ${String(entry.mutationsPerCommit)} mutations`,
    );
  }
  for (const entry of reversalResults) {
    console.log(
      `  keyed reverse ${String(entry.rows)} rows: ` +
        `median ${entry.medianMilliseconds.toFixed(3)} ms, p95 ${entry.p95Milliseconds.toFixed(3)} ms, ${String(entry.mutationsPerCommit)} insert-child mutations`,
    );
  }
  console.log(
    `  mount/dispose stress: ${String(stress.cycles)} cycles in ${stress.totalMilliseconds.toFixed(3)} ms`,
  );
  console.log(
    "This excludes Hermes, JSI, Fabric, layout, platform mount, and frames.",
  );
  console.log(
    `SOLID_NATIVE_RENDERER_SCALING_BENCHMARK_RESULT ${JSON.stringify(result)}`,
  );
}

await main();
