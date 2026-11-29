import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_TRUST_CONFIG,
  buildTrustGithubArgs,
  classifyPackageTrust,
  expectedPermissions,
  parseArgs,
  parseTrustListOutput,
  supportsNpmTrust,
} from "./setup-trusted-publishing.mjs";

test("parseArgs defaults to solid-native/solid-native, publish-packages.yml, environment npm, allow-publish", () => {
  const options = parseArgs([]);
  assert.equal(options.repository, DEFAULT_TRUST_CONFIG.repository);
  assert.equal(options.file, DEFAULT_TRUST_CONFIG.file);
  assert.equal(options.environment, DEFAULT_TRUST_CONFIG.environment);
  assert.equal(options.allowPublish, true);
  assert.equal(options.allowStagePublish, false);
  assert.equal(options.check, false);
  assert.equal(options.dryRun, false);
  assert.equal(options.replace, false);
  assert.equal(options.sleepMs, 2000);
  assert.deepEqual(options.packages, []);
});

test("parseArgs supports overrides and rejects invalid inputs", () => {
  const custom = parseArgs([
    "--check",
    "--repo",
    "solid-native/solid-native",
    "--file",
    "publish-packages.yml",
    "--no-env",
    "--allow-stage-publish",
    "--package",
    "@solidnative-dev/core",
    "--sleep-ms",
    "0",
  ]);
  assert.equal(custom.check, true);
  assert.equal(custom.environment, null);
  assert.deepEqual(expectedPermissions(custom), [
    "createPackage",
    "createStagedPackage",
  ]);
  assert.deepEqual(custom.packages, ["@solidnative-dev/core"]);
  assert.equal(custom.sleepMs, 0);

  assert.throws(
    () => parseArgs(["--file", ".github/workflows/publish-packages.yml"]),
    /workflow filename/u,
  );
  assert.throws(() => parseArgs(["--repo", "solid-native"]), /owner\/repo/u);
  assert.throws(
    () => parseArgs(["--no-allow-publish"]),
    /At least one permission/u,
  );
  assert.throws(() => parseArgs(["--sleep-ms", "-1"]), /non-negative integer/u);
});

test("supportsNpmTrust requires npm 11.15.0 or newer", () => {
  assert.equal(supportsNpmTrust("10.8.2"), false);
  assert.equal(supportsNpmTrust("11.14.9"), false);
  assert.equal(supportsNpmTrust("11.15.0"), true);
  assert.equal(supportsNpmTrust("11.21.3"), true);
  assert.equal(supportsNpmTrust("12.2.3"), true);
  assert.equal(supportsNpmTrust("not-a-version"), false);
});

test("buildTrustGithubArgs emits exact npm trust github flags", () => {
  const applyArgs = buildTrustGithubArgs(
    "@solidnative-dev/core",
    parseArgs([]),
  );
  assert.deepEqual(applyArgs, [
    "trust",
    "github",
    "@solidnative-dev/core",
    "--repository",
    "solid-native/solid-native",
    "--file",
    "publish-packages.yml",
    "--environment",
    "npm",
    "--allow-publish",
    "--yes",
  ]);

  const dryRunArgs = buildTrustGithubArgs(
    "@solidnative-dev/core",
    parseArgs(["--dry-run", "--no-env", "--allow-stage-publish"]),
  );
  assert.deepEqual(dryRunArgs, [
    "trust",
    "github",
    "@solidnative-dev/core",
    "--repository",
    "solid-native/solid-native",
    "--file",
    "publish-packages.yml",
    "--allow-publish",
    "--allow-stage-publish",
    "--dry-run",
  ]);
});

test("parseTrustListOutput handles empty, single-object, array, and concatenated JSON output", () => {
  assert.deepEqual(parseTrustListOutput(""), []);
  assert.deepEqual(parseTrustListOutput("   \n"), []);

  const single = parseTrustListOutput(
    JSON.stringify({
      id: "trust-1",
      type: "github",
      repository: "solid-native/solid-native",
      file: "publish-packages.yml",
      environment: "npm",
      permissions: ["createPackage"],
    }),
  );
  assert.equal(single.length, 1);
  assert.equal(single[0].id, "trust-1");

  const multi = parseTrustListOutput(
    `${JSON.stringify({ id: "a", type: "github" })}\n\n${JSON.stringify({ id: "b", type: "gitlab" })}\n`,
  );
  assert.deepEqual(
    multi.map((entry) => entry.id),
    ["a", "b"],
  );
});

test("classifyPackageTrust distinguishes missing, matched, and mismatched trust configs", () => {
  const options = parseArgs([]);

  assert.equal(classifyPackageTrust([], options).status, "missing");

  const matched = classifyPackageTrust(
    [
      {
        id: "trust-1",
        type: "github",
        repository: "solid-native/solid-native",
        file: "publish-packages.yml",
        environment: "npm",
        permissions: ["createPackage"],
      },
    ],
    options,
  );
  assert.equal(matched.status, "matched");

  const matchedWithImpliedStage = classifyPackageTrust(
    [
      {
        id: "trust-1",
        type: "github",
        repository: "solid-native/solid-native",
        file: "publish-packages.yml",
        environment: "npm",
        permissions: ["createPackage", "createStagedPackage"],
      },
    ],
    options,
  );
  assert.equal(matchedWithImpliedStage.status, "matched");

  const stageOnlyMismatch = classifyPackageTrust(
    [
      {
        id: "trust-1",
        type: "github",
        repository: "solid-native/solid-native",
        file: "publish-packages.yml",
        environment: "npm",
        permissions: ["createPackage", "createStagedPackage"],
      },
    ],
    parseArgs(["--no-allow-publish", "--allow-stage-publish"]),
  );
  assert.equal(stageOnlyMismatch.status, "mismatch");

  const wrongEnv = classifyPackageTrust(
    [
      {
        id: "trust-1",
        type: "github",
        repository: "solid-native/solid-native",
        file: "publish-packages.yml",
        permissions: ["createPackage"],
      },
    ],
    options,
  );
  assert.equal(wrongEnv.status, "mismatch");

  const wrongPerms = classifyPackageTrust(
    [
      {
        id: "trust-1",
        type: "github",
        repository: "solid-native/solid-native",
        file: "publish-packages.yml",
        environment: "npm",
        permissions: ["createStagedPackage"],
      },
    ],
    options,
  );
  assert.equal(wrongPerms.status, "mismatch");
});
