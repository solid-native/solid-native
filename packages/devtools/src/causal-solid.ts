import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type NativeStyle,
} from "@solidnative-dev/core";
import {
  correlateNativeSolidDiagnostics,
  createCausalDebugSnapshot,
  explainCausalTimelineSnapshot,
  groupCausalTimelineSnapshot,
  type CausalTimeline,
  type CausalTimelineExplanation,
  type CausalTimelineGroup,
  type CausalTimelineOperation,
  type CausalTimelineSnapshot,
  type NativeSolidDiagnosticsCorrelation,
  type SolidDiagnosticsDebugEnvelope,
  type TreeDebugSnapshot,
} from "@solidnative-dev/observability";
import {
  createComponent,
  createSignal,
  onCleanup,
  type Element as SolidElement,
} from "solid-js";

import type { DevelopmentSolidDiagnosticsController } from "./solid-diagnostics.js";
import {
  DEVELOPMENT_TREE_PANEL_DEFAULT_VISIBLE_NODES,
  DEVELOPMENT_TREE_PANEL_MAX_SEARCH_LENGTH,
  DEVELOPMENT_TREE_PANEL_MAX_VISIBLE_NODES,
  TreeHighlightOverlay,
  TreeNodeRow,
  captureValidatedTreeSnapshot,
  correlateTreeWithCausalSnapshot,
  indexTreeDebugSnapshot,
  optionalTreeMeasureProvider,
  optionalTreeSnapshotProvider,
  resolveTreeHighlightBounds,
  treeListContent,
  treeNodeDetailContent,
  treeSummaryText,
  type DevelopmentTreeMeasureProvider,
  type DevelopmentTreeSnapshotProvider,
  type HighlightedTreeNodeState,
  type TreeInspectorEntry,
} from "./tree-solid.js";

export const DEVELOPMENT_CAUSAL_PANEL_DEFAULT_VISIBLE_OPERATIONS = 40;
export const DEVELOPMENT_CAUSAL_PANEL_MAX_VISIBLE_OPERATIONS = 100;
export const DEVELOPMENT_CAUSAL_PANEL_MAX_SEARCH_LENGTH = 128;
export const DEVELOPMENT_CAUSAL_PANEL_GROUP_NAME_LIMIT = 6;

export interface DevelopmentCausalPanelProps {
  readonly timeline: CausalTimeline;
  /** Adds a manual Solid attribution capture to the causal inspector. */
  readonly solidDiagnostics?: DevelopmentSolidDiagnosticsController;
  /** Captures a bounded, value-free snapshot of the mounted UI tree on open/refresh. */
  readonly snapshotTree?: DevelopmentTreeSnapshotProvider | undefined;
  /** Measures a mounted element node by handle to highlight its live screen bounds. */
  readonly measureTreeNode?: DevelopmentTreeMeasureProvider | undefined;
  readonly children: SolidElement;
  readonly initiallyOpen?: boolean;
  readonly maxVisibleOperations?: number;
  readonly maxVisibleTreeNodes?: number;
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
const MODE_ACTIONS_STYLE: NativeStyle = Object.freeze({
  flexDirection: "row",
  flexWrap: "wrap",
  gap: 8,
  marginBottom: 12,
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
  fontSize: 14,
  fontWeight: "700",
});
const ROW_META_STYLE: NativeStyle = Object.freeze({
  color: "#8fbab0",
  fontSize: 12,
  lineHeight: 17,
});
const OPERATION_ID_STYLE: NativeStyle = Object.freeze({
  color: "#6ee7b7",
  fontFamily: "monospace",
  fontSize: 11,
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
const EMPTY_STYLE: NativeStyle = Object.freeze({
  color: "#a7c7c0",
  fontSize: 15,
  paddingTop: 28,
  textAlign: "center",
});
const DIAGNOSTICS_STYLE: NativeStyle = Object.freeze({
  backgroundColor: "#102f2a",
  borderColor: "#2d6c60",
  borderWidth: 1,
  borderRadius: 9,
  gap: 5,
  marginBottom: 12,
  padding: 11,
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

function requireCausalTimeline(value: CausalTimeline): CausalTimeline {
  if (
    value === null ||
    typeof value !== "object" ||
    typeof value.snapshot !== "function" ||
    typeof value.explain !== "function" ||
    typeof value.clear !== "function" ||
    typeof value.sink !== "function"
  ) {
    throw new TypeError(
      "DevelopmentCausalPanel requires a bounded causal timeline.",
    );
  }
  return value;
}

function optionalSolidDiagnosticsController(
  value: DevelopmentSolidDiagnosticsController | undefined,
): DevelopmentSolidDiagnosticsController | undefined {
  if (value === undefined) return undefined;
  if (
    value === null ||
    typeof value !== "object" ||
    typeof value.available !== "boolean" ||
    typeof value.active !== "boolean" ||
    typeof value.begin !== "function" ||
    typeof value.end !== "function" ||
    typeof value.dispose !== "function"
  ) {
    throw new TypeError(
      "DevelopmentCausalPanel solidDiagnostics must be a diagnostics controller.",
    );
  }
  return value.available ? value : undefined;
}

function operationStatus(operation: CausalTimelineOperation): string {
  if (operation.status === undefined) return "active";
  return operation.status;
}

function operationMeta(operation: CausalTimelineOperation): string {
  const duration =
    operation.duration === undefined
      ? "running"
      : `${operation.duration.toFixed(2)} ms`;
  const causes = `${String(operation.causes.length)} ${operation.causes.length === 1 ? "cause" : "causes"}`;
  return `${operationStatus(operation)} · ${duration} · ${causes}`;
}

function normalizedOperationSearch(value: string): string {
  return value
    .slice(0, DEVELOPMENT_CAUSAL_PANEL_MAX_SEARCH_LENGTH)
    .trim()
    .toLowerCase();
}

function operationMatchesSearch(
  operation: CausalTimelineOperation,
  search: string,
): boolean {
  if (search.length === 0) return true;
  return (
    operation.name.toLowerCase().includes(search) ||
    operation.operationId.toLowerCase().includes(search)
  );
}

function groupMatchesSearch(
  group: CausalTimelineGroup,
  search: string,
): boolean {
  return group.operations.some((operation) =>
    operationMatchesSearch(operation, search),
  );
}

function groupOperationNames(group: CausalTimelineGroup): string {
  const omitted = Math.max(
    0,
    group.operations.length - DEVELOPMENT_CAUSAL_PANEL_GROUP_NAME_LIMIT,
  );
  const names = group.operations
    .slice(-DEVELOPMENT_CAUSAL_PANEL_GROUP_NAME_LIMIT)
    .map((operation) => operation.name.replace(/^solid-native\./u, ""))
    .join(" → ");
  return omitted === 0 ? names : `+${String(omitted)} earlier · ${names}`;
}

function counted(count: number, singular: string, plural: string): string {
  return `${String(count)} ${count === 1 ? singular : plural}`;
}

function groupMeta(group: CausalTimelineGroup): string {
  const duration =
    group.duration === undefined
      ? "running"
      : `${group.duration.toFixed(2)} ms`;
  return `${counted(group.operations.length, "operation", "operations")} · ${String(group.activeOperationCount)} active · ${counted(group.errorOperationCount, "error", "errors")} · ${String(group.cancelledOperationCount)} cancelled · ${duration}`;
}

function TraceGroupRow(props: {
  readonly group: CausalTimelineGroup;
  readonly onSelect: () => void;
}): SolidElement {
  return createComponent(Pressable, {
    accessibilityRole: "button",
    accessibilityLabel: `Inspect causal trace group (${props.group.groupId})`,
    onPress: props.onSelect,
    style: ROW_STYLE,
    get children() {
      return [
        createComponent(Text, {
          style: ROW_TITLE_STYLE,
          children: groupOperationNames(props.group),
        }),
        createComponent(Text, {
          style: ROW_META_STYLE,
          children: groupMeta(props.group),
        }),
        createComponent(Text, {
          selectable: true,
          style: OPERATION_ID_STYLE,
          children: props.group.groupId,
        }),
      ];
    },
  });
}

function OperationRow(props: {
  readonly operation: CausalTimelineOperation;
  readonly onSelect?: () => void;
}): SolidElement {
  const content = () => [
    createComponent(Text, {
      style: ROW_TITLE_STYLE,
      children: props.operation.name,
    }),
    createComponent(Text, {
      style: ROW_META_STYLE,
      children: operationMeta(props.operation),
    }),
    createComponent(Text, {
      selectable: true,
      style: OPERATION_ID_STYLE,
      children: props.operation.operationId,
    }),
  ];
  if (props.onSelect === undefined) {
    return createComponent(View, { style: ROW_STYLE, children: content() });
  }
  return createComponent(Pressable, {
    accessibilityRole: "button",
    accessibilityLabel: `Inspect causal operation ${props.operation.name} (${props.operation.operationId})`,
    onPress: props.onSelect,
    style: ROW_STYLE,
    children: content(),
  });
}

function RelationSection(props: {
  readonly title: string;
  readonly operations: readonly CausalTimelineOperation[];
  readonly onSelect: (operation: CausalTimelineOperation) => void;
}): SolidElement {
  return createComponent(View, {
    style: SECTION_STYLE,
    get children() {
      return [
        createComponent(Text, {
          style: SECTION_TITLE_STYLE,
          children: `${props.title} (${String(props.operations.length)})`,
        }),
        ...(props.operations.length === 0
          ? [
              createComponent(Text, {
                style: ROW_META_STYLE,
                children: "None retained in this snapshot.",
              }),
            ]
          : props.operations.map((operation) =>
              OperationRow({
                operation,
                onSelect: () => props.onSelect(operation),
              }),
            )),
      ];
    },
  });
}

function explanationContent(
  explanation: CausalTimelineExplanation,
  onSelect: (operation: CausalTimelineOperation) => void,
  linkedTreeEntries: readonly TreeInspectorEntry[] = [],
  onSelectTreeNode?: (handle: number) => void,
): SolidElement[] {
  return [
    createComponent(Text, {
      style: SECTION_TITLE_STYLE,
      children: "Selected operation",
    }),
    OperationRow({ operation: explanation.target }),
    RelationSection({
      title: "Retained causes",
      operations: explanation.ancestors,
      onSelect,
    }),
    RelationSection({
      title: "Retained effects",
      operations: explanation.descendants,
      onSelect,
    }),
    ...(linkedTreeEntries.length === 0 || onSelectTreeNode === undefined
      ? []
      : [
          createComponent(View, {
            style: SECTION_STYLE,
            get children() {
              return [
                createComponent(Text, {
                  style: SECTION_TITLE_STYLE,
                  children: `Linked UI nodes (${String(linkedTreeEntries.length)})`,
                }),
                ...linkedTreeEntries.map((entry) =>
                  TreeNodeRow({
                    entry,
                    showPrefix: false,
                    onSelect: () => onSelectTreeNode(entry.node.handle),
                  }),
                ),
              ];
            },
          }),
        ]),
    ...(explanation.unresolvedCauseIds.length === 0
      ? []
      : [
          createComponent(Text, {
            style: SUMMARY_STYLE,
            children: `${String(explanation.unresolvedCauseIds.length)} cause IDs were evicted before this snapshot.`,
          }),
        ]),
  ];
}

function groupContent(
  group: CausalTimelineGroup,
  maxVisibleOperations: number,
  onSelect: (operation: CausalTimelineOperation) => void,
): SolidElement[] {
  const omitted = Math.max(0, group.operations.length - maxVisibleOperations);
  const visible = group.operations.slice(-maxVisibleOperations);
  return [
    createComponent(Text, {
      style: SECTION_TITLE_STYLE,
      children: "Selected trace group",
    }),
    createComponent(Text, {
      style: SUMMARY_STYLE,
      children: `${groupMeta(group)} · ${counted(group.entryOperationIds.length, "entry", "entries")} · ${counted(group.terminalOperationIds.length, "terminal", "terminals")} · ${counted(group.unresolvedCauseIds.length, "unresolved cause", "unresolved causes")}.`,
    }),
    ...(omitted === 0
      ? []
      : [
          createComponent(Text, {
            style: SUMMARY_STYLE,
            children: `${counted(omitted, "earlier operation is", "earlier operations are")} hidden by the visible-row limit.`,
          }),
        ]),
    ...visible.map((operation) =>
      OperationRow({
        operation,
        onSelect: () => onSelect(operation),
      }),
    ),
  ];
}

/**
 * Adds an on-device, manually refreshed causal graph inspector. Refresh is
 * explicit because rendering the inspector itself creates Fabric telemetry;
 * subscribing the view to its own timeline would form a feedback loop.
 */
export function DevelopmentCausalPanel(
  props: DevelopmentCausalPanelProps,
): SolidElement {
  const timeline = requireCausalTimeline(props.timeline);
  const solidDiagnostics = optionalSolidDiagnosticsController(
    props.solidDiagnostics,
  );
  const snapshotTree = optionalTreeSnapshotProvider(
    props.snapshotTree,
    "DevelopmentCausalPanel",
  );
  const measureTreeNode = optionalTreeMeasureProvider(
    props.measureTreeNode,
    "DevelopmentCausalPanel",
  );
  if (
    props.initiallyOpen !== undefined &&
    typeof props.initiallyOpen !== "boolean"
  ) {
    throw new TypeError(
      "DevelopmentCausalPanel initiallyOpen must be a boolean.",
    );
  }
  const maxVisibleOperations =
    props.maxVisibleOperations ??
    DEVELOPMENT_CAUSAL_PANEL_DEFAULT_VISIBLE_OPERATIONS;
  if (
    !Number.isSafeInteger(maxVisibleOperations) ||
    maxVisibleOperations < 1 ||
    maxVisibleOperations > DEVELOPMENT_CAUSAL_PANEL_MAX_VISIBLE_OPERATIONS
  ) {
    throw new TypeError(
      `DevelopmentCausalPanel maxVisibleOperations must be a safe integer from 1 through ${String(DEVELOPMENT_CAUSAL_PANEL_MAX_VISIBLE_OPERATIONS)}.`,
    );
  }
  const maxVisibleTreeNodes =
    props.maxVisibleTreeNodes ?? DEVELOPMENT_TREE_PANEL_DEFAULT_VISIBLE_NODES;
  if (
    !Number.isSafeInteger(maxVisibleTreeNodes) ||
    maxVisibleTreeNodes < 1 ||
    maxVisibleTreeNodes > DEVELOPMENT_TREE_PANEL_MAX_VISIBLE_NODES
  ) {
    throw new TypeError(
      `DevelopmentCausalPanel maxVisibleTreeNodes must be a safe integer from 1 through ${String(DEVELOPMENT_TREE_PANEL_MAX_VISIBLE_NODES)}.`,
    );
  }
  const badgeBottom = props.badgeBottom ?? 68;
  if (!Number.isFinite(badgeBottom) || badgeBottom < 0 || badgeBottom > 512) {
    throw new TypeError(
      "DevelopmentCausalPanel badgeBottom must be a finite number from 0 through 512.",
    );
  }

  const application = props.children;
  const initialTreeCapture =
    props.initiallyOpen === true && snapshotTree !== undefined
      ? captureValidatedTreeSnapshot(snapshotTree)
      : {};
  const [open, setOpen] = createSignal(props.initiallyOpen === true, {
    ownedWrite: true,
  });
  const [snapshot, setSnapshot] = createSignal<CausalTimelineSnapshot>(
    timeline.snapshot(),
    { ownedWrite: true },
  );
  const [treeSnapshot, setTreeSnapshot] = createSignal<
    TreeDebugSnapshot | undefined
  >(initialTreeCapture.snapshot, { ownedWrite: true });
  const [treeFailure, setTreeFailure] = createSignal<string | undefined>(
    initialTreeCapture.failure,
    { ownedWrite: true },
  );
  const [selectedOperationId, setSelectedOperationId] = createSignal<
    CausalTimelineOperation["operationId"] | undefined
  >(undefined, { ownedWrite: true });
  const [selectedGroupId, setSelectedGroupId] = createSignal<
    CausalTimelineGroup["groupId"] | undefined
  >(undefined, { ownedWrite: true });
  const [selectedTreeNodeHandle, setSelectedTreeNodeHandle] = createSignal<
    number | undefined
  >(undefined, { ownedWrite: true });
  const [viewMode, setViewMode] = createSignal<
    "operations" | "groups" | "tree"
  >("operations", { ownedWrite: true });
  const [search, setSearch] = createSignal("", { ownedWrite: true });
  const [treeSearch, setTreeSearch] = createSignal("", { ownedWrite: true });
  const [capturingSolidDiagnostics, setCapturingSolidDiagnostics] =
    createSignal(false, { ownedWrite: true });
  const [solidDiagnosticsEnvelope, setSolidDiagnosticsEnvelope] = createSignal<
    SolidDiagnosticsDebugEnvelope | undefined
  >(undefined, { ownedWrite: true });
  const [solidDiagnosticsCorrelation, setSolidDiagnosticsCorrelation] =
    createSignal<NativeSolidDiagnosticsCorrelation | undefined>(undefined, {
      ownedWrite: true,
    });
  const [solidDiagnosticsFailure, setSolidDiagnosticsFailure] = createSignal<
    string | undefined
  >(undefined, { ownedWrite: true });
  const [highlightedTreeNode, setHighlightedTreeNode] = createSignal<
    HighlightedTreeNodeState | undefined
  >(undefined, { ownedWrite: true });
  const [treeHighlightError, setTreeHighlightError] = createSignal<
    string | undefined
  >(undefined, { ownedWrite: true });
  let panelOwnsSolidDiagnostics = false;
  let retainedSearchInput: SolidElement | undefined;
  let retainedTreeSearchInput: SolidElement | undefined;
  let retainedPanel: SolidElement | undefined;
  let highlightRequestId = 0;
  let highlightingTreeNode = false;
  let disposed = false;
  const switchViewMode = (nextMode: "operations" | "groups" | "tree"): void => {
    const previousMode = viewMode();
    if (previousMode === "tree" && nextMode !== "tree") {
      retainedTreeSearchInput = undefined;
      highlightingTreeNode = false;
      highlightRequestId += 1;
      setTreeHighlightError(undefined);
    } else if (previousMode !== "tree" && nextMode === "tree") {
      retainedSearchInput = undefined;
    }
    setViewMode(nextMode);
  };
  const selectTreeNodeHandle = (handle: number | undefined): void => {
    highlightingTreeNode = false;
    highlightRequestId += 1;
    setTreeHighlightError(undefined);
    setSelectedTreeNodeHandle(handle);
  };
  const inspectTreeNode = (handle: number): void => {
    switchViewMode("tree");
    setSelectedOperationId(undefined);
    setSelectedGroupId(undefined);
    selectTreeNodeHandle(handle);
  };
  const inspectCausalOperation = (operation: CausalTimelineOperation): void => {
    switchViewMode("operations");
    selectTreeNodeHandle(undefined);
    setSelectedGroupId(undefined);
    setSelectedOperationId(operation.operationId);
  };
  const refreshTree = (): void => {
    if (snapshotTree === undefined) return;
    highlightingTreeNode = false;
    highlightRequestId += 1;
    setTreeHighlightError(undefined);
    const captured = captureValidatedTreeSnapshot(snapshotTree);
    setTreeSnapshot(captured.snapshot);
    setTreeFailure(captured.failure);
    const currentHandle = selectedTreeNodeHandle();
    if (currentHandle !== undefined) {
      const nextIndex =
        captured.snapshot === undefined
          ? undefined
          : indexTreeDebugSnapshot(captured.snapshot);
      if (nextIndex === undefined || !nextIndex.byHandle.has(currentHandle)) {
        setSelectedTreeNodeHandle(undefined);
      }
    }
  };
  const updateSnapshot = (
    next: CausalTimelineSnapshot,
    diagnostics:
      | SolidDiagnosticsDebugEnvelope
      | null
      | undefined = solidDiagnosticsEnvelope(),
  ): void => {
    setSnapshot(next);
    if (diagnostics === undefined || diagnostics === null) return;
    try {
      setSolidDiagnosticsCorrelation(
        correlateNativeSolidDiagnostics(
          diagnostics,
          createCausalDebugSnapshot(next),
        ),
      );
      setSolidDiagnosticsFailure(undefined);
    } catch {
      setSolidDiagnosticsCorrelation(undefined);
      setSolidDiagnosticsFailure(
        "The Solid/native correlation could not be validated.",
      );
    }
  };
  const refresh = (): void => {
    const next = timeline.snapshot();
    updateSnapshot(next);
    refreshTree();
    const selected = selectedOperationId();
    if (
      selected !== undefined &&
      !next.operations.some((operation) => operation.operationId === selected)
    ) {
      setSelectedOperationId(undefined);
    }
    const selectedGroup = selectedGroupId();
    if (
      selectedGroup !== undefined &&
      !groupCausalTimelineSnapshot(next).some(
        (group) => group.groupId === selectedGroup,
      )
    ) {
      setSelectedGroupId(undefined);
    }
  };
  const openPanel = (): void => {
    setHighlightedTreeNode(undefined);
    refresh();
    setOpen(true);
  };
  const returnToInspectorFromHighlight = (): void => {
    setHighlightedTreeNode(undefined);
    setTreeHighlightError(undefined);
    setOpen(true);
  };
  const dismissTreeHighlight = (): void => {
    highlightingTreeNode = false;
    highlightRequestId += 1;
    setHighlightedTreeNode(undefined);
  };
  const closePanel = (): void => {
    highlightingTreeNode = false;
    highlightRequestId += 1;
    setTreeHighlightError(undefined);
    retainedPanel = undefined;
    retainedSearchInput = undefined;
    retainedTreeSearchInput = undefined;
    setOpen(false);
  };
  const highlightTreeNode = (
    entry: TreeInspectorEntry,
    target: TreeInspectorEntry,
  ): void => {
    if (measureTreeNode === undefined || highlightingTreeNode) return;
    highlightingTreeNode = true;
    const requestId = ++highlightRequestId;
    setTreeHighlightError(undefined);
    void resolveTreeHighlightBounds(measureTreeNode, target.node.handle).then(
      (bounds) => {
        if (disposed || requestId !== highlightRequestId) return;
        highlightingTreeNode = false;
        if (bounds === undefined) {
          setTreeHighlightError(
            `Node #${String(target.node.handle)} is no longer mounted or measurable. Refresh the UI tree.`,
          );
          return;
        }
        setHighlightedTreeNode(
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
        retainedTreeSearchInput = undefined;
        setOpen(false);
      },
    );
  };
  const clear = (): void => {
    timeline.clear();
    setSolidDiagnosticsEnvelope(undefined);
    setSolidDiagnosticsCorrelation(undefined);
    setSolidDiagnosticsFailure(undefined);
    setSelectedOperationId(undefined);
    setSelectedGroupId(undefined);
    setSearch("");
    updateSnapshot(timeline.snapshot(), null);
  };
  const startSolidDiagnosticsCapture = (): void => {
    if (solidDiagnostics === undefined) return;
    if (solidDiagnostics.active) {
      setSolidDiagnosticsFailure(
        "Another Solid diagnostics capture is already active.",
      );
      return;
    }
    try {
      solidDiagnostics.begin();
      panelOwnsSolidDiagnostics = true;
      setSolidDiagnosticsEnvelope(undefined);
      setSolidDiagnosticsCorrelation(undefined);
      setSolidDiagnosticsFailure(undefined);
      setCapturingSolidDiagnostics(true);
      closePanel();
    } catch {
      panelOwnsSolidDiagnostics = false;
      setSolidDiagnosticsFailure(
        "The Solid diagnostics capture could not be started.",
      );
    }
  };
  const stopSolidDiagnosticsCapture = (): void => {
    if (solidDiagnostics === undefined || !panelOwnsSolidDiagnostics) return;
    try {
      const diagnostics = solidDiagnostics.end();
      panelOwnsSolidDiagnostics = false;
      setSolidDiagnosticsEnvelope(diagnostics);
      setCapturingSolidDiagnostics(false);
      updateSnapshot(timeline.snapshot(), diagnostics);
      refreshTree();
    } catch {
      try {
        solidDiagnostics.dispose();
      } catch {
        // Development instrumentation must not destabilize the application.
      }
      panelOwnsSolidDiagnostics = false;
      setCapturingSolidDiagnostics(false);
      setSolidDiagnosticsEnvelope(undefined);
      setSolidDiagnosticsCorrelation(undefined);
      setSolidDiagnosticsFailure(
        "The Solid diagnostics capture could not be completed.",
      );
      refreshTree();
    }
    setOpen(true);
  };
  onCleanup(() => {
    disposed = true;
    highlightRequestId += 1;
    if (!panelOwnsSolidDiagnostics || solidDiagnostics === undefined) return;
    panelOwnsSolidDiagnostics = false;
    try {
      solidDiagnostics.dispose();
    } catch {
      // Development instrumentation must not destabilize the application.
    }
  });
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
      accessibilityLabel: "Filter causal operations",
      autoCapitalize: "none",
      autoCorrect: false,
      maxLength: DEVELOPMENT_CAUSAL_PANEL_MAX_SEARCH_LENGTH,
      placeholder: "Filter by operation name or ID",
      placeholderTextColor: "#6f9d94",
      style: SEARCH_STYLE,
      get value() {
        return search();
      },
      onChangeText(value) {
        setSearch(value.slice(0, DEVELOPMENT_CAUSAL_PANEL_MAX_SEARCH_LENGTH));
      },
    });
    return retainedSearchInput;
  };
  const treeSearchInput = (): SolidElement => {
    retainedTreeSearchInput ??= createComponent(TextInput, {
      accessibilityLabel: "Filter UI tree nodes",
      autoCapitalize: "none",
      autoCorrect: false,
      maxLength: DEVELOPMENT_TREE_PANEL_MAX_SEARCH_LENGTH,
      placeholder:
        "Filter by component, #handle, role, prop, event, or causal name",
      placeholderTextColor: "#6f9d94",
      style: SEARCH_STYLE,
      get value() {
        return treeSearch();
      },
      onChangeText(value) {
        setTreeSearch(value.slice(0, DEVELOPMENT_TREE_PANEL_MAX_SEARCH_LENGTH));
      },
    });
    return retainedTreeSearchInput;
  };
  const badge = createComponent(Pressable, {
    accessibilityRole: "button",
    get accessibilityLabel() {
      return capturingSolidDiagnostics()
        ? "Stop Solid diagnostics capture"
        : "Open causal trace inspector";
    },
    get onPress() {
      return capturingSolidDiagnostics()
        ? stopSolidDiagnosticsCapture
        : openPanel;
    },
    style: { ...BADGE_BASE_STYLE, bottom: badgeBottom },
    testID: "solid-native-development-causal-badge",
    children: createComponent(Text, {
      style: BADGE_TEXT_STYLE,
      get children() {
        return capturingSolidDiagnostics() ? "Stop Solid" : "Trace";
      },
    }),
  });
  const panel = (): SolidElement => {
    retainedPanel ??= createComponent(View, {
      accessibilityViewIsModal: true,
      importantForAccessibility: "yes",
      style: PANEL_STYLE,
      testID: "solid-native-development-causal-panel",
      get children() {
        const mode = viewMode();
        const retained = snapshot();
        const currentTree = treeSnapshot();
        const currentTreeFailure = treeFailure();
        const treeIndex =
          currentTree === undefined
            ? undefined
            : indexTreeDebugSnapshot(currentTree);
        const treeCorrelation =
          treeIndex === undefined
            ? undefined
            : correlateTreeWithCausalSnapshot(treeIndex, retained);
        const diagnosticsCorrelation = solidDiagnosticsCorrelation();
        const diagnosticsFailure = solidDiagnosticsFailure();
        const selected = selectedOperationId();
        const groups = groupCausalTimelineSnapshot(retained);
        const selectedGroup = groups.find(
          (group) => group.groupId === selectedGroupId(),
        );
        const explanation =
          mode === "tree" || selected === undefined
            ? undefined
            : explainCausalTimelineSnapshot(retained, selected);
        const selectedTreeEntry =
          mode === "tree" &&
          selectedTreeNodeHandle() !== undefined &&
          treeIndex !== undefined
            ? treeIndex.byHandle.get(selectedTreeNodeHandle()!)
            : undefined;
        const normalizedSearch = normalizedOperationSearch(search());
        const matchingOperations = retained.operations.filter((operation) =>
          operationMatchesSearch(operation, normalizedSearch),
        );
        const visible = matchingOperations
          .slice(Math.max(0, matchingOperations.length - maxVisibleOperations))
          .reverse();
        const matchingGroups = groups.filter((group) =>
          groupMatchesSearch(group, normalizedSearch),
        );
        const visibleGroups = matchingGroups
          .slice(Math.max(0, matchingGroups.length - maxVisibleOperations))
          .reverse();
        const isDrilledIn =
          explanation !== undefined ||
          selectedGroup !== undefined ||
          selectedTreeEntry !== undefined;
        return [
          createComponent(View, {
            style: HEADER_STYLE,
            get children() {
              return [
                createComponent(Text, {
                  accessibilityRole: "header",
                  style: TITLE_STYLE,
                  children: "Causal trace",
                }),
                createComponent(View, {
                  style: HEADER_ACTIONS_STYLE,
                  get children() {
                    return [
                      ...(!isDrilledIn
                        ? []
                        : [
                            createComponent(Pressable, {
                              accessibilityRole: "button",
                              accessibilityLabel:
                                selectedTreeEntry !== undefined
                                  ? "Back to UI tree"
                                  : explanation !== undefined
                                    ? selectedGroup === undefined
                                      ? "Back to causal operations"
                                      : "Back to causal trace group"
                                    : "Back to causal trace groups",
                              onPress: () => {
                                if (selectedTreeEntry !== undefined) {
                                  selectTreeNodeHandle(undefined);
                                } else if (explanation !== undefined) {
                                  setSelectedOperationId(undefined);
                                } else {
                                  setSelectedGroupId(undefined);
                                }
                              },
                              style: BUTTON_STYLE,
                              children: createComponent(Text, {
                                style: BUTTON_TEXT_STYLE,
                                children: "Back",
                              }),
                            }),
                          ]),
                      ...(solidDiagnostics === undefined || isDrilledIn
                        ? []
                        : [
                            createComponent(Pressable, {
                              accessibilityRole: "button",
                              accessibilityLabel:
                                "Start Solid diagnostics capture",
                              onPress: startSolidDiagnosticsCapture,
                              style: BUTTON_STYLE,
                              children: createComponent(Text, {
                                style: BUTTON_TEXT_STYLE,
                                children: "Capture Solid",
                              }),
                            }),
                          ]),
                      createComponent(Pressable, {
                        accessibilityRole: "button",
                        accessibilityLabel: "Refresh causal trace",
                        onPress: refresh,
                        style: BUTTON_STYLE,
                        children: createComponent(Text, {
                          style: BUTTON_TEXT_STYLE,
                          children: "Refresh",
                        }),
                      }),
                      createComponent(Pressable, {
                        accessibilityRole: "button",
                        accessibilityLabel: "Close causal trace inspector",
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
              mode === "tree"
                ? currentTree === undefined
                  ? "Manual value-free UI tree snapshots prevent self-observation."
                  : treeSummaryText(currentTree)
                : `${String(retained.operations.length)} retained · ${String(retained.activeOperationCount)} active${retained.evictedOperationCount === 0 ? "" : ` · ${String(retained.evictedOperationCount)} evicted`}${retained.discardedRecordCount === 0 ? "" : ` · ${String(retained.discardedRecordCount)} discarded`}. Manual snapshots prevent self-observation.`,
          }),
          ...(mode === "tree" || diagnosticsFailure === undefined
            ? []
            : [
                createComponent(View, {
                  style: DIAGNOSTICS_STYLE,
                  children: createComponent(Text, {
                    style: ROW_META_STYLE,
                    children: diagnosticsFailure,
                  }),
                }),
              ]),
          ...(mode === "tree" || diagnosticsCorrelation === undefined
            ? []
            : [
                createComponent(View, {
                  style: DIAGNOSTICS_STYLE,
                  get children() {
                    return [
                      createComponent(Text, {
                        style: SECTION_TITLE_STYLE,
                        children: "Solid → native correlation",
                      }),
                      createComponent(Text, {
                        style: ROW_META_STYLE,
                        children: `${String(diagnosticsCorrelation.rerunCount)} reruns · ${String(diagnosticsCorrelation.correlatedOutputCount)} correlated outputs · ${String(diagnosticsCorrelation.completeOutputCount)} complete native frame outputs · exact per-rerun join: no`,
                      }),
                      ...diagnosticsCorrelation.outputs.map((output) =>
                        createComponent(Text, {
                          style: ROW_META_STYLE,
                          children: `${output.name} · ${String(output.rerunCount)} reruns · ${String(output.nativeFrameOperationIds.length)} frames`,
                        }),
                      ),
                    ];
                  },
                }),
              ]),
          mode === "tree" ? treeSearchInput() : searchInput(),
          ...(!isDrilledIn
            ? [
                createComponent(View, {
                  style: MODE_ACTIONS_STYLE,
                  get children() {
                    if (mode === "tree") {
                      return [
                        createComponent(Pressable, {
                          accessibilityRole: "button",
                          accessibilityLabel: "Show causal operations",
                          onPress: () => switchViewMode("operations"),
                          style: BUTTON_STYLE,
                          children: createComponent(Text, {
                            style: BUTTON_TEXT_STYLE,
                            children: "Operations",
                          }),
                        }),
                        createComponent(Pressable, {
                          accessibilityRole: "button",
                          accessibilityLabel: "Group causal operations",
                          onPress: () => switchViewMode("groups"),
                          style: BUTTON_STYLE,
                          children: createComponent(Text, {
                            style: BUTTON_TEXT_STYLE,
                            children: "Groups",
                          }),
                        }),
                      ];
                    }
                    return [
                      createComponent(Pressable, {
                        accessibilityRole: "button",
                        accessibilityLabel:
                          mode === "groups"
                            ? "Show causal operations"
                            : "Group causal operations",
                        onPress: () =>
                          switchViewMode(
                            mode === "groups" ? "operations" : "groups",
                          ),
                        style: BUTTON_STYLE,
                        children: createComponent(Text, {
                          style: BUTTON_TEXT_STYLE,
                          children:
                            mode === "groups"
                              ? "Show individual operations"
                              : "Group connected operations",
                        }),
                      }),
                      ...(snapshotTree === undefined
                        ? []
                        : [
                            createComponent(Pressable, {
                              accessibilityRole: "button",
                              accessibilityLabel: "Inspect UI tree",
                              onPress: () => {
                                switchViewMode("tree");
                                setSelectedTreeNodeHandle(undefined);
                              },
                              style: BUTTON_STYLE,
                              children: createComponent(Text, {
                                style: BUTTON_TEXT_STYLE,
                                children: "UI tree",
                              }),
                            }),
                          ]),
                    ];
                  },
                }),
              ]
            : []),
          createComponent(ScrollView, {
            style: SHELL_STYLE,
            contentContainerStyle: LIST_STYLE,
            get children() {
              if (mode === "tree") {
                if (
                  selectedTreeEntry !== undefined &&
                  treeIndex !== undefined
                ) {
                  return treeNodeDetailContent({
                    index: treeIndex,
                    entry: selectedTreeEntry,
                    linkedOperations:
                      treeCorrelation?.operationsByNodeHandle.get(
                        selectedTreeEntry.node.handle,
                      ) ?? [],
                    highlightError: treeHighlightError(),
                    onHighlightNode:
                      measureTreeNode === undefined
                        ? undefined
                        : highlightTreeNode,
                    onSelectNode: (handle) => selectTreeNodeHandle(handle),
                    onSelectOperation: inspectCausalOperation,
                  });
                }
                return treeListContent({
                  index: treeIndex,
                  failure: currentTreeFailure,
                  search: treeSearch(),
                  maxVisibleNodes: maxVisibleTreeNodes,
                  operationsByNodeHandle:
                    treeCorrelation?.operationsByNodeHandle,
                  onSelectNode: (handle) => selectTreeNodeHandle(handle),
                });
              }
              if (explanation !== undefined) {
                const linkedHandles =
                  treeCorrelation?.nodeHandlesByOperationId.get(
                    explanation.target.operationId,
                  ) ?? [];
                const linkedTreeEntries =
                  treeIndex === undefined
                    ? []
                    : linkedHandles
                        .map((handle) => treeIndex.byHandle.get(handle))
                        .filter(
                          (entry): entry is TreeInspectorEntry =>
                            entry !== undefined,
                        );
                return explanationContent(
                  explanation,
                  (operation) => setSelectedOperationId(operation.operationId),
                  linkedTreeEntries,
                  snapshotTree === undefined ? undefined : inspectTreeNode,
                );
              }
              if (selectedGroup !== undefined) {
                return groupContent(
                  selectedGroup,
                  maxVisibleOperations,
                  (operation) => setSelectedOperationId(operation.operationId),
                );
              }
              if (mode === "groups") {
                if (visibleGroups.length === 0) {
                  return createComponent(Text, {
                    style: EMPTY_STYLE,
                    children:
                      retained.operations.length === 0
                        ? "No causal operations captured."
                        : "No causal trace groups match this filter.",
                  });
                }
                return [
                  createComponent(Text, {
                    style: SUMMARY_STYLE,
                    children: `${String(matchingGroups.length)} ${matchingGroups.length === 1 ? "matching retained trace group" : "matching retained trace groups"}.`,
                  }),
                  ...visibleGroups.map((group) =>
                    TraceGroupRow({
                      group,
                      onSelect: () => setSelectedGroupId(group.groupId),
                    }),
                  ),
                ];
              }
              if (visible.length === 0) {
                return createComponent(Text, {
                  style: EMPTY_STYLE,
                  children:
                    normalizedSearch.length === 0
                      ? "No causal operations captured."
                      : "No causal operations match this filter.",
                });
              }
              return [
                ...(normalizedSearch.length === 0
                  ? []
                  : [
                      createComponent(Text, {
                        style: SUMMARY_STYLE,
                        children: `${String(matchingOperations.length)} matching retained operations.`,
                      }),
                    ]),
                ...visible.map((operation) =>
                  OperationRow({
                    operation,
                    onSelect: () =>
                      setSelectedOperationId(operation.operationId),
                  }),
                ),
              ];
            },
          }),
          ...(mode === "tree"
            ? []
            : [
                createComponent(Pressable, {
                  accessibilityRole: "button",
                  accessibilityLabel: "Clear causal trace",
                  onPress: clear,
                  style: BUTTON_STYLE,
                  children: createComponent(Text, {
                    style: BUTTON_TEXT_STYLE,
                    children: "Clear retained trace",
                  }),
                }),
              ]),
        ];
      },
    });
    return retainedPanel;
  };
  const highlightSlot = createComponent(View, {
    collapsable: false,
    style: OVERLAY_SLOT_STYLE,
    get accessibilityElementsHidden() {
      return open() || highlightedTreeNode() === undefined;
    },
    get importantForAccessibility() {
      return !open() && highlightedTreeNode() !== undefined
        ? "auto"
        : "no-hide-descendants";
    },
    get pointerEvents() {
      return !open() && highlightedTreeNode() !== undefined
        ? "box-none"
        : "none";
    },
    get children() {
      const activeHighlight = open() ? undefined : highlightedTreeNode();
      return activeHighlight === undefined
        ? undefined
        : TreeHighlightOverlay({
            highlight: activeHighlight,
            onReturnToInspector: returnToInspectorFromHighlight,
            onDismiss: dismissTreeHighlight,
          });
    },
  });
  const badgeSlot = createComponent(View, {
    style: OVERLAY_SLOT_STYLE,
    get accessibilityElementsHidden() {
      return open() || highlightedTreeNode() !== undefined;
    },
    get importantForAccessibility() {
      return open() || highlightedTreeNode() !== undefined
        ? "no-hide-descendants"
        : "auto";
    },
    get pointerEvents() {
      return open() || highlightedTreeNode() !== undefined
        ? "none"
        : "box-none";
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
