import { spawnSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { readPackageReleasePlan } from "./package-release-plan.mjs";

const workspaceRoot = dirname(dirname(fileURLToPath(import.meta.url)));

function parseArgs(argv) {
  let dryRun = false;
  let stage = false;
  let tag = "alpha";
  let provenance = false;
  let npmBin = "npm";
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--stage") {
      stage = true;
    } else if (arg === "--provenance") {
      provenance = true;
    } else if (arg === "--tag") {
      const value = argv[i + 1];
      if (!value || value.startsWith("-")) {
        throw new Error("--tag requires a dist-tag value.");
      }
      tag = value;
      i += 1;
    } else if (arg === "--npm-bin") {
      const value = argv[i + 1];
      if (!value || value.startsWith("-")) {
        throw new Error("--npm-bin requires an executable path.");
      }
      npmBin = value;
      i += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return { dryRun, stage, tag, provenance, npmBin };
}

async function mapPackageDirectories() {
  const packagesRoot = join(workspaceRoot, "packages");
  const entries = await readdir(packagesRoot, { withFileTypes: true });
  const directories = new Map();
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const directory = join(packagesRoot, entry.name);
    let manifest;
    try {
      manifest = JSON.parse(
        await readFile(join(directory, "package.json"), "utf8"),
      );
    } catch (error) {
      if (error?.code === "ENOENT") continue;
      throw error;
    }
    if (typeof manifest.name === "string" && manifest.name.length > 0) {
      directories.set(manifest.name, { directory, manifest });
    }
  }
  return directories;
}

async function isAlreadyPublished(name, version) {
  const encoded = encodeURIComponent(name);
  const response = await fetch(
    `https://registry.npmjs.org/${encoded}/${encodeURIComponent(version)}`,
  );
  return response.ok;
}

async function main() {
  const { dryRun, stage, tag, provenance, npmBin } = parseArgs(
    process.argv.slice(2),
  );
  const plan = await readPackageReleasePlan(workspaceRoot);
  if (!plan.ready) {
    throw new Error(
      `Release plan is blocked:\n${JSON.stringify(
        {
          decisionBlockers: plan.decisionBlockers,
          structuralBlockers: plan.structuralBlockers,
        },
        null,
        2,
      )}`,
    );
  }

  const byName = await mapPackageDirectories();
  const packDir = await mkdtemp(join(tmpdir(), "solidnative-publish-"));

  try {
    for (const [waveIndex, wave] of plan.releaseWaves.entries()) {
      process.stdout.write(
        `\n=== Wave ${waveIndex + 1}/${plan.releaseWaves.length} (${wave.length} packages) ===\n`,
      );
      for (const packageName of wave) {
        const entry = byName.get(packageName);
        if (!entry) {
          throw new Error(`Missing package directory for ${packageName}.`);
        }
        const { directory, manifest } = entry;
        const version = manifest.version;
        if (!dryRun && (await isAlreadyPublished(packageName, version))) {
          process.stdout.write(
            `SKIP ${packageName}@${version} (already on npm)\n`,
          );
          continue;
        }

        const packResult = spawnSync(
          "pnpm",
          ["pack", "--pack-destination", packDir],
          { cwd: directory, encoding: "utf8" },
        );
        if (packResult.status !== 0) {
          process.stderr.write(`${packResult.stdout}${packResult.stderr}`);
          throw new Error(
            `Failed to pack ${packageName}@${version} (exit ${String(packResult.status)}).`,
          );
        }
        const tarball = packResult.stdout.trim().split("\n").pop()?.trim();
        if (!tarball) {
          throw new Error(
            `pnpm pack did not emit a tarball path for ${packageName}.`,
          );
        }

        const args = stage
          ? ["stage", "publish", tarball, "--access", "public", "--tag", tag]
          : ["publish", tarball, "--access", "public", "--tag", tag];
        if (dryRun) args.push("--dry-run");
        if (provenance && !stage) args.push("--provenance");

        const label = dryRun ? "DRY-RUN" : stage ? "STAGE" : "PUBLISH";
        process.stdout.write(`${label} ${packageName}@${version} (${tag})\n`);
        const result = spawnSync(npmBin, args, {
          cwd: workspaceRoot,
          stdio: "inherit",
        });
        if (result.status !== 0) {
          throw new Error(
            `Failed to ${stage ? "stage" : "publish"} ${packageName}@${version} (exit ${String(result.status)}).`,
          );
        }
      }
    }
  } finally {
    await rm(packDir, { recursive: true, force: true });
  }

  process.stdout.write(
    `\nCompleted ${dryRun ? "dry-run" : stage ? "staging" : "publish"} for all ${plan.packageCount} packages.\n`,
  );
}

main().catch((error) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
