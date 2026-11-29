import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type NativeStyle,
} from "@solidnative-dev/core";
import {
  parseTreeDebugSnapshot,
  type CausalTimelineOperation,
  type CausalTimelineSnapshot,
  type TreeDebugNode,
  type TreeDebugSnapshot,
} from "@solidnative-dev/observability";
import {
  createComponent,
  createSignal,
  onCleanup,
  type Element as SolidElement,
} from "solid-js";

export const DEVELOPMENT_TREE_PANEL_DEFAULT_VISIBLE_NODES = 80;
export const DEVELOPMENT_TREE_PANEL_MAX_VISIBLE_NODES = 250;
export const DEVELOPMENT_TREE_PANEL_MAX_SEARCH_LENGTH = 128;
const MAX_VISUAL_INDENT_DEPTH = 10;
const INLINE_PROP_NAME_PREVIEW_LIMIT = 4;

export type DevelopmentTreeSnapshotProvider = () =>
  TreeDebugSnapshot | undefined;

export interface DevelopmentTreeNodeBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly pageX: number;
  readonly pageY: number;
}

export type DevelopmentTreeMeasureProvider = (
  handle: number,
) =>
  | DevelopmentTreeNodeBounds
  | undefined
  | Promise<DevelopmentTreeNodeBounds | undefined>;

export interface HighlightedTreeNodeState {
  readonly selectedHandle: number;
  readonly measuredHandle: number;
  readonly summary: string;
  readonly measuredSummary: string;
  readonly bounds: DevelopmentTreeNodeBounds;
}

export interface TreeInspectorEntry {
  readonly node: TreeDebugNode;
  readonly depth: number;
  readonly parentHandle: number | undefined;
  readonly childrenHandles: readonly number[];
  readonly prefix: string;
  readonly summary: string;
  readonly searchText: string;
}

export interface TreeInspectorIndex {
  readonly snapshot: TreeDebugSnapshot;
  readonly entries: readonly TreeInspectorEntry[];
  readonly byHandle: ReadonlyMap<number, TreeInspectorEntry>;
  readonly handlesByOwner: ReadonlyMap<string, readonly number[]>;
  readonly handlesByComputation: ReadonlyMap<string, readonly number[]>;
}

export interface TreeCausalCorrelation {
  readonly operationsByNodeHandle: ReadonlyMap<
    number,
    readonly CausalTimelineOperation[]
  >;
  readonly nodeHandlesByOperationId: ReadonlyMap<string, readonly number[]>;
}

export interface CapturedTreeSnapshotResult {
  readonly snapshot?: TreeDebugSnapshot;
  readonly failure?: string;
}

export interface DevelopmentTreePanelProps {
  readonly snapshotTree: DevelopmentTreeSnapshotProvider;
  /** Measures a mounted element node by handle to highlight its live screen bounds. */
  readonly measureTreeNode?: DevelopmentTreeMeasureProvider | undefined;
  readonly children: SolidElement;
  readonly initiallyOpen?: boolean;
  readonly maxVisibleNodes?: number;
  /** Lets a development root place multiple inspector badges without overlap. */
  readonly badgeBottom?: number;
}

const SHELL_STYLE: NativeStyle = Object.freeze({
  flex: 1,
  position: "relative",
});
const OVERLAY_SLOT_STYLE: NativeStyle = Object.freeze({
  position: "absolute",
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
});
const PANEL_STYLE: NativeStyle = Object.freeze({
  position: "absolute",
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  backgroundColor: "#071a18",
  paddingTop: 52,
  paddingRight: 16,
  paddingBottom: 24,
  paddingLeft: 16,
});
const HEADER_STYLE: NativeStyle = Object.freeze({
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
  marginBottom: 12,
});
const HEADER_ACTIONS_STYLE: NativeStyle = Object.freeze({
  flexDirection: "row",
  gap: 7,
});
const TITLE_STYLE: NativeStyle = Object.freeze({
  color: "#ecfdf5",
  fontSize: 23,
  fontWeight: "700",
});
const SUMMARY_STYLE: NativeStyle = Object.freeze({
  color: "#8fbab0",
  fontSize: 13,
  lineHeight: 18,
  marginBottom: 12,
});
const SEARCH_STYLE: NativeStyle = Object.freeze({
  backgroundColor: "#0d2925",
  borderColor: "#24564e",
  borderWidth: 1,
  borderRadius: 8,
  color: "#ecfdf5",
  fontSize: 14,
  marginBottom: 12,
  paddingTop: 9,
  paddingRight: 11,
  paddingBottom: 9,
  paddingLeft: 11,
});
const BUTTON_STYLE: NativeStyle = Object.freeze({
  backgroundColor: "#153c36",
  borderRadius: 7,
  paddingTop: 8,
  paddingRight: 10,
  paddingBottom: 8,
  paddingLeft: 10,
});
const BUTTON_TEXT_STYLE: NativeStyle = Object.freeze({
  color: "#d1fae5",
  fontSize: 12,
  fontWeight: "700",
});
const LIST_STYLE: NativeStyle = Object.freeze({
  flexGrow: 1,
  gap: 9,
  paddingBottom: 24,
});
const ROW_STYLE: NativeStyle = Object.freeze({
  backgroundColor: "#0d2925",
  borderColor: "#24564e",
  borderWidth: 1,
  borderRadius: 9,
  gap: 4,
  padding: 11,
});
const ROW_TITLE_STYLE: NativeStyle = Object.freeze({
  color: "#d1fae5",
  fontFamily: "monospace",
  fontSize: 13,
  fontWeight: "700",
});
const ROW_META_STYLE: NativeStyle = Object.freeze({
  color: "#8fbab0",
  fontSize: 12,
  lineHeight: 17,
});
const CAUSAL_TAG_STYLE: NativeStyle = Object.freeze({
  color: "#6ee7b7",
  fontFamily: "monospace",
  fontSize: 11,
  lineHeight: 16,
});
const SECTION_STYLE: NativeStyle = Object.freeze({
  gap: 8,
  marginTop: 8,
});
const SECTION_TITLE_STYLE: NativeStyle = Object.freeze({
  color: "#a7f3d0",
  fontSize: 13,
  fontWeight: "700",
  textTransform: "uppercase",
});
const DETAIL_CARD_STYLE: NativeStyle = Object.freeze({
  backgroundColor: "#102f2a",
  borderColor: "#2d6c60",
  borderWidth: 1,
  borderRadius: 9,
  gap: 5,
  padding: 12,
});
const EMPTY_STYLE: NativeStyle = Object.freeze({
  color: "#a7c7c0",
  fontSize: 15,
  paddingTop: 28,
  textAlign: "center",
});
const BADGE_BASE_STYLE: NativeStyle = Object.freeze({
  position: "absolute",
  right: 16,
  backgroundColor: "#0d3b34",
  borderColor: "#3c776c",
  borderWidth: 1,
  borderRadius: 18,
  paddingTop: 9,
  paddingRight: 14,
  paddingBottom: 9,
  paddingLeft: 14,
});
const BADGE_TEXT_STYLE: NativeStyle = Object.freeze({
  color: "#ecfdf5",
  fontSize: 13,
  fontWeight: "700",
});
const HIGHLIGHT_ACTION_STYLE: NativeStyle = Object.freeze({
  alignSelf: "flex-start",
  backgroundColor: "#047857",
  borderColor: "#34d399",
  borderWidth: 1,
  borderRadius: 8,
  marginTop: 6,
  paddingTop: 9,
  paddingRight: 12,
  paddingBottom: 9,
  paddingLeft: 12,
});
const HIGHLIGHT_ACTION_TEXT_STYLE: NativeStyle = Object.freeze({
  color: "#ecfdf5",
  fontSize: 13,
  fontWeight: "700",
});
const HIGHLIGHT_ERROR_STYLE: NativeStyle = Object.freeze({
  color: "#fca5a5",
  fontSize: 12,
  lineHeight: 17,
  marginTop: 4,
});
const HIGHLIGHT_BANNER_BASE_STYLE: NativeStyle = Object.freeze({
  position: "absolute",
  left: 16,
  right: 16,
  backgroundColor: "#071a18",
  borderColor: "#34d399",
  borderWidth: 1,
  borderRadius: 12,
  gap: 8,
  padding: 12,
});
const HIGHLIGHT_BANNER_ACTIONS_STYLE: NativeStyle = Object.freeze({
  flexDirection: "row",
  gap: 8,
});

function counted(count: number, singular: string, plural: string): string {
  return `${String(count)} ${count === 1 ? singular : plural}`;
}

export function optionalTreeSnapshotProvider(
  value: DevelopmentTreeSnapshotProvider | undefined,
  ownerName: string,
): DevelopmentTreeSnapshotProvider | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "function") {
    throw new TypeError(`${ownerName} snapshotTree must be a function.`);
  }
  return value;
}

export function optionalTreeMeasureProvider(
  value: DevelopmentTreeMeasureProvider | undefined,
  ownerName: string,
): DevelopmentTreeMeasureProvider | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "function") {
    throw new TypeError(`${ownerName} measureTreeNode must be a function.`);
  }
  return value;
}

function isValidTreeNodeBounds(
  value: unknown,
): value is DevelopmentTreeNodeBounds {
  if (value === null || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.x === "number" &&
    Number.isFinite(candidate.x) &&
    typeof candidate.y === "number" &&
    Number.isFinite(candidate.y) &&
    typeof candidate.width === "number" &&
    Number.isFinite(candidate.width) &&
    candidate.width >= 0 &&
    typeof candidate.height === "number" &&
    Number.isFinite(candidate.height) &&
    candidate.height >= 0 &&
    typeof candidate.pageX === "number" &&
    Number.isFinite(candidate.pageX) &&
    typeof candidate.pageY === "number" &&
    Number.isFinite(candidate.pageY)
  );
}

export async function resolveTreeHighlightBounds(
  provider: DevelopmentTreeMeasureProvider,
  handle: number,
): Promise<DevelopmentTreeNodeBounds | undefined> {
  try {
    const raw = await provider(handle);
    if (!isValidTreeNodeBounds(raw)) return undefined;
    return Object.freeze({
      x: raw.x,
      y: raw.y,
      width: raw.width,
      height: raw.height,
      pageX: raw.pageX,
      pageY: raw.pageY,
    });
  } catch {
    return undefined;
  }
}

function formatCoordinate(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function formatTreeNodeBounds(
  bounds: DevelopmentTreeNodeBounds,
): string {
  return `x=${formatCoordinate(bounds.pageX)}, y=${formatCoordinate(bounds.pageY)} · ${formatCoordinate(bounds.width)}×${formatCoordinate(bounds.height)}`;
}

export function TreeHighlightOverlay(props: {
  readonly highlight: HighlightedTreeNodeState;
  readonly onReturnToInspector: () => void;
  readonly onDismiss: () => void;
}): SolidElement {
  const { highlight } = props;
  const { bounds } = highlight;
  const label =
    highlight.selectedHandle === highlight.measuredHandle
      ? highlight.summary
      : `${highlight.summary} (via ${highlight.measuredSummary})`;
  const bannerPosition: NativeStyle =
    bounds.pageY < 190 ? { bottom: 84 } : { top: 68 };
  return createComponent(View, {
    collapsable: false,
    pointerEvents: "box-none",
    style: OVERLAY_SLOT_STYLE,
    testID: "solid-native-development-tree-highlight-overlay",
    get children() {
      return [
        createComponent(View, {
          collapsable: false,
          pointerEvents: "none",
          style: {
            position: "absolute",
            left: bounds.pageX,
            top: bounds.pageY,
            width: Math.max(bounds.width, 2),
            height: Math.max(bounds.height, 2),
            borderWidth: 2,
            borderColor: "#10b981",
            backgroundColor: "rgba(16, 185, 129, 0.18)",
            borderRadius: 4,
          },
          testID: "solid-native-development-tree-highlight-box",
        }),
        createComponent(View, {
          collapsable: false,
          style: { ...HIGHLIGHT_BANNER_BASE_STYLE, ...bannerPosition },
          testID: "solid-native-development-tree-highlight-banner",
          get children() {
            return [
              createComponent(Text, {
                style: ROW_TITLE_STYLE,
                children: `Highlight · ${label}`,
              }),
              createComponent(Text, {
                style: CAUSAL_TAG_STYLE,
                children: formatTreeNodeBounds(bounds),
              }),
              createComponent(View, {
                style: HIGHLIGHT_BANNER_ACTIONS_STYLE,
                get children() {
                  return [
                    createComponent(Pressable, {
                      accessibilityRole: "button",
                      accessibilityLabel: "Return to UI tree inspector",
                      onPress: props.onReturnToInspector,
                      style: BUTTON_STYLE,
                      children: createComponent(Text, {
                        style: BUTTON_TEXT_STYLE,
                        children: "Inspector",
                      }),
                    }),
                    createComponent(Pressable, {
                      accessibilityRole: "button",
                      accessibilityLabel: "Dismiss UI node highlight",
                      onPress: props.onDismiss,
                      style: BUTTON_STYLE,
                      children: createComponent(Text, {
                        style: BUTTON_TEXT_STYLE,
                        children: "Dismiss",
                      }),
                    }),
                  ];
                },
              }),
            ];
          },
        }),
      ];
    },
  });
}

export function requireTreeSnapshotProvider(
  value: DevelopmentTreeSnapshotProvider,
): DevelopmentTreeSnapshotProvider {
  if (typeof value !== "function") {
    throw new TypeError(
      "DevelopmentTreePanel requires a snapshotTree function.",
    );
  }
  return value;
}

export function captureValidatedTreeSnapshot(
  provider: DevelopmentTreeSnapshotProvider,
): CapturedTreeSnapshotResult {
  try {
    const raw = provider();
    if (raw === undefined) return {};
    return { snapshot: parseTreeDebugSnapshot(raw) };
  } catch {
    return { failure: "The UI tree snapshot could not be validated." };
  }
}

export function normalizedTreeSearch(value: string): string {
  return value
    .slice(0, DEVELOPMENT_TREE_PANEL_MAX_SEARCH_LENGTH)
    .trim()
    .toLowerCase();
}

export function formatTreeNodeSummary(node: TreeDebugNode): string {
  if (node.kind === "text") {
    return `#text #${String(node.handle)} (${counted(node.textLength, "char", "chars")})`;
  }
  const role = node.role === undefined ? "" : ` [${node.role}]`;
  return `<${node.component}> #${String(node.handle)}${role}`;
}

export function formatTreeNodeAccessibilityLabel(node: TreeDebugNode): string {
  if (node.kind === "text") {
    return `Inspect UI text node (#${String(node.handle)})`;
  }
  return `Inspect UI node ${node.component} (#${String(node.handle)})`;
}

export function formatTreeNodeMeta(
  node: TreeDebugNode,
  linkedOperationCount = 0,
): string {
  const parts: string[] = [];
  if (node.kind === "text") {
    parts.push(`length: ${counted(node.textLength, "char", "chars")}`);
  } else {
    if (node.propNames.length > 0) {
      const preview = node.propNames
        .slice(0, INLINE_PROP_NAME_PREVIEW_LIMIT)
        .join(", ");
      const remaining = node.propNames.length - INLINE_PROP_NAME_PREVIEW_LIMIT;
      parts.push(
        `props: ${preview}${remaining > 0 ? ` (+${String(remaining)})` : ""}`,
      );
    }
    if (node.eventNames.length > 0) {
      parts.push(`events: ${node.eventNames.join(", ")}`);
    }
    if (node.children.length > 0 || node.omittedChildCount !== undefined) {
      const omitted =
        node.omittedChildCount === undefined
          ? ""
          : ` (+${String(node.omittedChildCount)} omitted)`;
      parts.push(`children: ${String(node.children.length)}${omitted}`);
    }
    if (parts.length === 0) {
      parts.push("empty element");
    }
  }
  if (linkedOperationCount > 0) {
    parts.push(counted(linkedOperationCount, "linked op", "linked ops"));
  }
  return parts.join(" · ");
}

function formatTreeNodeCausalTags(node: TreeDebugNode): string | undefined {
  const parts: string[] = [];
  if (node.causalOwner !== undefined) {
    parts.push(`owner=${node.causalOwner}`);
  }
  if (node.causalComputation !== undefined) {
    parts.push(`computation=${node.causalComputation}`);
  }
  return parts.length === 0 ? undefined : parts.join(" · ");
}

export function treeSummaryText(snapshot: TreeDebugSnapshot): string {
  const sentinels =
    snapshot.sentinelCount === 0
      ? ""
      : `, ${String(snapshot.sentinelCount)} sentinels`;
  const truncated = snapshot.truncated ? " · truncated" : "";
  return `${snapshot.platform} · seq ${String(snapshot.committedSequence)} · ${counted(snapshot.nodeCount, "node", "nodes")} (${String(snapshot.elementCount)} elements, ${String(snapshot.textCount)} text${sentinels}) · depth ${String(snapshot.maxDepth)}${truncated}. Value-free snapshot.`;
}

function buildSearchText(node: TreeDebugNode): string {
  const tokens: string[] = [
    `#${String(node.handle)}`,
    String(node.handle),
    node.kind,
  ];
  if (node.kind === "text") {
    tokens.push("#text");
  } else {
    tokens.push(node.component);
    if (node.role !== undefined) tokens.push(node.role);
    for (const propName of node.propNames) tokens.push(propName);
    for (const eventName of node.eventNames) tokens.push(eventName);
  }
  if (node.causalOwner !== undefined) tokens.push(node.causalOwner);
  if (node.causalComputation !== undefined) tokens.push(node.causalComputation);
  return tokens.join(" ").toLowerCase();
}

function pushMapEntry<TKey, TValue>(
  map: Map<TKey, TValue[]>,
  key: TKey,
  value: TValue,
): void {
  const existing = map.get(key);
  if (existing === undefined) {
    map.set(key, [value]);
  } else if (!existing.includes(value)) {
    existing.push(value);
  }
}

export function indexTreeDebugSnapshot(
  snapshot: TreeDebugSnapshot,
): TreeInspectorIndex {
  const entries: TreeInspectorEntry[] = [];
  const byHandle = new Map<number, TreeInspectorEntry>();
  const handlesByOwner = new Map<string, number[]>();
  const handlesByComputation = new Map<string, number[]>();

  const visit = (
    node: TreeDebugNode,
    depth: number,
    parentHandle: number | undefined,
    ancestorPrefix: string,
    connector: string,
  ): void => {
    const visualPrefix =
      depth <= MAX_VISUAL_INDENT_DEPTH
        ? `${ancestorPrefix}${connector}`
        : `${ancestorPrefix}[d${String(depth)}] ${connector}`;
    const childrenHandles =
      node.kind === "element"
        ? Object.freeze(node.children.map((child) => child.handle))
        : Object.freeze([]);
    const entry: TreeInspectorEntry = Object.freeze({
      node,
      depth,
      parentHandle,
      childrenHandles,
      prefix: visualPrefix,
      summary: formatTreeNodeSummary(node),
      searchText: buildSearchText(node),
    });
    entries.push(entry);
    byHandle.set(node.handle, entry);
    if (node.causalOwner !== undefined) {
      pushMapEntry(handlesByOwner, node.causalOwner, node.handle);
    }
    if (node.causalComputation !== undefined) {
      pushMapEntry(handlesByComputation, node.causalComputation, node.handle);
    }
    if (node.kind === "element") {
      const nextAncestorPrefix =
        depth >= MAX_VISUAL_INDENT_DEPTH
          ? ancestorPrefix
          : connector === ""
            ? ""
            : `${ancestorPrefix}${connector === "├ " ? "│ " : "  "}`;
      const childCount = node.children.length;
      for (let index = 0; index < childCount; index += 1) {
        const child = node.children[index]!;
        const isLast = index === childCount - 1;
        visit(
          child,
          depth + 1,
          node.handle,
          nextAncestorPrefix,
          isLast ? "└ " : "├ ",
        );
      }
    }
  };

  visit(snapshot.root, 0, undefined, "", "");
  return Object.freeze({
    snapshot,
    entries: Object.freeze(entries),
    byHandle,
    handlesByOwner,
    handlesByComputation,
  });
}

export function correlateTreeWithCausalSnapshot(
  index: TreeInspectorIndex,
  timelineSnapshot: CausalTimelineSnapshot,
): TreeCausalCorrelation {
  const operationsByNodeHandle = new Map<number, CausalTimelineOperation[]>();
  const nodeHandlesByOperationId = new Map<string, number[]>();

  const link = (handle: number, operation: CausalTimelineOperation): void => {
    pushMapEntry(operationsByNodeHandle, handle, operation);
    pushMapEntry(nodeHandlesByOperationId, operation.operationId, handle);
  };

  for (const operation of timelineSnapshot.operations) {
    const rawTargetNode = operation.startAttributes["target.node"];
    if (
      typeof rawTargetNode === "number" &&
      Number.isSafeInteger(rawTargetNode) &&
      index.byHandle.has(rawTargetNode)
    ) {
      link(rawTargetNode, operation);
    }
    const rawOwnerName = operation.startAttributes["owner.name"];
    if (typeof rawOwnerName === "string") {
      const ownerHandles = index.handlesByOwner.get(rawOwnerName);
      if (ownerHandles !== undefined) {
        for (const handle of ownerHandles) {
          link(handle, operation);
        }
      }
    }
    const rawComputationName = operation.startAttributes["computation.name"];
    if (typeof rawComputationName === "string") {
      const computationHandles =
        index.handlesByComputation.get(rawComputationName);
      if (computationHandles !== undefined) {
        for (const handle of computationHandles) {
          link(handle, operation);
        }
      }
    }
  }

  return Object.freeze({
    operationsByNodeHandle,
    nodeHandlesByOperationId,
  });
}

export function TreeNodeRow(props: {
  readonly entry: TreeInspectorEntry;
  readonly linkedOperationCount?: number;
  readonly showPrefix?: boolean;
  readonly onSelect: () => void;
}): SolidElement {
  const causalTags = formatTreeNodeCausalTags(props.entry.node);
  return createComponent(Pressable, {
    accessibilityRole: "button",
    accessibilityLabel: formatTreeNodeAccessibilityLabel(props.entry.node),
    onPress: props.onSelect,
    style: ROW_STYLE,
    get children() {
      return [
        createComponent(Text, {
          style: ROW_TITLE_STYLE,
          children: `${props.showPrefix === false ? "" : props.entry.prefix}${props.entry.summary}`,
        }),
        createComponent(Text, {
          style: ROW_META_STYLE,
          children: formatTreeNodeMeta(
            props.entry.node,
            props.linkedOperationCount ?? 0,
          ),
        }),
        ...(causalTags === undefined
          ? []
          : [
              createComponent(Text, {
                style: CAUSAL_TAG_STYLE,
                children: causalTags,
              }),
            ]),
      ];
    },
  });
}

export function treeListContent(options: {
  readonly index: TreeInspectorIndex | undefined;
  readonly failure: string | undefined;
  readonly search: string;
  readonly maxVisibleNodes: number;
  readonly operationsByNodeHandle?:
    ReadonlyMap<number, readonly CausalTimelineOperation[]> | undefined;
  readonly onSelectNode: (handle: number) => void;
}): SolidElement | SolidElement[] {
  if (options.failure !== undefined) {
    return createComponent(Text, {
      style: EMPTY_STYLE,
      children: options.failure,
    });
  }
  if (options.index === undefined) {
    return createComponent(Text, {
      style: EMPTY_STYLE,
      children: "No UI tree snapshot captured.",
    });
  }
  const normalized = normalizedTreeSearch(options.search);
  const matching =
    normalized.length === 0
      ? options.index.entries
      : options.index.entries.filter((entry) =>
          entry.searchText.includes(normalized),
        );
  if (matching.length === 0) {
    return createComponent(Text, {
      style: EMPTY_STYLE,
      children: "No UI tree nodes match this filter.",
    });
  }
  const visible = matching.slice(0, options.maxVisibleNodes);
  const omitted = matching.length - visible.length;
  return [
    ...(normalized.length === 0
      ? []
      : [
          createComponent(Text, {
            style: SUMMARY_STYLE,
            children: `${counted(matching.length, "matching UI node", "matching UI nodes")}.`,
          }),
        ]),
    ...(omitted === 0
      ? []
      : [
          createComponent(Text, {
            style: SUMMARY_STYLE,
            children: `${counted(omitted, "additional node is", "additional nodes are")} hidden by the visible-row limit.`,
          }),
        ]),
    ...visible.map((entry) =>
      TreeNodeRow({
        entry,
        linkedOperationCount:
          options.operationsByNodeHandle?.get(entry.node.handle)?.length ?? 0,
        showPrefix: normalized.length === 0,
        onSelect: () => options.onSelectNode(entry.node.handle),
      }),
    ),
  ];
}

export function resolveTreeHighlightTarget(
  index: TreeInspectorIndex,
  entry: TreeInspectorEntry,
): TreeInspectorEntry | undefined {
  if (entry.node.kind === "element") return entry;
  if (entry.parentHandle === undefined) return undefined;
  const parent = index.byHandle.get(entry.parentHandle);
  return parent?.node.kind === "element" ? parent : undefined;
}

export function treeNodeDetailContent(options: {
  readonly index: TreeInspectorIndex;
  readonly entry: TreeInspectorEntry;
  readonly linkedOperations?: readonly CausalTimelineOperation[] | undefined;
  readonly highlightError?: string | undefined;
  readonly highlighting?: boolean | undefined;
  readonly onHighlightNode?:
    | ((entry: TreeInspectorEntry, target: TreeInspectorEntry) => void)
    | undefined;
  readonly onSelectNode: (handle: number) => void;
  readonly onSelectOperation?:
    ((operation: CausalTimelineOperation) => void) | undefined;
}): SolidElement[] {
  const { node } = options.entry;
  const highlightTarget = resolveTreeHighlightTarget(
    options.index,
    options.entry,
  );
  const parentEntry =
    options.entry.parentHandle === undefined
      ? undefined
      : options.index.byHandle.get(options.entry.parentHandle);
  const childEntries = options.entry.childrenHandles
    .map((handle) => options.index.byHandle.get(handle))
    .filter((child): child is TreeInspectorEntry => child !== undefined);
  const linkedOperations = options.linkedOperations ?? [];

  const detailLines: string[] = [
    `Handle: #${String(node.handle)} · Kind: ${node.kind} · Depth: ${String(options.entry.depth)}`,
  ];
  if (node.kind === "text") {
    detailLines.push(
      `Text length: ${counted(node.textLength, "char", "chars")} (content omitted)`,
    );
  } else {
    if (node.role !== undefined) {
      detailLines.push(`Accessibility role: ${node.role}`);
    }
    detailLines.push(
      `Props (${String(node.propNames.length)}): ${node.propNames.length === 0 ? "None" : node.propNames.join(", ")}`,
    );
    detailLines.push(
      `Events (${String(node.eventNames.length)}): ${node.eventNames.length === 0 ? "None" : node.eventNames.join(", ")}`,
    );
    const omittedSuffix =
      node.omittedChildCount === undefined
        ? ""
        : ` (${String(node.omittedChildCount)} omitted)`;
    detailLines.push(
      `Children: ${String(node.children.length)}${omittedSuffix}`,
    );
  }
  if (node.causalOwner !== undefined) {
    detailLines.push(`Causal owner: ${node.causalOwner}`);
  }
  if (node.causalComputation !== undefined) {
    detailLines.push(`Causal computation: ${node.causalComputation}`);
  }

  return [
    createComponent(Text, {
      style: SECTION_TITLE_STYLE,
      children: "Selected UI node",
    }),
    createComponent(View, {
      style: DETAIL_CARD_STYLE,
      get children() {
        return [
          createComponent(Text, {
            style: ROW_TITLE_STYLE,
            children: options.entry.summary,
          }),
          ...detailLines.map((line) =>
            createComponent(Text, {
              style: ROW_META_STYLE,
              children: line,
            }),
          ),
          ...(options.onHighlightNode === undefined ||
          highlightTarget === undefined
            ? []
            : [
                createComponent(Pressable, {
                  accessibilityRole: "button",
                  accessibilityLabel: "Highlight UI node on screen",
                  disabled: options.highlighting === true,
                  onPress: () =>
                    options.onHighlightNode!(options.entry, highlightTarget),
                  style: HIGHLIGHT_ACTION_STYLE,
                  children: createComponent(Text, {
                    style: HIGHLIGHT_ACTION_TEXT_STYLE,
                    children:
                      options.highlighting === true
                        ? "Measuring…"
                        : node.kind === "text"
                          ? "Highlight parent on screen"
                          : "Highlight on screen",
                  }),
                }),
              ]),
          ...(options.highlightError === undefined
            ? []
            : [
                createComponent(Text, {
                  style: HIGHLIGHT_ERROR_STYLE,
                  children: options.highlightError,
                }),
              ]),
        ];
      },
    }),
    ...(options.onSelectOperation === undefined
      ? []
      : [
          createComponent(View, {
            style: SECTION_STYLE,
            get children() {
              return [
                createComponent(Text, {
                  style: SECTION_TITLE_STYLE,
                  children: `Linked causal operations (${String(linkedOperations.length)})`,
                }),
                ...(linkedOperations.length === 0
                  ? [
                      createComponent(Text, {
                        style: ROW_META_STYLE,
                        children: "None retained in this snapshot.",
                      }),
                    ]
                  : linkedOperations.map((operation) =>
                      createComponent(Pressable, {
                        accessibilityRole: "button",
                        accessibilityLabel: `Inspect causal operation ${operation.name} (${operation.operationId})`,
                        onPress: () => options.onSelectOperation!(operation),
                        style: ROW_STYLE,
                        get children() {
                          const duration =
                            operation.duration === undefined
                              ? "running"
                              : `${operation.duration.toFixed(2)} ms`;
                          return [
                            createComponent(Text, {
                              style: ROW_TITLE_STYLE,
                              children: operation.name,
                            }),
                            createComponent(Text, {
                              style: ROW_META_STYLE,
                              children: `${operation.status ?? "active"} · ${duration}`,
                            }),
                            createComponent(Text, {
                              selectable: true,
                              style: CAUSAL_TAG_STYLE,
                              children: operation.operationId,
                            }),
                          ];
                        },
                      }),
                    )),
              ];
            },
          }),
        ]),
    ...(parentEntry === undefined
      ? []
      : [
          createComponent(View, {
            style: SECTION_STYLE,
            get children() {
              return [
                createComponent(Text, {
                  style: SECTION_TITLE_STYLE,
                  children: "Parent node",
                }),
                TreeNodeRow({
                  entry: parentEntry,
                  showPrefix: false,
                  onSelect: () => options.onSelectNode(parentEntry.node.handle),
                }),
              ];
            },
          }),
        ]),
    ...(childEntries.length === 0
      ? []
      : [
          createComponent(View, {
            style: SECTION_STYLE,
            get children() {
              return [
                createComponent(Text, {
                  style: SECTION_TITLE_STYLE,
                  children: `Child nodes (${String(childEntries.length)})`,
                }),
                ...childEntries.map((child) =>
                  TreeNodeRow({
                    entry: child,
                    showPrefix: false,
                    onSelect: () => options.onSelectNode(child.node.handle),
                  }),
                ),
              ];
            },
          }),
        ]),
  ];
}

/**
 * Adds a standalone, manually refreshed value-free live UI tree inspector.
 * Snapshots are captured before opening or on explicit Refresh so rendering
 * the inspector never feeds back into continuous tree updates.
 */
export function DevelopmentTreePanel(
  props: DevelopmentTreePanelProps,
): SolidElement {
  const snapshotTree = requireTreeSnapshotProvider(props.snapshotTree);
  const measureTreeNode = optionalTreeMeasureProvider(
    props.measureTreeNode,
    "DevelopmentTreePanel",
  );
  if (
    props.initiallyOpen !== undefined &&
    typeof props.initiallyOpen !== "boolean"
  ) {
    throw new TypeError(
      "DevelopmentTreePanel initiallyOpen must be a boolean.",
    );
  }
  const maxVisibleNodes =
    props.maxVisibleNodes ?? DEVELOPMENT_TREE_PANEL_DEFAULT_VISIBLE_NODES;
  if (
    !Number.isSafeInteger(maxVisibleNodes) ||
    maxVisibleNodes < 1 ||
    maxVisibleNodes > DEVELOPMENT_TREE_PANEL_MAX_VISIBLE_NODES
  ) {
    throw new TypeError(
      `DevelopmentTreePanel maxVisibleNodes must be a safe integer from 1 through ${String(DEVELOPMENT_TREE_PANEL_MAX_VISIBLE_NODES)}.`,
    );
  }
  const badgeBottom = props.badgeBottom ?? 68;
  if (!Number.isFinite(badgeBottom) || badgeBottom < 0 || badgeBottom > 512) {
    throw new TypeError(
      "DevelopmentTreePanel badgeBottom must be a finite number from 0 through 512.",
    );
  }

  const application = props.children;
  const initialCapture =
    props.initiallyOpen === true
      ? captureValidatedTreeSnapshot(snapshotTree)
      : {};
  const [open, setOpen] = createSignal(props.initiallyOpen === true, {
    ownedWrite: true,
  });
  const [treeSnapshot, setTreeSnapshot] = createSignal<
    TreeDebugSnapshot | undefined
  >(initialCapture.snapshot, { ownedWrite: true });
  const [treeFailure, setTreeFailure] = createSignal<string | undefined>(
    initialCapture.failure,
    { ownedWrite: true },
  );
  const [selectedHandle, setSelectedHandle] = createSignal<number | undefined>(
    undefined,
    { ownedWrite: true },
  );
  const [search, setSearch] = createSignal("", { ownedWrite: true });
  const [highlightedNode, setHighlightedNode] = createSignal<
    HighlightedTreeNodeState | undefined
  >(undefined, { ownedWrite: true });
  const [highlightError, setHighlightError] = createSignal<string | undefined>(
    undefined,
    { ownedWrite: true },
  );
  let retainedSearchInput: SolidElement | undefined;
  let retainedPanel: SolidElement | undefined;
  let highlightRequestId = 0;
  let highlighting = false;
  let disposed = false;
  onCleanup(() => {
    disposed = true;
    highlighting = false;
    highlightRequestId += 1;
  });

  const selectNode = (handle: number | undefined): void => {
    highlighting = false;
    highlightRequestId += 1;
    setHighlightError(undefined);
    setSelectedHandle(handle);
  };
  const refresh = (): void => {
    highlighting = false;
    highlightRequestId += 1;
    setHighlightError(undefined);
    const captured = captureValidatedTreeSnapshot(snapshotTree);
    setTreeSnapshot(captured.snapshot);
    setTreeFailure(captured.failure);
    const currentSelection = selectedHandle();
    if (currentSelection !== undefined) {
      const nextIndex =
        captured.snapshot === undefined
          ? undefined
          : indexTreeDebugSnapshot(captured.snapshot);
      if (
        nextIndex === undefined ||
        !nextIndex.byHandle.has(currentSelection)
      ) {
        setSelectedHandle(undefined);
      }
    }
  };
  const openPanel = (): void => {
    setHighlightedNode(undefined);
    refresh();
    setOpen(true);
  };
  const returnToInspector = (): void => {
    setHighlightedNode(undefined);
    setHighlightError(undefined);
    setOpen(true);
  };
  const dismissHighlight = (): void => {
    highlighting = false;
    highlightRequestId += 1;
    setHighlightedNode(undefined);
  };
  const closePanel = (): void => {
    highlighting = false;
    highlightRequestId += 1;
    setHighlightError(undefined);
    retainedPanel = undefined;
    retainedSearchInput = undefined;
    setOpen(false);
  };
  const highlightNode = (
    entry: TreeInspectorEntry,
    target: TreeInspectorEntry,
  ): void => {
    if (measureTreeNode === undefined || highlighting) return;
    highlighting = true;
    const requestId = ++highlightRequestId;
    setHighlightError(undefined);
    void resolveTreeHighlightBounds(measureTreeNode, target.node.handle).then(
      (bounds) => {
        if (disposed || requestId !== highlightRequestId) return;
        highlighting = false;
        if (bounds === undefined) {
          setHighlightError(
            `Node #${String(target.node.handle)} is no longer mounted or measurable. Refresh the UI tree.`,
          );
          return;
        }
        setHighlightedNode(
          Object.freeze({
            selectedHandle: entry.node.handle,
            measuredHandle: target.node.handle,
            summary: entry.summary,
            measuredSummary: target.summary,
            bounds,
          }),
        );
        retainedPanel = undefined;
        retainedSearchInput = undefined;
        setOpen(false);
      },
    );
  };

  const applicationContainer = createComponent(View, {
    style: SHELL_STYLE,
    get accessibilityElementsHidden() {
      return open();
    },
    get importantForAccessibility() {
      return open() ? "no-hide-descendants" : "auto";
    },
    get pointerEvents() {
      return open() ? "none" : "auto";
    },
    children: application,
  });
  const searchInput = (): SolidElement => {
    retainedSearchInput ??= createComponent(TextInput, {
      accessibilityLabel: "Filter UI tree nodes",
      autoCapitalize: "none",
      autoCorrect: false,
      maxLength: DEVELOPMENT_TREE_PANEL_MAX_SEARCH_LENGTH,
      placeholder:
        "Filter by component, #handle, role, prop, event, or causal name",
      placeholderTextColor: "#6f9d94",
      style: SEARCH_STYLE,
      get value() {
        return search();
      },
      onChangeText(value) {
        setSearch(value.slice(0, DEVELOPMENT_TREE_PANEL_MAX_SEARCH_LENGTH));
      },
    });
    return retainedSearchInput;
  };
  const badge = createComponent(Pressable, {
    accessibilityRole: "button",
    accessibilityLabel: "Open UI tree inspector",
    onPress: openPanel,
    style: { ...BADGE_BASE_STYLE, bottom: badgeBottom },
    testID: "solid-native-development-tree-badge",
    children: createComponent(Text, {
      style: BADGE_TEXT_STYLE,
      children: "UI Tree",
    }),
  });
  const panel = (): SolidElement => {
    retainedPanel ??= createComponent(View, {
      accessibilityViewIsModal: true,
      importantForAccessibility: "yes",
      style: PANEL_STYLE,
      testID: "solid-native-development-tree-panel",
      get children() {
        const snapshot = treeSnapshot();
        const failure = treeFailure();
        const index =
          snapshot === undefined ? undefined : indexTreeDebugSnapshot(snapshot);
        const selected = selectedHandle();
        const selectedEntry =
          selected === undefined || index === undefined
            ? undefined
            : index.byHandle.get(selected);
        return [
          createComponent(View, {
            style: HEADER_STYLE,
            get children() {
              return [
                createComponent(Text, {
                  accessibilityRole: "header",
                  style: TITLE_STYLE,
                  children: "UI tree",
                }),
                createComponent(View, {
                  style: HEADER_ACTIONS_STYLE,
                  get children() {
                    return [
                      ...(selectedEntry === undefined
                        ? []
                        : [
                            createComponent(Pressable, {
                              accessibilityRole: "button",
                              accessibilityLabel: "Back to UI tree",
                              onPress: () => selectNode(undefined),
                              style: BUTTON_STYLE,
                              children: createComponent(Text, {
                                style: BUTTON_TEXT_STYLE,
                                children: "Back",
                              }),
                            }),
                          ]),
                      createComponent(Pressable, {
                        accessibilityRole: "button",
                        accessibilityLabel: "Refresh UI tree",
                        onPress: refresh,
                        style: BUTTON_STYLE,
                        children: createComponent(Text, {
                          style: BUTTON_TEXT_STYLE,
                          children: "Refresh",
                        }),
                      }),
                      createComponent(Pressable, {
                        accessibilityRole: "button",
                        accessibilityLabel: "Close UI tree inspector",
                        onPress: closePanel,
                        style: BUTTON_STYLE,
                        children: createComponent(Text, {
                          style: BUTTON_TEXT_STYLE,
                          children: "Close",
                        }),
                      }),
                    ];
                  },
                }),
              ];
            },
          }),
          createComponent(Text, {
            style: SUMMARY_STYLE,
            children:
              snapshot === undefined
                ? "Manual value-free UI tree snapshots prevent self-observation."
                : treeSummaryText(snapshot),
          }),
          searchInput(),
          createComponent(ScrollView, {
            style: SHELL_STYLE,
            contentContainerStyle: LIST_STYLE,
            get children() {
              if (selectedEntry !== undefined && index !== undefined) {
                return treeNodeDetailContent({
                  index,
                  entry: selectedEntry,
                  highlightError: highlightError(),
                  onHighlightNode:
                    measureTreeNode === undefined ? undefined : highlightNode,
                  onSelectNode: (handle) => selectNode(handle),
                });
              }
              return treeListContent({
                index,
                failure,
                search: search(),
                maxVisibleNodes,
                onSelectNode: (handle) => selectNode(handle),
              });
            },
          }),
        ];
      },
    });
    return retainedPanel;
  };
  const highlightSlot = createComponent(View, {
    collapsable: false,
    style: OVERLAY_SLOT_STYLE,
    get accessibilityElementsHidden() {
      return open() || highlightedNode() === undefined;
    },
    get importantForAccessibility() {
      return !open() && highlightedNode() !== undefined
        ? "auto"
        : "no-hide-descendants";
    },
    get pointerEvents() {
      return !open() && highlightedNode() !== undefined ? "box-none" : "none";
    },
    get children() {
      const activeHighlight = open() ? undefined : highlightedNode();
      return activeHighlight === undefined
        ? undefined
        : TreeHighlightOverlay({
            highlight: activeHighlight,
            onReturnToInspector: returnToInspector,
            onDismiss: dismissHighlight,
          });
    },
  });
  const badgeSlot = createComponent(View, {
    style: OVERLAY_SLOT_STYLE,
    get accessibilityElementsHidden() {
      return open() || highlightedNode() !== undefined;
    },
    get importantForAccessibility() {
      return open() || highlightedNode() !== undefined
        ? "no-hide-descendants"
        : "auto";
    },
    get pointerEvents() {
      return open() || highlightedNode() !== undefined ? "none" : "box-none";
    },
    children: badge,
  });
  const panelSlot = createComponent(View, {
    style: OVERLAY_SLOT_STYLE,
    get accessibilityElementsHidden() {
      return !open();
    },
    get importantForAccessibility() {
      return open() ? "auto" : "no-hide-descendants";
    },
    get pointerEvents() {
      return open() ? "box-none" : "none";
    },
    get children() {
      return open() ? panel() : undefined;
    },
  });
  return createComponent(View, {
    style: SHELL_STYLE,
    children: [applicationContainer, badgeSlot, highlightSlot, panelSlot],
  });
}
