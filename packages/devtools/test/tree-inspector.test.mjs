import assert from "node:assert/strict";
import test from "node:test";

import { Pressable, Text, View } from "@solidnative-dev/core";
import {
  createCausalTelemetry,
  createCausalTimeline,
  createTreeDebugSnapshot,
} from "@solidnative-dev/observability";
import { renderNative } from "@solidnative-dev/testing";
import { createComponent } from "solid-js";

import { DevelopmentRoot as DevelopmentImplementation } from "../dist/root-development.js";
import { DevelopmentCausalPanel, DevelopmentTreePanel } from "../dist/solid.js";

function sampleTreeSnapshot(overrides = {}) {
  return createTreeDebugSnapshot({
    capturedAt: "2026-11-29T15:00:00.000Z",
    platform: "ios",
    surfaceId: 1,
    committedSequence: 7,
    pendingMutationCount: 0,
    truncated: false,
    nodeCount: 4,
    elementCount: 3,
    textCount: 1,
    sentinelCount: 0,
    omittedChildCount: 0,
    maxDepth: 3,
    root: {
      kind: "element",
      handle: 1,
      component: "RootView",
      propNames: [],
      eventNames: [],
      children: [
        {
          kind: "element",
          handle: 2,
          component: "View",
          propNames: ["style"],
          eventNames: [],
          causalOwner: "profile.screen",
          children: [
            {
              kind: "element",
              handle: 3,
              component: "Pressable",
              propNames: ["accessible", "style"],
              eventNames: ["press"],
              role: "button",
              causalOwner: "profile.screen",
              causalComputation: "profile.status",
              children: [
                {
                  kind: "text",
                  handle: 4,
                  textLength: 14,
                  causalOwner: "profile.screen",
                  causalComputation: "profile.status",
                },
              ],
            },
          ],
        },
      ],
    },
    ...overrides,
  });
}

test("inspects a value-free UI tree inside DevelopmentCausalPanel with bidirectional causal cross-links", async () => {
  const causalTimeline = createCausalTimeline({ capacity: 50 });
  let nextOperationId = 0;
  let now = 10;
  const telemetry = createCausalTelemetry({
    sink: causalTimeline.sink,
    clock: () => (now += 5),
    createOperationId: () => `tree-op-${String(++nextOperationId)}`,
  });
  const pressOp = telemetry.startOperation("solid-native.event", {
    attributes: { "target.node": 3, "event.name": "secret-press" },
  });
  telemetry.finishOperation(pressOp);
  const compOp = telemetry.startOperation("solid-native.computation", {
    causes: [pressOp],
    attributes: {
      "owner.name": "profile.screen",
      "computation.name": "profile.status",
    },
  });
  telemetry.finishOperation(compOp);

  let currentSnapshot = sampleTreeSnapshot();
  let snapshotCalls = 0;

  const rendered = await renderNative(() =>
    createComponent(DevelopmentCausalPanel, {
      timeline: causalTimeline,
      snapshotTree: () => {
        snapshotCalls += 1;
        return currentSnapshot;
      },
      children: createComponent(Text, {
        children: "Secret application heading",
      }),
    }),
  );

  // Lazy capture: opening the panel captures the tree before mounting overlay nodes.
  assert.equal(snapshotCalls, 0);
  const appNode = rendered.getByText("Secret application heading").node;

  await rendered.press(
    rendered.getByRole("button", { name: "Open causal trace inspector" }),
  );
  assert.equal(snapshotCalls, 1);

  const causalFilterNode = rendered.getByLabelText(
    "Filter causal operations",
  ).node;

  // Switch into UI tree mode.
  await rendered.press(
    rendered.getByRole("button", { name: "Inspect UI tree" }),
  );
  assert.ok(
    rendered.getByText(
      "ios · seq 7 · 4 nodes (3 elements, 1 text) · depth 3. Value-free snapshot.",
    ),
  );
  // Application text and arbitrary causal attributes never leak into the UI tree.
  assert.equal(rendered.queryByText("secret-press"), undefined);
  assert.ok(
    rendered.getByRole("button", { name: "Inspect UI node Pressable (#3)" }),
  );

  // Filter input retains its native node identity across keystrokes.
  const treeFilter = rendered.getByLabelText("Filter UI tree nodes");
  const treeFilterNode = treeFilter.node;
  await rendered.fireEvent(treeFilter, "changeText", {
    text: "profile.status",
    eventCount: 1,
  });
  assert.equal(
    rendered.getByLabelText("Filter UI tree nodes").node,
    treeFilterNode,
  );
  assert.ok(rendered.getByText("2 matching UI nodes."));
  assert.equal(
    rendered.queryByRole("button", { name: "Inspect UI node RootView (#1)" }),
    undefined,
  );

  await rendered.fireEvent(treeFilter, "changeText", {
    text: "does-not-exist",
    eventCount: 2,
  });
  assert.equal(
    rendered.getByLabelText("Filter UI tree nodes").node,
    treeFilterNode,
  );
  assert.ok(rendered.getByText("No UI tree nodes match this filter."));

  await rendered.fireEvent(treeFilter, "changeText", {
    text: "button",
    eventCount: 3,
  });
  assert.ok(rendered.getByText("1 matching UI node."));

  // Drill into Pressable #3 and verify value-free metadata + parent/child + causal links.
  await rendered.press(
    rendered.getByRole("button", { name: "Inspect UI node Pressable (#3)" }),
  );
  assert.ok(rendered.getByText("Selected UI node"));
  assert.ok(rendered.getByText("Accessibility role: button"));
  assert.ok(rendered.getByText("Props (2): accessible, style"));
  assert.ok(rendered.getByText("Events (1): press"));
  assert.ok(rendered.getByText("Causal owner: profile.screen"));
  assert.ok(rendered.getByText("Causal computation: profile.status"));
  assert.ok(rendered.getByText("Linked causal operations (2)"));
  assert.ok(rendered.getByText("Parent node"));
  assert.ok(rendered.getByText("Child nodes (1)"));

  // Navigate to child text node and verify length-only value-free display.
  await rendered.press(
    rendered.getByRole("button", { name: "Inspect UI text node (#4)" }),
  );
  assert.ok(rendered.getByText("Text length: 14 chars (content omitted)"));
  assert.ok(rendered.getByText("Linked causal operations (1)"));

  // Jump from UI text node #4 straight into its linked causal computation operation!
  await rendered.press(
    rendered.getByRole("button", {
      name: "Inspect causal operation solid-native.computation (tree-op-2)",
    }),
  );
  assert.ok(rendered.getByText("Selected operation"));
  assert.ok(rendered.getByText("Linked UI nodes (3)"));
  // Switching back to causal mode created a fresh TextInput instead of reusing a reclaimed node.
  assert.notEqual(
    rendered.getByLabelText("Filter causal operations").node,
    causalFilterNode,
  );

  // Jump back from the causal operation into Pressable #3!
  await rendered.press(
    rendered.getByRole("button", { name: "Inspect UI node Pressable (#3)" }),
  );
  assert.ok(rendered.getByText("Selected UI node"));
  assert.notEqual(
    rendered.getByLabelText("Filter UI tree nodes").node,
    treeFilterNode,
  );

  // Manual Refresh captures updated tree state cleanly.
  currentSnapshot = sampleTreeSnapshot({ committedSequence: 12 });
  await rendered.press(
    rendered.getByRole("button", { name: "Refresh causal trace" }),
  );
  assert.equal(snapshotCalls, 2);
  assert.ok(
    rendered.getByText(
      "ios · seq 12 · 4 nodes (3 elements, 1 text) · depth 3. Value-free snapshot.",
    ),
  );

  // Back returns to tree list, Close preserves app subtree identity.
  await rendered.press(
    rendered.getByRole("button", { name: "Back to UI tree" }),
  );
  await rendered.press(
    rendered.getByRole("button", { name: "Close causal trace inspector" }),
  );
  assert.equal(rendered.getByText("Secret application heading").node, appNode);

  await rendered.cleanup();
});

test("captures real NativeRoot.snapshotTree() before opening the overlay so panel nodes are excluded", async () => {
  const causalTimeline = createCausalTimeline({ capacity: 50 });
  let rendered;
  let capturedSnapshot;

  rendered = await renderNative(() =>
    createComponent(DevelopmentCausalPanel, {
      timeline: causalTimeline,
      snapshotTree: () => {
        if (rendered === undefined || rendered.application.root.disposed) {
          return undefined;
        }
        capturedSnapshot = rendered.application.root.snapshotTree();
        return capturedSnapshot;
      },
      children: createComponent(View, {
        children: [
          createComponent(Text, {
            accessibilityRole: "header",
            children: "Private user email alice@example.com",
          }),
          createComponent(Pressable, {
            accessibilityRole: "button",
            onPress: () => undefined,
            children: createComponent(Text, { children: "Save" }),
          }),
        ],
      }),
    }),
  );

  await rendered.press(
    rendered.getByRole("button", { name: "Open causal trace inspector" }),
  );
  await rendered.press(
    rendered.getByRole("button", { name: "Inspect UI tree" }),
  );

  assert.ok(capturedSnapshot !== undefined);
  // The panel overlay was not mounted yet when snapshotTree() ran inside openPanel().
  assert.ok(capturedSnapshot.nodeCount < 20);
  // Verify rendered private text is completely absent from the tree snapshot JSON and UI.
  assert.equal(
    JSON.stringify(capturedSnapshot).includes("alice@example.com"),
    false,
  );
  const treeFilter = rendered.getByLabelText("Filter UI tree nodes");
  await rendered.fireEvent(treeFilter, "changeText", {
    text: "header",
    eventCount: 1,
  });
  assert.ok(rendered.getByText("1 matching UI node."));
  await rendered.press(
    rendered.getByRole("button", { name: /Inspect UI node Text \(#\d+\)/u }),
  );
  assert.ok(rendered.getByText("Accessibility role: header"));

  await rendered.cleanup();
});

test("supports standalone DevelopmentTreePanel and DevelopmentRoot snapshotTree without a causal timeline", async () => {
  const previous = () => undefined;
  const errorUtils = {
    current: previous,
    getGlobalHandler() {
      return this.current;
    },
    setGlobalHandler(handler) {
      this.current = handler;
    },
  };
  let nextSnapshot = sampleTreeSnapshot();

  const rendered = await renderNative(() =>
    createComponent(DevelopmentImplementation, {
      errorBridgeOptions: { errorUtils },
      snapshotTree: () => nextSnapshot,
      treePanelOptions: { maxVisibleNodes: 2 },
      get children() {
        return createComponent(Text, { children: "Tree-only application" });
      },
    }),
  );

  const appNode = rendered.getByText("Tree-only application").node;
  assert.ok(rendered.getByText("UI Tree"));
  assert.equal(rendered.queryByText("Trace"), undefined);

  await rendered.press(
    rendered.getByRole("button", { name: "Open UI tree inspector" }),
  );
  assert.ok(rendered.getByText("UI tree"));
  assert.ok(
    rendered.getByText(
      "2 additional nodes are hidden by the visible-row limit.",
    ),
  );
  await rendered.press(
    rendered.getByRole("button", { name: "Inspect UI node View (#2)" }),
  );
  assert.ok(rendered.getByText("Selected UI node"));
  await rendered.press(
    rendered.getByRole("button", { name: "Back to UI tree" }),
  );
  nextSnapshot = undefined;
  await rendered.press(
    rendered.getByRole("button", { name: "Refresh UI tree" }),
  );
  assert.ok(rendered.getByText("No UI tree snapshot captured."));
  await rendered.press(
    rendered.getByRole("button", { name: "Close UI tree inspector" }),
  );
  assert.equal(rendered.getByText("Tree-only application").node, appNode);

  await rendered.cleanup();
  assert.equal(errorUtils.current, previous);
});

test("isolates hostile or privacy-violating tree snapshots without destabilizing the application", async () => {
  let mode = "throw";
  const rendered = await renderNative(() =>
    createComponent(DevelopmentTreePanel, {
      snapshotTree: () => {
        if (mode === "throw") {
          throw new Error("Sensitive secret stack details");
        }
        // Invalid value-bearing node rejected by parseTreeDebugSnapshot.
        return {
          ...sampleTreeSnapshot(),
          root: {
            kind: "element",
            handle: 1,
            component: "RootView",
            propNames: [],
            eventNames: [],
            text: "leaked secret",
            children: [],
          },
        };
      },
      children: createComponent(Text, { children: "Resilient application" }),
    }),
  );

  await rendered.press(
    rendered.getByRole("button", { name: "Open UI tree inspector" }),
  );
  assert.ok(rendered.getByText("The UI tree snapshot could not be validated."));
  assert.equal(
    rendered.queryByText(/Sensitive secret stack details/u),
    undefined,
  );

  mode = "invalid";
  await rendered.press(
    rendered.getByRole("button", { name: "Refresh UI tree" }),
  );
  assert.ok(rendered.getByText("The UI tree snapshot could not be validated."));
  assert.equal(rendered.queryByText(/leaked secret/u), undefined);

  await rendered.press(
    rendered.getByRole("button", { name: "Close UI tree inspector" }),
  );
  assert.ok(rendered.getByText("Resilient application"));
  await rendered.cleanup();
});

test("validates tree inspector props on DevelopmentTreePanel and DevelopmentCausalPanel", () => {
  assert.throws(
    () => DevelopmentTreePanel({ snapshotTree: null, children: undefined }),
    /requires a snapshotTree function/u,
  );
  assert.throws(
    () =>
      DevelopmentTreePanel({
        snapshotTree: () => undefined,
        children: undefined,
        initiallyOpen: "yes",
      }),
    /initiallyOpen/u,
  );
  assert.throws(
    () =>
      DevelopmentTreePanel({
        snapshotTree: () => undefined,
        children: undefined,
        maxVisibleNodes: 0,
      }),
    /maxVisibleNodes/u,
  );
  assert.throws(
    () =>
      DevelopmentTreePanel({
        snapshotTree: () => undefined,
        children: undefined,
        badgeBottom: -1,
      }),
    /badgeBottom/u,
  );
  assert.throws(
    () =>
      DevelopmentCausalPanel({
        timeline: createCausalTimeline(),
        snapshotTree: "not-a-function",
        children: undefined,
      }),
    /snapshotTree must be a function/u,
  );
  assert.throws(
    () =>
      DevelopmentCausalPanel({
        timeline: createCausalTimeline(),
        maxVisibleTreeNodes: 0,
        children: undefined,
      }),
    /maxVisibleTreeNodes/u,
  );
  assert.throws(
    () =>
      DevelopmentTreePanel({
        snapshotTree: () => undefined,
        measureTreeNode: "not-a-function",
        children: undefined,
      }),
    /measureTreeNode must be a function/u,
  );
  assert.throws(
    () =>
      DevelopmentCausalPanel({
        timeline: createCausalTimeline(),
        measureTreeNode: 42,
        children: undefined,
      }),
    /measureTreeNode must be a function/u,
  );
});

test("visually highlights a selected UI tree node on screen without self-observation and supports parent highlight, return, dismiss, and stale-node recovery", async () => {
  const timeline = createCausalTimeline({ capacity: 100 });
  const telemetry = createCausalTelemetry({ sink: timeline.sink });
  let activeRoot;
  const rendered = await renderNative(
    () =>
      createComponent(DevelopmentCausalPanel, {
        timeline,
        snapshotTree: () =>
          activeRoot === undefined || activeRoot.disposed
            ? undefined
            : activeRoot.snapshotTree(),
        measureTreeNode: (handle) =>
          activeRoot === undefined || activeRoot.disposed
            ? undefined
            : activeRoot.measureNodeByHandle(handle),
        children: createComponent(View, {
          children: createComponent(Pressable, {
            accessibilityLabel: "Primary counter action",
            accessibilityRole: "button",
            onPress: () => undefined,
            children: createComponent(Text, { children: "Live counter CTA" }),
          }),
        }),
      }),
    { telemetry },
  );
  activeRoot = rendered.application.root;

  const buttonNode = rendered.getByRole("button", {
    name: "Primary counter action",
  });
  const textElementNode = rendered.getByText("Live counter CTA");
  const surfaceNodes = rendered.host.getSurfaceSnapshot(
    rendered.application.root.surfaceId,
  ).nodes;
  const textLeafNode = surfaceNodes.find(
    (candidate) =>
      candidate.kind === "text" && candidate.text === "Live counter CTA",
  );
  assert.ok(textLeafNode !== undefined);
  await rendered.press(
    rendered.getByRole("button", { name: "Open causal trace inspector" }),
  );
  await rendered.press(
    rendered.getByRole("button", { name: "Inspect UI tree" }),
  );
  await rendered.press(
    rendered.getByRole("button", {
      name: `Inspect UI node Pressable (#${String(buttonNode.node)})`,
    }),
  );

  // Set measurement at the current host sequence right before highlighting.
  rendered.host.setMeasurement(
    rendered.application.root.surfaceId,
    buttonNode.node,
    {
      x: 16,
      y: 40,
      width: 280,
      height: 48,
      pageX: 24,
      pageY: 220,
    },
  );
  const operationsBeforeHighlight = timeline.snapshot().operations.length;
  await rendered.press(
    rendered.getByRole("button", { name: "Highlight UI node on screen" }),
  );
  await new Promise((resolve) => setImmediate(resolve));
  await rendered.flush();

  // Panel closes, live app is visible, and highlight overlay draws measured bounds.
  assert.equal(rendered.queryByText("Causal trace"), undefined);
  assert.equal(
    rendered.getByRole("button", { name: "Primary counter action" }).node,
    buttonNode.node,
  );
  const highlightBox = rendered.getByTestId(
    "solid-native-development-tree-highlight-box",
  );
  assert.equal(highlightBox.props.style.left, 24);
  assert.equal(highlightBox.props.style.top, 220);
  assert.equal(highlightBox.props.style.width, 280);
  assert.equal(highlightBox.props.style.height, 48);
  assert.equal(highlightBox.props.pointerEvents, "none");
  assert.ok(
    rendered.getByText(
      `Highlight · <Pressable> #${String(buttonNode.node)} [button]`,
    ),
  );
  assert.ok(rendered.getByText("x=24, y=220 · 280×48"));
  // Highlighting did not emit a solid-native.measure causal operation.
  assert.equal(
    timeline
      .snapshot()
      .operations.slice(operationsBeforeHighlight)
      .some((operation) => operation.name === "solid-native.measure"),
    false,
  );

  // Return directly to the selected node inside the inspector.
  await rendered.press(
    rendered.getByRole("button", { name: "Return to UI tree inspector" }),
  );
  assert.equal(
    rendered.queryByTestId("solid-native-development-tree-highlight-box"),
    undefined,
  );
  assert.ok(rendered.getByText("Selected UI node"));

  // Navigate to the text child and highlight its parent element on screen.
  await rendered.press(
    rendered.getByRole("button", {
      name: `Inspect UI node Text (#${String(textElementNode.node)})`,
    }),
  );
  await rendered.press(
    rendered.getByRole("button", {
      name: `Inspect UI text node (#${String(textLeafNode.node)})`,
    }),
  );
  assert.ok(rendered.getByText("Highlight parent on screen"));
  rendered.host.setMeasurement(
    rendered.application.root.surfaceId,
    textElementNode.node,
    {
      x: 8,
      y: 10,
      width: 160,
      height: 24,
      pageX: 32,
      pageY: 230,
    },
  );
  await rendered.press(
    rendered.getByRole("button", { name: "Highlight UI node on screen" }),
  );
  await new Promise((resolve) => setImmediate(resolve));
  await rendered.flush();
  const parentBox = rendered.getByTestId(
    "solid-native-development-tree-highlight-box",
  );
  assert.equal(parentBox.props.style.left, 32);
  assert.equal(parentBox.props.style.top, 230);
  assert.ok(
    rendered.getByText(
      `Highlight · #text #${String(textLeafNode.node)} (16 chars) (via <Text> #${String(textElementNode.node)})`,
    ),
  );

  // Dismissing clears the highlight overlay cleanly.
  await rendered.press(
    rendered.getByRole("button", { name: "Dismiss UI node highlight" }),
  );
  assert.equal(
    rendered.queryByTestId("solid-native-development-tree-highlight-overlay"),
    undefined,
  );
  assert.ok(
    rendered.getByRole("button", { name: "Open causal trace inspector" }),
  );

  await rendered.cleanup();
});

test("keeps the UI tree inspector open with an inline notice when a node is unmounted or unmeasurable", async () => {
  let mode = "missing";
  const rendered = await renderNative(() =>
    createComponent(DevelopmentTreePanel, {
      snapshotTree: sampleTreeSnapshot,
      measureTreeNode: async () => {
        if (mode === "throw") throw new Error("Sensitive measurement failure");
        if (mode === "nan") {
          return {
            x: 0,
            y: 0,
            width: Number.NaN,
            height: 10,
            pageX: 0,
            pageY: 0,
          };
        }
        return undefined;
      },
      children: createComponent(Text, { children: "Tree host app" }),
    }),
  );

  await rendered.press(
    rendered.getByRole("button", { name: "Open UI tree inspector" }),
  );
  await rendered.press(
    rendered.getByRole("button", { name: "Inspect UI node Pressable (#3)" }),
  );

  for (const nextMode of ["missing", "throw", "nan"]) {
    mode = nextMode;
    await rendered.press(
      rendered.getByRole("button", { name: "Highlight UI node on screen" }),
    );
    await new Promise((resolve) => setImmediate(resolve));
    await rendered.flush();
    assert.ok(
      rendered.getByText(
        "Node #3 is no longer mounted or measurable. Refresh the UI tree.",
      ),
    );
    assert.equal(
      rendered.queryByTestId("solid-native-development-tree-highlight-overlay"),
      undefined,
    );
    assert.equal(
      rendered.queryByText(/Sensitive measurement failure/u),
      undefined,
    );
  }

  await rendered.cleanup();
});
