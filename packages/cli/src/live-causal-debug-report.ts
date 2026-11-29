import {
  type CausalDebugSnapshot,
  type SolidDiagnosticsDebugEnvelope,
  type TreeDebugSnapshot,
} from "@solidnative-dev/observability";

import {
  captureNativeAndroidCausalDebugSnapshot,
  captureNativeAndroidSolidDiagnostics,
  captureNativeAndroidTreeDebugSnapshot,
  type CaptureNativeAndroidCausalDebugSnapshotOptions,
  type CaptureNativeAndroidSolidDiagnosticsOptions,
} from "./android-causal-debug.js";
import {
  createNativeCausalDebugReport,
  type CreateNativeCausalDebugReportOptions,
} from "./causal-debug-report.js";
import {
  captureNativeIosCausalDebugSnapshot,
  captureNativeIosSolidDiagnostics,
  captureNativeIosTreeDebugSnapshot,
  type CaptureNativeIosCausalDebugSnapshotOptions,
  type CaptureNativeIosSolidDiagnosticsOptions,
} from "./ios-causal-debug.js";

type AndroidDiagnosticsCapture = (
  options: CaptureNativeAndroidSolidDiagnosticsOptions,
) => Promise<SolidDiagnosticsDebugEnvelope>;

type AndroidSnapshotCapture = (
  options: CaptureNativeAndroidCausalDebugSnapshotOptions,
) => Promise<CausalDebugSnapshot>;

type AndroidTreeCapture = (
  options: CaptureNativeAndroidCausalDebugSnapshotOptions,
) => Promise<TreeDebugSnapshot>;

type IosDiagnosticsCapture = (
  options: CaptureNativeIosSolidDiagnosticsOptions,
) => Promise<SolidDiagnosticsDebugEnvelope>;

type IosSnapshotCapture = (
  options: CaptureNativeIosCausalDebugSnapshotOptions,
) => Promise<CausalDebugSnapshot>;

type IosTreeCapture = (
  options: CaptureNativeIosCausalDebugSnapshotOptions,
) => Promise<TreeDebugSnapshot>;

type ReportCreator = (
  snapshot: unknown,
  options?: CreateNativeCausalDebugReportOptions,
) => string;

export interface NativeAndroidLiveCausalDebugReportDependencies {
  readonly captureDiagnostics: AndroidDiagnosticsCapture;
  readonly captureSnapshot: AndroidSnapshotCapture;
  readonly captureTree?: AndroidTreeCapture;
  readonly createReport: ReportCreator;
}

export interface NativeIosLiveCausalDebugReportDependencies {
  readonly captureDiagnostics: IosDiagnosticsCapture;
  readonly captureSnapshot: IosSnapshotCapture;
  readonly captureTree?: IosTreeCapture;
  readonly createReport: ReportCreator;
}

export interface CaptureNativeAndroidCausalDebugReportOptions extends Omit<
  CaptureNativeAndroidSolidDiagnosticsOptions,
  "dependencies"
> {
  /** Explicitly include application-authored causal attributes in the report. */
  readonly includeAttributes?: boolean;
  /** @internal Injectable orchestration boundary for deterministic tests. */
  readonly dependencies?: Partial<NativeAndroidLiveCausalDebugReportDependencies>;
}

export interface CaptureNativeIosCausalDebugReportOptions extends Omit<
  CaptureNativeIosSolidDiagnosticsOptions,
  "dependencies"
> {
  /** Explicitly include application-authored causal attributes in the report. */
  readonly includeAttributes?: boolean;
  /** @internal Injectable orchestration boundary for deterministic tests. */
  readonly dependencies?: Partial<NativeIosLiveCausalDebugReportDependencies>;
}

const defaultAndroidDependencies: NativeAndroidLiveCausalDebugReportDependencies =
  {
    captureDiagnostics: captureNativeAndroidSolidDiagnostics,
    captureSnapshot: captureNativeAndroidCausalDebugSnapshot,
    createReport: createNativeCausalDebugReport,
  };

const defaultIosDependencies: NativeIosLiveCausalDebugReportDependencies = {
  captureDiagnostics: captureNativeIosSolidDiagnostics,
  captureSnapshot: captureNativeIosCausalDebugSnapshot,
  createReport: createNativeCausalDebugReport,
};

function assertOptions(
  value: unknown,
  platform: "Android" | "iOS",
): asserts value is Readonly<{ includeAttributes?: boolean }> {
  if (typeof value !== "object" || value === null) {
    throw new TypeError(
      `${platform} causal debug report options are required.`,
    );
  }
  const includeAttributes = (value as { includeAttributes?: unknown })
    .includeAttributes;
  if (
    includeAttributes !== undefined &&
    typeof includeAttributes !== "boolean"
  ) {
    throw new TypeError(
      `${platform} causal debug report includeAttributes must be a boolean.`,
    );
  }
}

function resolveDependencies<T extends object>(
  defaults: T,
  overrides: Partial<T> | undefined,
  platform: "Android" | "iOS",
): T {
  if (
    overrides !== undefined &&
    (typeof overrides !== "object" || overrides === null)
  ) {
    throw new TypeError(
      `${platform} causal debug report dependencies must be an object.`,
    );
  }
  const resolved = { ...defaults, ...overrides };
  for (const [name, dependency] of Object.entries(resolved)) {
    if (dependency === undefined && name === "captureTree") continue;
    if (typeof dependency !== "function") {
      throw new TypeError(
        `${platform} causal debug report dependency ${name} must be a function.`,
      );
    }
  }
  return resolved;
}

async function captureOptionalTree<TOptions>(
  captureTree: ((options: TOptions) => Promise<TreeDebugSnapshot>) | undefined,
  options: TOptions,
): Promise<TreeDebugSnapshot | undefined> {
  if (captureTree === undefined) return undefined;
  try {
    return await captureTree(options);
  } catch (error) {
    if (
      error instanceof TypeError &&
      /rejected UI tree snapshot capture \(unavailable\)/u.test(error.message)
    ) {
      return undefined;
    }
    throw error;
  }
}

/**
 * Captures one Solid attribution window followed by the containing Android
 * causal timeline and optional UI tree snapshot, then returns a validated
 * self-contained offline report.
 */
export async function captureNativeAndroidCausalDebugReport(
  options: CaptureNativeAndroidCausalDebugReportOptions,
): Promise<string> {
  assertOptions(options, "Android");
  const dependency = resolveDependencies(
    defaultAndroidDependencies,
    options.dependencies,
    "Android",
  );
  const captureTree =
    options.dependencies === undefined
      ? captureNativeAndroidTreeDebugSnapshot
      : dependency.captureTree;
  const captureOptions = {
    packageName: options.packageName,
    serial: options.serial,
    ...(options.timeoutMs === undefined
      ? {}
      : { timeoutMs: options.timeoutMs }),
  } as const;
  const diagnostics = await dependency.captureDiagnostics({
    ...captureOptions,
    ...(options.durationMs === undefined
      ? {}
      : { durationMs: options.durationMs }),
  });
  const snapshot = await dependency.captureSnapshot(captureOptions);
  const tree = await captureOptionalTree(captureTree, captureOptions);
  return dependency.createReport(snapshot, {
    diagnostics,
    ...(tree === undefined ? {} : { tree }),
    ...(options.includeAttributes === undefined
      ? {}
      : { includeAttributes: options.includeAttributes }),
  });
}

/**
 * Captures one Solid attribution window followed by the containing iOS causal
 * timeline and optional UI tree snapshot, then returns a validated
 * self-contained offline report.
 */
export async function captureNativeIosCausalDebugReport(
  options: CaptureNativeIosCausalDebugReportOptions,
): Promise<string> {
  assertOptions(options, "iOS");
  const dependency = resolveDependencies(
    defaultIosDependencies,
    options.dependencies,
    "iOS",
  );
  const captureTree =
    options.dependencies === undefined
      ? captureNativeIosTreeDebugSnapshot
      : dependency.captureTree;
  const captureOptions = {
    bundleIdentifier: options.bundleIdentifier,
    device: options.device,
    ...(options.timeoutMs === undefined
      ? {}
      : { timeoutMs: options.timeoutMs }),
  } as const;
  const diagnostics = await dependency.captureDiagnostics({
    ...captureOptions,
    ...(options.durationMs === undefined
      ? {}
      : { durationMs: options.durationMs }),
  });
  const snapshot = await dependency.captureSnapshot(captureOptions);
  const tree = await captureOptionalTree(captureTree, captureOptions);
  return dependency.createReport(snapshot, {
    diagnostics,
    ...(tree === undefined ? {} : { tree }),
    ...(options.includeAttributes === undefined
      ? {}
      : { includeAttributes: options.includeAttributes }),
  });
}
