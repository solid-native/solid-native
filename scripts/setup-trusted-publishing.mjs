import { spawnSync } from "node:child_process";
import { basename, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { readPackageReleasePlan } from "./package-release-plan.mjs";

const workspaceRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const MIN_NPM_TRUST_VERSION = [11, 15, 0];

export const DEFAULT_TRUST_CONFIG = Object.freeze({
  repository: "solid-native/solid-native",
  file: "publish-packages.yml",
  environment: "npm",
  allowPublish: true,
  allowStagePublish: false,
  sleepMs: 2000,
});

function parseVersionTuple(raw) {
  const match = String(raw ?? "")
    .trim()
    .match(/^v?(\d+)\.(\d+)\.(\d+)/u);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function supportsNpmTrust(versionString) {
  const tuple = parseVersionTuple(versionString);
  if (!tuple) return false;
  for (let i = 0; i < 3; i += 1) {
    if (tuple[i] > MIN_NPM_TRUST_VERSION[i]) return true;
    if (tuple[i] < MIN_NPM_TRUST_VERSION[i]) return false;
  }
  return true;
}

export function expectedPermissions(options) {
  const permissions = [];
  if (options.allowPublish) permissions.push("createPackage");
  if (options.allowStagePublish) permissions.push("createStagedPackage");
  return permissions;
}

function readFlagValue(argv, index, flag) {
  const value = argv[index + 1];
  if (!value || value.startsWith("-")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

export function parseArgs(argv) {
  const options = {
    check: false,
    dryRun: false,
    replace: false,
    help: false,
    repository: DEFAULT_TRUST_CONFIG.repository,
    file: DEFAULT_TRUST_CONFIG.file,
    environment: DEFAULT_TRUST_CONFIG.environment,
    allowPublish: DEFAULT_TRUST_CONFIG.allowPublish,
    allowStagePublish: DEFAULT_TRUST_CONFIG.allowStagePublish,
    sleepMs: DEFAULT_TRUST_CONFIG.sleepMs,
    npmBin: null,
    packages: [],
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--check" || arg === "--list") {
      options.check = true;
    } else if (arg === "--dry-run") {
      options.dryRun = true;
    } else if (arg === "--replace") {
      options.replace = true;
    } else if (arg === "--repo" || arg === "--repository") {
      options.repository = readFlagValue(argv, i, arg);
      i += 1;
    } else if (arg === "--file") {
      options.file = readFlagValue(argv, i, arg);
      i += 1;
    } else if (arg === "--env" || arg === "--environment") {
      options.environment = readFlagValue(argv, i, arg);
      i += 1;
    } else if (arg === "--no-env" || arg === "--no-environment") {
      options.environment = null;
    } else if (arg === "--allow-publish") {
      options.allowPublish = true;
    } else if (arg === "--no-allow-publish") {
      options.allowPublish = false;
    } else if (
      arg === "--allow-stage-publish" ||
      arg === "--allow-staged-publish"
    ) {
      options.allowStagePublish = true;
    } else if (
      arg === "--no-allow-stage-publish" ||
      arg === "--no-allow-staged-publish"
    ) {
      options.allowStagePublish = false;
    } else if (arg === "--package") {
      options.packages.push(readFlagValue(argv, i, arg));
      i += 1;
    } else if (arg === "--sleep-ms") {
      const raw = argv[i + 1];
      if (raw === undefined) {
        throw new Error("--sleep-ms requires a value.");
      }
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed < 0) {
        throw new Error(`--sleep-ms must be a non-negative integer: ${raw}`);
      }
      options.sleepMs = parsed;
      i += 1;
    } else if (arg === "--npm-bin") {
      options.npmBin = readFlagValue(argv, i, arg);
      i += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!options.help) {
    if (options.repository.split("/").filter(Boolean).length !== 2) {
      throw new Error(
        `--repository must be in owner/repo format: ${options.repository}`,
      );
    }
    if (
      options.file !== basename(options.file) ||
      (!options.file.endsWith(".yml") && !options.file.endsWith(".yaml"))
    ) {
      throw new Error(
        `--file must be a workflow filename ending in .yml or .yaml (not a path): ${options.file}`,
      );
    }
    if (!options.allowPublish && !options.allowStagePublish) {
      throw new Error(
        "At least one permission must be enabled (--allow-publish and/or --allow-stage-publish).",
      );
    }
  }

  return options;
}

export function buildTrustGithubArgs(packageName, options) {
  const args = [
    "trust",
    "github",
    packageName,
    "--repository",
    options.repository,
    "--file",
    options.file,
  ];
  if (options.environment) {
    args.push("--environment", options.environment);
  }
  if (options.allowPublish) {
    args.push("--allow-publish");
  }
  if (options.allowStagePublish) {
    args.push("--allow-stage-publish");
  }
  if (options.dryRun) {
    args.push("--dry-run");
  } else {
    args.push("--yes");
  }
  return args;
}

export function parseTrustListOutput(stdout) {
  const trimmed = String(stdout ?? "").trim();
  if (trimmed.length === 0) {
    return [];
  }

  try {
    const parsed = JSON.parse(trimmed);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    // npm trust list --json emits one JSON object per trust entry separated by newlines.
  }

  const entries = [];
  let depth = 0;
  let inString = false;
  let escaped = false;
  let start = -1;

  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      if (depth === 0) start = i;
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0 && start !== -1) {
        entries.push(JSON.parse(trimmed.slice(start, i + 1)));
        start = -1;
      }
    }
  }

  if (depth !== 0 || entries.length === 0) {
    throw new Error(`Unable to parse npm trust list output:\n${trimmed}`);
  }
  return entries;
}

function normalizedPermissions(entry) {
  const raw = Array.isArray(entry?.permissions)
    ? entry.permissions
    : ["createPackage"];
  return [...new Set(raw)].sort();
}

function permissionsMatch(entryPermissions, options) {
  const actual = new Set(entryPermissions);
  const want = expectedPermissions(options);
  for (const perm of want) {
    if (!actual.has(perm)) return false;
  }
  // npm automatically grants createStagedPackage whenever createPackage is enabled.
  const allowed = new Set(want);
  if (options.allowPublish) {
    allowed.add("createStagedPackage");
  }
  for (const perm of actual) {
    if (!allowed.has(perm)) return false;
  }
  return true;
}

export function classifyPackageTrust(existingEntries, options) {
  if (!Array.isArray(existingEntries) || existingEntries.length === 0) {
    return { status: "missing", entries: [] };
  }

  const wantEnv = options.environment ?? null;

  const matched = existingEntries.find((entry) => {
    const entryEnv = entry?.environment ?? null;
    const entryPermissions = normalizedPermissions(entry);
    return (
      entry?.type === "github" &&
      entry?.repository === options.repository &&
      entry?.file === options.file &&
      entryEnv === wantEnv &&
      permissionsMatch(entryPermissions, options)
    );
  });

  if (matched) {
    return { status: "matched", entry: matched, entries: existingEntries };
  }
  return { status: "mismatch", entries: existingEntries };
}

function renderUsage() {
  return `Configure or verify npm Trusted Publishing (OIDC) for @solidnative-dev packages.

Usage:
  pnpm packages:trust [options]

Options:
  --check, --list            Verify current trust configuration without changing npm
  --dry-run                  Validate flags locally via npm trust --dry-run (no login needed)
  --replace                  Revoke mismatched trust configurations before recreating them
  --repo <owner/repo>        GitHub repository (default: ${DEFAULT_TRUST_CONFIG.repository})
  --file <workflow.yml>      Workflow filename in .github/workflows/ (default: ${DEFAULT_TRUST_CONFIG.file})
  --env <name>               GitHub Actions environment (default: ${DEFAULT_TRUST_CONFIG.environment})
  --no-env                   Do not bind to a GitHub Actions environment
  --allow-publish            Allow npm publish (default: enabled)
  --no-allow-publish         Disable npm publish permission
  --allow-stage-publish      Also allow npm stage publish (default: disabled)
  --package <name>           Target specific package(s); repeatable (default: all release-plan packages)
  --sleep-ms <ms>            Delay between npm mutations to avoid rate limits (default: ${DEFAULT_TRUST_CONFIG.sleepMs})
  --npm-bin <path>           Override the npm executable (must be npm >= 11.15.0)
  -h, --help                 Show this help message
`;
}

function runCommand(runner, args, { capture = false } = {}) {
  return spawnSync(runner.command, [...runner.prefixArgs, ...args], {
    cwd: workspaceRoot,
    encoding: capture ? "utf8" : undefined,
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
  });
}

function resolveNpmRunner(npmBinOverride) {
  if (npmBinOverride) {
    const check = spawnSync(npmBinOverride, ["--version"], {
      cwd: workspaceRoot,
      encoding: "utf8",
    });
    if (check.status !== 0) {
      throw new Error(
        `Failed to run ${npmBinOverride} --version (exit ${String(check.status)}).`,
      );
    }
    const version = check.stdout.trim();
    if (!supportsNpmTrust(version)) {
      throw new Error(
        `${npmBinOverride} is v${version}, but npm trust requires npm >= 11.15.0.`,
      );
    }
    return { command: npmBinOverride, prefixArgs: [], version };
  }

  const localCheck = spawnSync("npm", ["--version"], {
    cwd: workspaceRoot,
    encoding: "utf8",
  });
  const localVersion =
    localCheck.status === 0 ? localCheck.stdout.trim() : null;
  if (localVersion && supportsNpmTrust(localVersion)) {
    return { command: "npm", prefixArgs: [], version: localVersion };
  }

  process.stdout.write(
    `Local npm is ${localVersion ? `v${localVersion}` : "unavailable"} (< 11.15.0); resolving npm@11 via npx...\n`,
  );
  const resolveResult = spawnSync(
    "npx",
    [
      "--yes",
      "npm@11",
      "exec",
      "--",
      process.execPath,
      "-e",
      "console.log(process.env.npm_execpath || '')",
    ],
    { cwd: workspaceRoot, encoding: "utf8" },
  );
  if (resolveResult.status !== 0) {
    process.stderr.write(`${resolveResult.stdout}${resolveResult.stderr}`);
    throw new Error(
      `Failed to resolve npm@11 via npx (exit ${String(resolveResult.status)}). Install npm >= 11.15.0 or pass --npm-bin.`,
    );
  }

  const npmExecPath = resolveResult.stdout.trim().split("\n").pop()?.trim();
  if (!npmExecPath) {
    throw new Error(
      "Could not locate npm@11 CLI entrypoint from npx. Install npm >= 11.15.0 or pass --npm-bin.",
    );
  }

  const versionCheck = spawnSync(process.execPath, [npmExecPath, "--version"], {
    cwd: workspaceRoot,
    encoding: "utf8",
  });
  const version = versionCheck.stdout.trim();
  if (versionCheck.status !== 0 || !supportsNpmTrust(version)) {
    throw new Error(
      `Resolved npm CLI (${npmExecPath}) reported version ${version || "unknown"}, expected >= 11.15.0.`,
    );
  }

  return {
    command: process.execPath,
    prefixArgs: [npmExecPath],
    version,
  };
}

function assertLoggedIn(runner) {
  const whoami = runCommand(runner, ["whoami"], { capture: true });
  if (whoami.status !== 0) {
    throw new Error(
      [
        "Not logged in to npm.",
        'Run "npm login" in an interactive terminal (with 2FA enabled on your npm account; Granular Access Tokens with 2FA bypass are not supported by "npm trust"), then re-run this script.',
      ].join("\n"),
    );
  }
  return whoami.stdout.trim();
}

function listPackageTrust(runner, packageName) {
  const result = runCommand(runner, ["trust", "list", packageName, "--json"], {
    capture: true,
  });
  if (result.status !== 0) {
    const combined = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
    if (/E401|ENEEDAUTH|401 Unauthorized/i.test(combined)) {
      throw new Error(
        `npm authentication failed while reading trust settings for ${packageName}. Run "npm login" and retry.`,
      );
    }
    if (/EOTP|one-time pass/i.test(combined)) {
      return { status: "otp-required", entries: [] };
    }
    throw new Error(
      `Failed to inspect trust settings for ${packageName} (exit ${String(result.status)}):\n${combined}`,
    );
  }
  return {
    status: "ok",
    entries: parseTrustListOutput(result.stdout),
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function describeConfig(options) {
  const envPart = options.environment
    ? `environment=${options.environment}`
    : "environment=(none)";
  const permsPart = `permissions=${expectedPermissions(options).join(",")}`;
  return `${options.repository} (.github/workflows/${options.file}, ${envPart}, ${permsPart})`;
}

async function resolveTargetPackages(requestedPackages) {
  const plan = await readPackageReleasePlan(workspaceRoot);
  const allPackages = plan.releaseWaves
    .flat()
    .sort((left, right) => left.localeCompare(right));
  if (requestedPackages.length === 0) {
    return allPackages;
  }
  const known = new Set(allPackages);
  for (const name of requestedPackages) {
    if (!known.has(name)) {
      throw new Error(
        `Package ${name} is not in the workspace release plan (${allPackages.length} packages).`,
      );
    }
  }
  return [...new Set(requestedPackages)];
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(renderUsage());
    return;
  }

  const packages = await resolveTargetPackages(options.packages);
  const runner = resolveNpmRunner(options.npmBin);
  process.stdout.write(
    `Using npm v${runner.version} for ${packages.length} package${packages.length === 1 ? "" : "s"}: ${describeConfig(options)}\n`,
  );

  if (options.dryRun) {
    for (const [index, packageName] of packages.entries()) {
      process.stdout.write(
        `\n[${index + 1}/${packages.length}] DRY-RUN ${packageName}\n`,
      );
      const args = buildTrustGithubArgs(packageName, options);
      const result = runCommand(runner, args);
      if (result.status !== 0) {
        throw new Error(
          `Dry-run failed for ${packageName} (exit ${String(result.status)}).`,
        );
      }
    }
    process.stdout.write(
      `\nDry-run succeeded for all ${packages.length} packages.\n`,
    );
    return;
  }

  const npmUser = assertLoggedIn(runner);
  process.stdout.write(`Authenticated to npm as ${npmUser}.\n`);

  if (options.check) {
    let missingCount = 0;
    let mismatchCount = 0;
    let matchedCount = 0;
    for (const packageName of packages) {
      const listed = listPackageTrust(runner, packageName);
      if (listed.status === "otp-required") {
        throw new Error(
          `npm requested 2FA while listing trust settings for ${packageName}.`,
        );
      }
      const classified = classifyPackageTrust(listed.entries, options);
      if (classified.status === "matched") {
        matchedCount += 1;
        process.stdout.write(`OK       ${packageName}\n`);
      } else if (classified.status === "missing") {
        missingCount += 1;
        process.stdout.write(`MISSING  ${packageName}\n`);
      } else {
        mismatchCount += 1;
        process.stdout.write(
          `MISMATCH ${packageName} ${JSON.stringify(classified.entries)}\n`,
        );
      }
    }
    process.stdout.write(
      `\nSummary: ${matchedCount} configured, ${missingCount} missing, ${mismatchCount} mismatched.\n`,
    );
    if (missingCount > 0 || mismatchCount > 0) {
      process.exitCode = 1;
    }
    return;
  }

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    process.stderr.write(
      "Warning: stdin/stdout is not a TTY. If npm requires interactive 2FA, re-run this command directly in your terminal.\n",
    );
  } else {
    process.stdout.write(
      'Tip: When npm prompts for 2FA on the first package, enable "Skip 2FA for the next 5 minutes" in the browser so the remaining packages complete automatically.\n',
    );
  }

  let configuredCount = 0;
  let skippedCount = 0;
  let mismatchedCount = 0;

  for (let i = 0; i < packages.length; i += 1) {
    const packageName = packages[i];
    const listed = listPackageTrust(runner, packageName);
    const classified =
      listed.status === "ok"
        ? classifyPackageTrust(listed.entries, options)
        : { status: "missing", entries: [] };

    if (classified.status === "matched") {
      skippedCount += 1;
      process.stdout.write(
        `[${i + 1}/${packages.length}] SKIP ${packageName} (already configured)\n`,
      );
      continue;
    }

    if (classified.status === "mismatch") {
      if (!options.replace) {
        mismatchedCount += 1;
        process.stderr.write(
          `[${i + 1}/${packages.length}] MISMATCH ${packageName}: existing trust config differs (${JSON.stringify(classified.entries)}). Re-run with --replace to revoke and recreate.\n`,
        );
        continue;
      }

      for (const entry of classified.entries) {
        if (!entry?.id) {
          throw new Error(
            `Cannot revoke mismatched trust config for ${packageName}: missing trust id.`,
          );
        }
        process.stdout.write(
          `[${i + 1}/${packages.length}] REVOKE ${packageName} (--id=${entry.id})\n`,
        );
        const revokeResult = runCommand(runner, [
          "trust",
          "revoke",
          packageName,
          `--id=${entry.id}`,
        ]);
        if (revokeResult.status !== 0) {
          throw new Error(
            `Failed to revoke trust config ${entry.id} for ${packageName} (exit ${String(revokeResult.status)}).`,
          );
        }
        if (options.sleepMs > 0) {
          await sleep(options.sleepMs);
        }
      }
    }

    process.stdout.write(
      `[${i + 1}/${packages.length}] TRUST ${packageName}\n`,
    );
    const createResult = runCommand(
      runner,
      buildTrustGithubArgs(packageName, options),
    );
    if (createResult.status !== 0) {
      throw new Error(
        `Failed to configure trusted publishing for ${packageName} (exit ${String(createResult.status)}).`,
      );
    }
    configuredCount += 1;

    if (options.sleepMs > 0 && i < packages.length - 1) {
      await sleep(options.sleepMs);
    }
  }

  process.stdout.write(
    `\nCompleted: ${configuredCount} configured, ${skippedCount} already matched, ${mismatchedCount} mismatched.\n`,
  );
  if (mismatchedCount > 0) {
    process.exitCode = 1;
  }
}

if (
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error) => {
    process.stderr.write(
      `${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  });
}
