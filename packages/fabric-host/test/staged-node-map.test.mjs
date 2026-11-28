import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

test("native copy-on-write staging preserves rollback and touches only edited records", async (t) => {
  const compiler = process.env.CXX ?? "c++";
  const available = spawnSync(compiler, ["--version"], { encoding: "utf8" });
  if (available.error?.code === "ENOENT") {
    t.skip("A C++20 compiler is required for the native staging regression.");
    return;
  }
  assert.equal(available.status, 0, available.stderr);
  const directory = await mkdtemp(path.join(tmpdir(), "solid-native-staging-"));
  try {
    const executable = path.join(directory, "staged-node-map");
    const compiled = spawnSync(
      compiler,
      [
        "-std=c++20",
        "-Wall",
        "-Wextra",
        "-Werror",
        "-fsanitize=address,undefined",
        fileURLToPath(new URL("native/staged-node-map.cpp", import.meta.url)),
        "-o",
        executable,
      ],
      { encoding: "utf8", timeout: 60_000 },
    );
    assert.equal(compiled.status, 0, compiled.stderr);
    const result = spawnSync(executable, [], {
      encoding: "utf8",
      timeout: 30_000,
    });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.match(result.stdout, /allocation-free publication passed/u);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
