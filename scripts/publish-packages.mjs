import { spawnSync } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { readPackageReleasePlan } from "./package-release-plan.mjs";

const workspaceRoot = dirname(dirname(fileURLToPath(import.meta.url)));

function parseArgs(argv) {
  let dryRun = false;
  let tag = "alpha";
  let provenance = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--provenance") {
      provenance = true;
    } else if (arg === "--tag") {
      const value = argv[i + 1];
      if (!value || value.startsWith("-")) {
        throw new Error("--tag requires a dist-tag value.");
      }
      tag = value;
      i += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return { dryRun, tag, provenance };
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
  const { dryRun, tag, provenance } = parseArgs(process.argv.slice(2));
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

      const args = [
        "publish",
        "--access",
        "public",
        "--tag",
        tag,
        "--no-git-checks",
      ];
      if (dryRun) args.push("--dry-run");
      if (provenance) args.push("--provenance");

      process.stdout.write(
        `${dryRun ? "DRY-RUN" : "PUBLISH"} ${packageName}@${version} (${tag})\n`,
      );
      const result = spawnSync("pnpm", args, {
        cwd: directory,
        stdio: "inherit",
      });
      if (result.status !== 0) {
        throw new Error(
          `Failed to publish ${packageName}@${version} (exit ${String(result.status)}).`,
        );
      }
    }
  }

  process.stdout.write(
    `\nCompleted ${dryRun ? "dry-run" : "publish"} for all ${plan.packageCount} packages.\n`,
  );
}

main().catch((error) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
