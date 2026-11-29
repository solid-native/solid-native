export const TREE_DEBUG_SNAPSHOT_SCHEMA_VERSION = 0 as const;
export const TREE_DEBUG_SNAPSHOT_KIND =
  "solid-native.tree-debug-snapshot" as const;
export const TREE_DEBUG_SNAPSHOT_MAX_NODES = 4_096;
export const TREE_DEBUG_SNAPSHOT_MAX_DEPTH = 128;
export const TREE_DEBUG_SNAPSHOT_MAX_CHILDREN = 1_024;
export const TREE_DEBUG_SNAPSHOT_MAX_PROP_NAMES = 64;
export const TREE_DEBUG_SNAPSHOT_MAX_EVENT_NAMES = 64;
export const TREE_DEBUG_SNAPSHOT_MAX_NAME_LENGTH = 128;
export const TREE_DEBUG_SNAPSHOT_MAX_SERIALIZED_BYTES = 1_048_576;

/**
 * Closed static accessibility-role allowlist. Restricting exported roles to
 * known platform enum names prevents arbitrary application strings or PII from
 * crossing the debug boundary while preserving structural intent.
 */
export const TREE_DEBUG_ACCESSIBILITY_ROLES = Object.freeze([
  "adjustable",
  "alert",
  "button",
  "checkbox",
  "combobox",
  "grid",
  "header",
  "image",
  "imagebutton",
  "keyboardkey",
  "link",
  "list",
  "menu",
  "menubar",
  "menuitem",
  "none",
  "progressbar",
  "radio",
  "radiogroup",
  "scrollbar",
  "search",
  "spinbutton",
  "summary",
  "switch",
  "tab",
  "tablist",
  "text",
  "timer",
  "togglebutton",
  "toolbar",
] as const);

export type TreeDebugAccessibilityRole =
  (typeof TREE_DEBUG_ACCESSIBILITY_ROLES)[number];

export interface TreeDebugElementNode {
  readonly kind: "element";
  readonly handle: number;
  readonly component: string;
  readonly propNames: readonly string[];
  readonly eventNames: readonly string[];
  readonly role?: TreeDebugAccessibilityRole;
  readonly causalOwner?: string;
  readonly causalComputation?: string;
  readonly omittedChildCount?: number;
  readonly children: readonly TreeDebugNode[];
}

export interface TreeDebugTextNode {
  readonly kind: "text";
  readonly handle: number;
  readonly textLength: number;
  readonly causalOwner?: string;
  readonly causalComputation?: string;
}

export type TreeDebugNode = TreeDebugElementNode | TreeDebugTextNode;

/**
 * Bounded, value-free snapshot of one mounted logical UI tree. It records
 * component hierarchy, process-local node handles, prop/event key names,
 * closed-enum accessibility roles, static causal annotations, and text
 * character counts while intentionally excluding rendered text, prop values,
 * labels, user input, and stacks.
 */
export interface TreeDebugSnapshot {
  readonly schemaVersion: typeof TREE_DEBUG_SNAPSHOT_SCHEMA_VERSION;
  readonly kind: typeof TREE_DEBUG_SNAPSHOT_KIND;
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
  readonly root: TreeDebugElementNode;
}

export interface CreateTreeDebugSnapshotInput {
  readonly capturedAt?: string;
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
  readonly root: TreeDebugElementNode;
}

const ACCESSIBILITY_ROLE_SET = new Set<string>(TREE_DEBUG_ACCESSIBILITY_ROLES);
const PLATFORM_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u;

const SNAPSHOT_KEYS = [
  "schemaVersion",
  "kind",
  "capturedAt",
  "platform",
  "surfaceId",
  "committedSequence",
  "pendingMutationCount",
  "truncated",
  "nodeCount",
  "elementCount",
  "textCount",
  "sentinelCount",
  "omittedChildCount",
  "maxDepth",
  "root",
] as const;

const REQUIRED_ELEMENT_KEYS = [
  "kind",
  "handle",
  "component",
  "propNames",
  "eventNames",
  "children",
] as const;

const OPTIONAL_ELEMENT_KEYS = [
  "role",
  "causalOwner",
  "causalComputation",
  "omittedChildCount",
] as const;

const REQUIRED_TEXT_KEYS = ["kind", "handle", "textLength"] as const;
const OPTIONAL_TEXT_KEYS = ["causalOwner", "causalComputation"] as const;

interface ParseState {
  readonly seenHandles: Set<number>;
  elementCount: number;
  textCount: number;
  omittedChildCount: number;
  maxDepth: number;
}

function utf8ByteLength(value: string): number {
  let bytes = 0;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        index += 1;
      } else bytes += 3;
    } else bytes += 3;
  }
  return bytes;
}

function plainRecord(value: unknown, path: string): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`${path} must be an object.`);
  }
  const prototype = Object.getPrototypeOf(value) as unknown;
  if (prototype !== Object.prototype && prototype !== null) {
    throw new TypeError(`${path} must be a plain object.`);
  }
  return value as Record<string, unknown>;
}

function strictKeys(
  source: Record<string, unknown>,
  required: readonly string[],
  optional: readonly string[],
  path: string,
): void {
  const allowed = new Set<string>([...required, ...optional]);
  for (const key of Object.keys(source)) {
    if (!allowed.has(key)) {
      throw new TypeError(
        `${path} contains unknown field ${JSON.stringify(key)}.`,
      );
    }
  }
  for (const key of required) {
    if (!Object.hasOwn(source, key)) {
      throw new TypeError(`${path} is missing field ${JSON.stringify(key)}.`);
    }
  }
}

function nonNegativeInteger(value: unknown, path: string): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw new TypeError(`${path} must be a non-negative safe integer.`);
  }
  return value as number;
}

function positiveInteger(value: unknown, path: string): number {
  const integer = nonNegativeInteger(value, path);
  if (integer === 0) {
    throw new TypeError(`${path} must be a positive safe integer.`);
  }
  return integer;
}

function boundedName(value: unknown, path: string): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > TREE_DEBUG_SNAPSHOT_MAX_NAME_LENGTH ||
    /\p{Cc}/u.test(value)
  ) {
    throw new TypeError(
      `${path} must contain 1-${String(TREE_DEBUG_SNAPSHOT_MAX_NAME_LENGTH)} printable characters without control characters.`,
    );
  }
  return value;
}

function canonicalCapturedAt(value: unknown): string {
  let canonical = false;
  if (
    typeof value === "string" &&
    value.length === 24 &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(value)
  ) {
    try {
      canonical = new Date(value).toISOString() === value;
    } catch {
      // Impossible calendar dates are not canonical timestamps.
    }
  }
  if (!canonical) {
    throw new TypeError(
      "Tree debug snapshot capturedAt must be canonical UTC.",
    );
  }
  return value as string;
}

function sortedUniqueNames(
  value: unknown,
  maximum: number,
  path: string,
): readonly string[] {
  if (!Array.isArray(value)) throw new TypeError(`${path} must be an array.`);
  if (value.length > maximum) {
    throw new RangeError(`${path} exceeds ${String(maximum)} entries.`);
  }
  const output: string[] = [];
  let previous: string | undefined;
  for (let index = 0; index < value.length; index += 1) {
    const entry = boundedName(value[index], `${path}[${String(index)}]`);
    if (previous !== undefined && entry <= previous) {
      throw new TypeError(
        `${path} must be strictly sorted without duplicates.`,
      );
    }
    previous = entry;
    output.push(entry);
  }
  return Object.freeze(output);
}

/** Returns a validated static accessibility role or `undefined` if not allowlisted. */
export function normalizeTreeDebugAccessibilityRole(
  value: unknown,
): TreeDebugAccessibilityRole | undefined {
  if (typeof value !== "string" || !ACCESSIBILITY_ROLE_SET.has(value)) {
    return undefined;
  }
  return value as TreeDebugAccessibilityRole;
}

function parseElementNode(
  value: unknown,
  depth: number,
  state: ParseState,
  path: string,
): TreeDebugElementNode {
  if (depth > TREE_DEBUG_SNAPSHOT_MAX_DEPTH) {
    throw new RangeError(
      `${path} exceeds the maximum tree depth of ${String(TREE_DEBUG_SNAPSHOT_MAX_DEPTH)}.`,
    );
  }
  if (state.elementCount + state.textCount >= TREE_DEBUG_SNAPSHOT_MAX_NODES) {
    throw new RangeError(
      `Tree debug snapshot exceeds ${String(TREE_DEBUG_SNAPSHOT_MAX_NODES)} nodes.`,
    );
  }
  const source = plainRecord(value, path);
  strictKeys(source, REQUIRED_ELEMENT_KEYS, OPTIONAL_ELEMENT_KEYS, path);
  if (source.kind !== "element") {
    throw new TypeError(`${path}.kind must be "element".`);
  }
  const handle = nonNegativeInteger(source.handle, `${path}.handle`);
  if (state.seenHandles.has(handle)) {
    throw new TypeError(
      `Tree debug snapshot contains duplicate node handle ${String(handle)}.`,
    );
  }
  state.seenHandles.add(handle);
  state.elementCount += 1;
  if (depth > state.maxDepth) state.maxDepth = depth;

  const component = boundedName(source.component, `${path}.component`);
  const propNames = sortedUniqueNames(
    source.propNames,
    TREE_DEBUG_SNAPSHOT_MAX_PROP_NAMES,
    `${path}.propNames`,
  );
  const eventNames = sortedUniqueNames(
    source.eventNames,
    TREE_DEBUG_SNAPSHOT_MAX_EVENT_NAMES,
    `${path}.eventNames`,
  );

  let role: TreeDebugAccessibilityRole | undefined;
  if (Object.hasOwn(source, "role")) {
    role = normalizeTreeDebugAccessibilityRole(source.role);
    if (role === undefined) {
      throw new TypeError(
        `${path}.role is not a supported static accessibility role.`,
      );
    }
  }

  const causalOwner = Object.hasOwn(source, "causalOwner")
    ? boundedName(source.causalOwner, `${path}.causalOwner`)
    : undefined;
  const causalComputation = Object.hasOwn(source, "causalComputation")
    ? boundedName(source.causalComputation, `${path}.causalComputation`)
    : undefined;
  const omittedChildCount = Object.hasOwn(source, "omittedChildCount")
    ? positiveInteger(source.omittedChildCount, `${path}.omittedChildCount`)
    : undefined;
  if (omittedChildCount !== undefined) {
    state.omittedChildCount += omittedChildCount;
  }

  if (!Array.isArray(source.children)) {
    throw new TypeError(`${path}.children must be an array.`);
  }
  if (source.children.length > TREE_DEBUG_SNAPSHOT_MAX_CHILDREN) {
    throw new RangeError(
      `${path}.children exceeds ${String(TREE_DEBUG_SNAPSHOT_MAX_CHILDREN)} direct children.`,
    );
  }
  const children = Object.freeze(
    source.children.map((child, index) =>
      parseNode(child, depth + 1, state, `${path}.children[${String(index)}]`),
    ),
  );

  return Object.freeze({
    kind: "element",
    handle,
    component,
    propNames,
    eventNames,
    ...(role === undefined ? {} : { role }),
    ...(causalOwner === undefined ? {} : { causalOwner }),
    ...(causalComputation === undefined ? {} : { causalComputation }),
    ...(omittedChildCount === undefined ? {} : { omittedChildCount }),
    children,
  });
}

function parseTextNode(
  value: unknown,
  depth: number,
  state: ParseState,
  path: string,
): TreeDebugTextNode {
  if (depth > TREE_DEBUG_SNAPSHOT_MAX_DEPTH) {
    throw new RangeError(
      `${path} exceeds the maximum tree depth of ${String(TREE_DEBUG_SNAPSHOT_MAX_DEPTH)}.`,
    );
  }
  if (state.elementCount + state.textCount >= TREE_DEBUG_SNAPSHOT_MAX_NODES) {
    throw new RangeError(
      `Tree debug snapshot exceeds ${String(TREE_DEBUG_SNAPSHOT_MAX_NODES)} nodes.`,
    );
  }
  const source = plainRecord(value, path);
  strictKeys(source, REQUIRED_TEXT_KEYS, OPTIONAL_TEXT_KEYS, path);
  if (source.kind !== "text") {
    throw new TypeError(`${path}.kind must be "text".`);
  }
  const handle = nonNegativeInteger(source.handle, `${path}.handle`);
  if (state.seenHandles.has(handle)) {
    throw new TypeError(
      `Tree debug snapshot contains duplicate node handle ${String(handle)}.`,
    );
  }
  state.seenHandles.add(handle);
  state.textCount += 1;
  if (depth > state.maxDepth) state.maxDepth = depth;

  const textLength = nonNegativeInteger(
    source.textLength,
    `${path}.textLength`,
  );
  const causalOwner = Object.hasOwn(source, "causalOwner")
    ? boundedName(source.causalOwner, `${path}.causalOwner`)
    : undefined;
  const causalComputation = Object.hasOwn(source, "causalComputation")
    ? boundedName(source.causalComputation, `${path}.causalComputation`)
    : undefined;

  return Object.freeze({
    kind: "text",
    handle,
    textLength,
    ...(causalOwner === undefined ? {} : { causalOwner }),
    ...(causalComputation === undefined ? {} : { causalComputation }),
  });
}

function parseNode(
  value: unknown,
  depth: number,
  state: ParseState,
  path: string,
): TreeDebugNode {
  const source = plainRecord(value, path);
  if (source.kind === "element") {
    return parseElementNode(source, depth, state, path);
  }
  if (source.kind === "text") {
    return parseTextNode(source, depth, state, path);
  }
  throw new TypeError(`${path}.kind must be "element" or "text".`);
}

/** Strictly validates and deeply freezes one detached UI tree snapshot. */
export function parseTreeDebugSnapshot(value: unknown): TreeDebugSnapshot {
  const source = plainRecord(value, "tree debug snapshot");
  strictKeys(source, SNAPSHOT_KEYS, [], "tree debug snapshot");
  if (source.schemaVersion !== TREE_DEBUG_SNAPSHOT_SCHEMA_VERSION) {
    throw new TypeError("Tree debug snapshot schemaVersion is unsupported.");
  }
  if (source.kind !== TREE_DEBUG_SNAPSHOT_KIND) {
    throw new TypeError("Tree debug snapshot kind is invalid.");
  }
  const capturedAt = canonicalCapturedAt(source.capturedAt);
  if (
    typeof source.platform !== "string" ||
    !PLATFORM_PATTERN.test(source.platform)
  ) {
    throw new TypeError(
      "Tree debug snapshot platform must be a static identifier of 1 to 128 characters.",
    );
  }
  const surfaceId = nonNegativeInteger(
    source.surfaceId,
    "tree debug snapshot surfaceId",
  );
  const committedSequence = nonNegativeInteger(
    source.committedSequence,
    "tree debug snapshot committedSequence",
  );
  const pendingMutationCount = nonNegativeInteger(
    source.pendingMutationCount,
    "tree debug snapshot pendingMutationCount",
  );
  if (typeof source.truncated !== "boolean") {
    throw new TypeError("Tree debug snapshot truncated must be boolean.");
  }
  const declaredNodeCount = nonNegativeInteger(
    source.nodeCount,
    "tree debug snapshot nodeCount",
  );
  const declaredElementCount = nonNegativeInteger(
    source.elementCount,
    "tree debug snapshot elementCount",
  );
  const declaredTextCount = nonNegativeInteger(
    source.textCount,
    "tree debug snapshot textCount",
  );
  const sentinelCount = nonNegativeInteger(
    source.sentinelCount,
    "tree debug snapshot sentinelCount",
  );
  const declaredOmittedChildCount = nonNegativeInteger(
    source.omittedChildCount,
    "tree debug snapshot omittedChildCount",
  );
  const declaredMaxDepth = nonNegativeInteger(
    source.maxDepth,
    "tree debug snapshot maxDepth",
  );

  const state: ParseState = {
    seenHandles: new Set(),
    elementCount: 0,
    textCount: 0,
    omittedChildCount: 0,
    maxDepth: 0,
  };
  const root = parseElementNode(
    source.root,
    0,
    state,
    "tree debug snapshot root",
  );
  const actualNodeCount = state.elementCount + state.textCount;
  if (declaredNodeCount !== actualNodeCount) {
    throw new TypeError(
      "Tree debug snapshot nodeCount does not match its retained tree.",
    );
  }
  if (declaredElementCount !== state.elementCount) {
    throw new TypeError(
      "Tree debug snapshot elementCount does not match its retained tree.",
    );
  }
  if (declaredTextCount !== state.textCount) {
    throw new TypeError(
      "Tree debug snapshot textCount does not match its retained tree.",
    );
  }
  if (declaredOmittedChildCount !== state.omittedChildCount) {
    throw new TypeError(
      "Tree debug snapshot omittedChildCount does not match its retained tree.",
    );
  }
  if (declaredMaxDepth !== state.maxDepth) {
    throw new TypeError(
      "Tree debug snapshot maxDepth does not match its retained tree.",
    );
  }
  if (state.omittedChildCount > 0 && !source.truncated) {
    throw new TypeError(
      "Tree debug snapshot truncation state is inconsistent.",
    );
  }

  return Object.freeze({
    schemaVersion: TREE_DEBUG_SNAPSHOT_SCHEMA_VERSION,
    kind: TREE_DEBUG_SNAPSHOT_KIND,
    capturedAt,
    platform: source.platform,
    surfaceId,
    committedSequence,
    pendingMutationCount,
    truncated: source.truncated,
    nodeCount: actualNodeCount,
    elementCount: state.elementCount,
    textCount: state.textCount,
    sentinelCount,
    omittedChildCount: state.omittedChildCount,
    maxDepth: state.maxDepth,
    root,
  });
}

/** Creates a validated, byte-bounded, deeply frozen UI tree snapshot. */
export function createTreeDebugSnapshot(
  input: CreateTreeDebugSnapshotInput,
): TreeDebugSnapshot {
  if (input === null || typeof input !== "object") {
    throw new TypeError("Tree debug snapshot input is required.");
  }
  const snapshot = parseTreeDebugSnapshot({
    schemaVersion: TREE_DEBUG_SNAPSHOT_SCHEMA_VERSION,
    kind: TREE_DEBUG_SNAPSHOT_KIND,
    capturedAt: input.capturedAt ?? new Date().toISOString(),
    platform: input.platform,
    surfaceId: input.surfaceId,
    committedSequence: input.committedSequence,
    pendingMutationCount: input.pendingMutationCount,
    truncated: input.truncated,
    nodeCount: input.nodeCount,
    elementCount: input.elementCount,
    textCount: input.textCount,
    sentinelCount: input.sentinelCount,
    omittedChildCount: input.omittedChildCount,
    maxDepth: input.maxDepth,
    root: input.root,
  });
  const json = JSON.stringify(snapshot);
  if (utf8ByteLength(json) > TREE_DEBUG_SNAPSHOT_MAX_SERIALIZED_BYTES) {
    throw new RangeError(
      `Tree debug snapshot exceeds ${String(TREE_DEBUG_SNAPSHOT_MAX_SERIALIZED_BYTES)} UTF-8 bytes.`,
    );
  }
  return snapshot;
}

/** Strictly validates and serializes a tree debug snapshot within its byte budget. */
export function serializeTreeDebugSnapshot(
  snapshot: TreeDebugSnapshot,
): string {
  const json = JSON.stringify(parseTreeDebugSnapshot(snapshot));
  if (utf8ByteLength(json) > TREE_DEBUG_SNAPSHOT_MAX_SERIALIZED_BYTES) {
    throw new RangeError(
      `Tree debug snapshot exceeds ${String(TREE_DEBUG_SNAPSHOT_MAX_SERIALIZED_BYTES)} UTF-8 bytes.`,
    );
  }
  return json;
}
