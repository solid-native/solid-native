import assert from "node:assert/strict";
import test from "node:test";

import { Pressable, Text, View } from "@solid-native/core";
import {
  createCausalTelemetry,
  createCausalTimeline,
  createTreeDebugSnapshot,
} from "@solid-native/observability";
import { renderNative } from "@solid-native/testing";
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
});
