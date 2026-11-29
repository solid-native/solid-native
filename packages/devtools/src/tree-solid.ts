import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type NativeStyle,
} from "@solid-native/core";
import {
  parseTreeDebugSnapshot,
  type CausalTimelineOperation,
  type CausalTimelineSnapshot,
  type TreeDebugNode,
  type TreeDebugSnapshot,
} from "@solid-native/observability";
import {
  createComponent,
  createSignal,
  type Element as SolidElement,
} from "solid-js";

export const DEVELOPMENT_TREE_PANEL_DEFAULT_VISIBLE_NODES = 80;
export const DEVELOPMENT_TREE_PANEL_MAX_VISIBLE_NODES = 250;
export const DEVELOPMENT_TREE_PANEL_MAX_SEARCH_LENGTH = 128;
const MAX_VISUAL_INDENT_DEPTH = 10;
const INLINE_PROP_NAME_PREVIEW_LIMIT = 4;

export type DevelopmentTreeSnapshotProvider = () =>
  TreeDebugSnapshot | undefined;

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

export function treeNodeDetailContent(options: {
  readonly index: TreeInspectorIndex;
  readonly entry: TreeInspectorEntry;
  readonly linkedOperations?: readonly CausalTimelineOperation[] | undefined;
  readonly onSelectNode: (handle: number) => void;
  readonly onSelectOperation?:
    ((operation: CausalTimelineOperation) => void) | undefined;
}): SolidElement[] {
  const { node } = options.entry;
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
  let retainedSearchInput: SolidElement | undefined;
  let retainedPanel: SolidElement | undefined;

  const refresh = (): void => {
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
    refresh();
    setOpen(true);
  };
  const closePanel = (): void => {
    retainedPanel = undefined;
    retainedSearchInput = undefined;
    setOpen(false);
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
                              onPress: () => setSelectedHandle(undefined),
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
                  onSelectNode: (handle) => setSelectedHandle(handle),
                });
              }
              return treeListContent({
                index,
                failure,
                search: search(),
                maxVisibleNodes,
                onSelectNode: (handle) => setSelectedHandle(handle),
              });
            },
          }),
        ];
      },
    });
    return retainedPanel;
  };
  const badgeSlot = createComponent(View, {
    style: OVERLAY_SLOT_STYLE,
    get accessibilityElementsHidden() {
      return open();
    },
    get importantForAccessibility() {
      return open() ? "no-hide-descendants" : "auto";
    },
    get pointerEvents() {
      return open() ? "none" : "box-none";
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
    children: [applicationContainer, badgeSlot, panelSlot],
  });
}
