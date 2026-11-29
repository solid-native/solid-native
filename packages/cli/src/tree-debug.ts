import { open } from "node:fs/promises";
import path from "node:path";
import { TextDecoder } from "node:util";

import {
  TREE_DEBUG_SNAPSHOT_MAX_SERIALIZED_BYTES,
  parseTreeDebugSnapshot,
  type TreeDebugElementNode,
  type TreeDebugNode,
  type TreeDebugSnapshot,
} from "@solidnative-dev/observability";

export const NATIVE_TREE_DEBUG_CONTROL_KIND =
  "solid-native.tree-debug-control" as const;
export const NATIVE_TREE_DEBUG_CONTROL_SCHEMA_VERSION = 0 as const;
export const NATIVE_TREE_DEBUG_INSPECTION_KIND =
  "solid-native.tree-debug-inspection" as const;
export const NATIVE_TREE_DEBUG_INSPECTION_SCHEMA_VERSION = 0 as const;
export const NATIVE_TREE_DEBUG_MAX_INPUT_CHUNKS = 4_096;

export type NativeTreeDebugInputStream = AsyncIterable<Uint8Array | string>;

export interface NativeTreeDebugControl {
  readonly schemaVersion: typeof NATIVE_TREE_DEBUG_CONTROL_SCHEMA_VERSION;
  readonly kind: typeof NATIVE_TREE_DEBUG_CONTROL_KIND;
  readonly operation: "tree-snapshot";
  readonly ok: false;
  readonly error: "unavailable" | "capture-failed";
}

export interface NativeTreeDebugInspection {
  readonly schemaVersion: typeof NATIVE_TREE_DEBUG_INSPECTION_SCHEMA_VERSION;
  readonly kind: typeof NATIVE_TREE_DEBUG_INSPECTION_KIND;
  readonly capturedAt: string;
  readonly platform: string;
  readonly surfaceId: number;
  readonly committedSequence: number;
  readonly pendingMutationCount: number;
  readonly truncated: boolean;
  readonly nodeCount: number;
  readonly elementCount: number;
  readonly textCount: number;
  readonly sentinelCount: number;
  readonly omittedChildCount: number;
  readonly maxDepth: number;
  readonly componentCounts: Readonly<Record<string, number>>;
  readonly eventCounts: Readonly<Record<string, number>>;
  readonly causalOwners: readonly string[];
  readonly causalComputations: readonly string[];
  readonly root: TreeDebugElementNode;
}

export interface InspectNativeTreeDebugFileOptions {
  readonly snapshotPath: string;
  readonly cwd?: string;
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function decodeDocument(bytes: Uint8Array, label: string): unknown {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError(`${label} must be bytes.`);
  }
  if (
    bytes.byteLength === 0 ||
    bytes.byteLength > TREE_DEBUG_SNAPSHOT_MAX_SERIALIZED_BYTES
  ) {
    throw new RangeError(
      `${label} must contain 1-${String(TREE_DEBUG_SNAPSHOT_MAX_SERIALIZED_BYTES)} bytes.`,
    );
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new TypeError(`${label} must be valid UTF-8.`);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new TypeError(`${label} must be valid JSON.`);
  }
}

function parseControlDocument(value: unknown): NativeTreeDebugControl {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError("Tree debug control response must be an object.");
  }
  const source = value as Record<string, unknown>;
  const properties = ["schemaVersion", "kind", "operation", "ok", "error"];
  const keys = Object.keys(source);
  if (
    keys.length !== properties.length ||
    keys.some((key) => !properties.includes(key)) ||
    properties.some((key) => !Object.hasOwn(source, key))
  ) {
    throw new TypeError(
      "Tree debug control response has an invalid property set.",
    );
  }
  if (source.schemaVersion !== NATIVE_TREE_DEBUG_CONTROL_SCHEMA_VERSION) {
    throw new TypeError("Tree debug control schemaVersion is unsupported.");
  }
  if (source.kind !== NATIVE_TREE_DEBUG_CONTROL_KIND) {
    throw new TypeError("Tree debug control kind is invalid.");
  }
  if (source.operation !== "tree-snapshot") {
    throw new TypeError("Tree debug control operation is invalid.");
  }
  if (source.ok !== false) {
    throw new TypeError("Tree debug control state is invalid.");
  }
  if (source.error !== "unavailable" && source.error !== "capture-failed") {
    throw new TypeError("Tree debug control error is invalid.");
  }
  return Object.freeze({
    schemaVersion: NATIVE_TREE_DEBUG_CONTROL_SCHEMA_VERSION,
    kind: NATIVE_TREE_DEBUG_CONTROL_KIND,
    operation: "tree-snapshot",
    ok: false,
    error: source.error,
  });
}

/** Strictly parses one bounded tree-debug control rejection payload. */
export function parseNativeTreeDebugControlBytes(
  bytes: Uint8Array,
): NativeTreeDebugControl {
  return parseControlDocument(
    decodeDocument(bytes, "Tree debug control response"),
  );
}

/** Strictly validates one bounded offline UI tree snapshot payload. */
export function parseNativeTreeDebugSnapshotBytes(
  bytes: Uint8Array,
): TreeDebugSnapshot {
  return parseTreeDebugSnapshot(decodeDocument(bytes, "Tree debug snapshot"));
}

/** Validates one live device response or translates a structured rejection. */
export function parseNativeTreeDebugDeviceResponseBytes(
  bytes: Uint8Array,
  platformLabel: "Android" | "iOS",
): TreeDebugSnapshot {
  const document = decodeDocument(
    bytes,
    `${platformLabel} tree debug response`,
  );
  if (
    document !== null &&
    typeof document === "object" &&
    !Array.isArray(document) &&
    (document as Record<string, unknown>).kind ===
      NATIVE_TREE_DEBUG_CONTROL_KIND
  ) {
    const control = parseControlDocument(document);
    throw new TypeError(
      `The ${platformLabel} application rejected UI tree snapshot capture (${control.error}).`,
    );
  }
  return parseTreeDebugSnapshot(document);
}

/** Summarizes one detached, value-free UI tree snapshot without adding data. */
export function inspectNativeTreeDebugSnapshot(
  value: unknown,
): NativeTreeDebugInspection {
  const snapshot = parseTreeDebugSnapshot(value);
  const componentMap: Record<string, number> = Object.create(null) as Record<
    string,
    number
  >;
  const eventMap: Record<string, number> = Object.create(null) as Record<
    string,
    number
  >;
  const owners = new Set<string>();
  const computations = new Set<string>();

  const walk = (node: TreeDebugNode): void => {
    if (node.causalOwner !== undefined) owners.add(node.causalOwner);
    if (node.causalComputation !== undefined) {
      computations.add(node.causalComputation);
    }
    if (node.kind === "text") return;
    componentMap[node.component] = (componentMap[node.component] ?? 0) + 1;
    for (const event of node.eventNames) {
      eventMap[event] = (eventMap[event] ?? 0) + 1;
    }
    for (const child of node.children) walk(child);
  };
  walk(snapshot.root);

  const componentCounts = Object.freeze(
    Object.fromEntries(
      Object.entries(componentMap).sort(([left], [right]) =>
        compareText(left, right),
      ),
    ),
  );
  const eventCounts = Object.freeze(
    Object.fromEntries(
      Object.entries(eventMap).sort(([left], [right]) =>
        compareText(left, right),
      ),
    ),
  );

  return Object.freeze({
    schemaVersion: NATIVE_TREE_DEBUG_INSPECTION_SCHEMA_VERSION,
    kind: NATIVE_TREE_DEBUG_INSPECTION_KIND,
    capturedAt: snapshot.capturedAt,
    platform: snapshot.platform,
    surfaceId: snapshot.surfaceId,
    committedSequence: snapshot.committedSequence,
    pendingMutationCount: snapshot.pendingMutationCount,
    truncated: snapshot.truncated,
    nodeCount: snapshot.nodeCount,
    elementCount: snapshot.elementCount,
    textCount: snapshot.textCount,
    sentinelCount: snapshot.sentinelCount,
    omittedChildCount: snapshot.omittedChildCount,
    maxDepth: snapshot.maxDepth,
    componentCounts,
    eventCounts,
    causalOwners: Object.freeze([...owners].sort(compareText)),
    causalComputations: Object.freeze([...computations].sort(compareText)),
    root: snapshot.root,
  });
}

async function readBoundedTreeFile(filePath: string): Promise<Uint8Array> {
  const handle = await open(filePath, "r");
  try {
    const file = await handle.stat();
    if (!file.isFile()) {
      throw new TypeError("The tree debug snapshot path must be a file.");
    }
    if (file.size > TREE_DEBUG_SNAPSHOT_MAX_SERIALIZED_BYTES) {
      throw new RangeError(
        `The tree debug snapshot exceeds ${String(TREE_DEBUG_SNAPSHOT_MAX_SERIALIZED_BYTES)} bytes.`,
      );
    }
    const buffer = Buffer.allocUnsafe(
      TREE_DEBUG_SNAPSHOT_MAX_SERIALIZED_BYTES + 1,
    );
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await handle.read(
        buffer,
        offset,
        buffer.length - offset,
        null,
      );
      if (bytesRead === 0) break;
      offset += bytesRead;
    }
    if (offset > TREE_DEBUG_SNAPSHOT_MAX_SERIALIZED_BYTES) {
      throw new RangeError(
        `The tree debug snapshot exceeds ${String(TREE_DEBUG_SNAPSHOT_MAX_SERIALIZED_BYTES)} bytes.`,
      );
    }
    return buffer.subarray(0, offset);
  } finally {
    await handle.close();
  }
}

export async function readNativeTreeDebugSnapshotFile(
  snapshotPath: string,
  cwd: string = process.cwd(),
): Promise<TreeDebugSnapshot> {
  if (typeof snapshotPath !== "string" || snapshotPath.length === 0) {
    throw new TypeError("Tree debug snapshotPath must be a non-empty string.");
  }
  if (typeof cwd !== "string" || cwd.length === 0) {
    throw new TypeError("Tree debug inspection cwd must be a path.");
  }
  return parseNativeTreeDebugSnapshotBytes(
    await readBoundedTreeFile(path.resolve(cwd, snapshotPath)),
  );
}

export async function inspectNativeTreeDebugFile(
  options: InspectNativeTreeDebugFileOptions,
): Promise<NativeTreeDebugInspection> {
  if (typeof options !== "object" || options === null) {
    throw new TypeError("Tree debug inspection options are required.");
  }
  return inspectNativeTreeDebugSnapshot(
    await readNativeTreeDebugSnapshotFile(options.snapshotPath, options.cwd),
  );
}

export async function inspectNativeTreeDebugStream(
  stream: NativeTreeDebugInputStream,
): Promise<NativeTreeDebugInspection> {
  if (
    stream === null ||
    (typeof stream !== "object" && typeof stream !== "function") ||
    typeof stream[Symbol.asyncIterator] !== "function"
  ) {
    throw new TypeError("Tree debug input stream must be async iterable.");
  }
  const chunks: Buffer[] = [];
  let byteLength = 0;
  let chunkCount = 0;
  for await (const chunk of stream) {
    chunkCount += 1;
    if (chunkCount > NATIVE_TREE_DEBUG_MAX_INPUT_CHUNKS) {
      throw new RangeError(
        `Tree debug input exceeds ${String(NATIVE_TREE_DEBUG_MAX_INPUT_CHUNKS)} chunks.`,
      );
    }
    let bytes: Buffer;
    if (typeof chunk === "string") bytes = Buffer.from(chunk, "utf8");
    else if (chunk instanceof Uint8Array) bytes = Buffer.from(chunk);
    else {
      throw new TypeError(
        "Tree debug input chunks must be strings or Uint8Array values.",
      );
    }
    byteLength += bytes.byteLength;
    if (byteLength > TREE_DEBUG_SNAPSHOT_MAX_SERIALIZED_BYTES) {
      throw new RangeError(
        `The tree debug snapshot exceeds ${String(TREE_DEBUG_SNAPSHOT_MAX_SERIALIZED_BYTES)} bytes.`,
      );
    }
    chunks.push(bytes);
  }
  return inspectNativeTreeDebugSnapshot(
    parseNativeTreeDebugSnapshotBytes(Buffer.concat(chunks, byteLength)),
  );
}

function formatCausalAnnotation(node: TreeDebugNode): string {
  const parts: string[] = [];
  if (node.causalOwner !== undefined) parts.push(`owner=${node.causalOwner}`);
  if (node.causalComputation !== undefined) {
    parts.push(`computation=${node.causalComputation}`);
  }
  return parts.length === 0 ? "" : ` (${parts.join(", ")})`;
}

function formatNodeLine(node: TreeDebugNode): string {
  const causal = formatCausalAnnotation(node);
  if (node.kind === "text") {
    const unit = node.textLength === 1 ? "char" : "chars";
    return `#text #${String(node.handle)} (${String(node.textLength)} ${unit})${causal}`;
  }
  const metadata: string[] = [];
  if (node.role !== undefined) metadata.push(`role=${node.role}`);
  if (node.eventNames.length > 0) {
    metadata.push(`events=${node.eventNames.join(",")}`);
  }
  if (node.propNames.length > 0) {
    metadata.push(`props=${node.propNames.join(",")}`);
  }
  const suffix = metadata.length === 0 ? "" : ` [${metadata.join("; ")}]`;
  return `${node.component} #${String(node.handle)}${suffix}${causal}`;
}

function appendTreeLines(
  node: TreeDebugNode,
  prefix: string,
  connector: string,
  lines: string[],
): void {
  lines.push(`${prefix}${connector}${formatNodeLine(node)}`);
  if (node.kind === "text") return;
  const childPrefix =
    connector === ""
      ? ""
      : `${prefix}${connector === "├── " ? "│   " : "    "}`;
  const totalItems =
    node.children.length + (node.omittedChildCount === undefined ? 0 : 1);
  for (let index = 0; index < node.children.length; index += 1) {
    const child = node.children[index];
    if (child === undefined) continue;
    const isLast = index === totalItems - 1;
    appendTreeLines(child, childPrefix, isLast ? "└── " : "├── ", lines);
  }
  if (node.omittedChildCount !== undefined) {
    const label = node.omittedChildCount === 1 ? "child" : "children";
    lines.push(
      `${childPrefix}└── ... (${String(node.omittedChildCount)} omitted ${label})`,
    );
  }
}

/** Formats one inspected UI tree snapshot as a deterministic value-free view. */
export function formatNativeTreeDebugInspection(
  inspection: NativeTreeDebugInspection,
): string {
  const components = Object.entries(inspection.componentCounts)
    .map(([component, count]) => `${component}: ${String(count)}`)
    .join(", ");
  const events = Object.entries(inspection.eventCounts)
    .map(([event, count]) => `${event}: ${String(count)}`)
    .join(", ");
  const lines = [
    "PASS Solid Native UI tree snapshot",
    `Captured: ${inspection.capturedAt}`,
    `Surface: ${String(inspection.surfaceId)} (${inspection.platform}) · committed sequence ${String(inspection.committedSequence)} · pending mutations ${String(inspection.pendingMutationCount)}${inspection.truncated ? " (truncated)" : ""}`,
    `Nodes: ${String(inspection.nodeCount)} (${String(inspection.elementCount)} elements, ${String(inspection.textCount)} text, ${String(inspection.sentinelCount)} sentinels${inspection.omittedChildCount > 0 ? `, ${String(inspection.omittedChildCount)} omitted` : ""}) · max depth ${String(inspection.maxDepth)}`,
    `Components: ${components === "" ? "none" : components}`,
    `Events: ${events === "" ? "none" : events}`,
  ];
  if (inspection.causalOwners.length > 0) {
    lines.push(`Causal owners: ${inspection.causalOwners.join(", ")}`);
  }
  if (inspection.causalComputations.length > 0) {
    lines.push(
      `Causal computations: ${inspection.causalComputations.join(", ")}`,
    );
  }
  lines.push("");
  appendTreeLines(inspection.root, "", "", lines);
  return lines.join("\n");
}
