import "react-native/setup-env";

import {
  createNativeFabricHost,
  getNativeHostBinding,
  readNativeSurfaceInfo,
  waitForNativeSurface,
} from "@solidnative-dev/fabric-host";
import type {
  HostCommitResult,
  HostLifecycleEvent,
  HostMutation,
  NativeComponentDescriptor,
  NativeEvent,
  NodeHandle,
} from "@solidnative-dev/host-contract";

const PROOF_TIMEOUT_MS = 5_000;
const ROOT_TITLE = "Framework-free Fabric Host";
const INITIAL_STATE = "Fabric Host mounted without a framework renderer";
const UPDATED_STATE = "Physical press updated Fabric through NativeHost";
const UPDATE_LABEL = "Update framework-free Fabric tree";
const DISPOSE_LABEL = "Dispose framework-free Fabric tree";
const ROW_HEIGHT = 36;
const UPDATED_SEQUENCE = 5;
const TEARDOWN_SEQUENCE = 6;

const DESCRIPTORS: readonly NativeComponentDescriptor[] = [
  {
    name: "RootView",
    acceptsRawText: false,
    bubblingEvents: [],
    directEvents: [],
    commands: {},
  },
  {
    name: "View",
    acceptsRawText: false,
    bubblingEvents: [],
    directEvents: [],
    commands: { accessibilityFocus: [] },
  },
  {
    name: "Text",
    acceptsRawText: true,
    bubblingEvents: ["press"],
    directEvents: [],
    commands: { accessibilityFocus: [] },
  },
  {
    name: "Pressable",
    acceptsRawText: false,
    bubblingEvents: ["longPress", "press", "pressIn", "pressOut"],
    directEvents: [],
    commands: { accessibilityFocus: [], blur: [], focus: [] },
  },
];

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function invariant(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function waitFor(
  predicate: () => boolean,
  message: string,
): Promise<void> {
  const deadline = Date.now() + PROOF_TIMEOUT_MS;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error(message);
    await delay(10);
  }
}

function reportFatal(error: unknown): void {
  console.error("SOLID_NATIVE_FABRIC_HOST_FAILED", error);
  setTimeout(() => {
    throw error instanceof Error ? error : new Error(String(error));
  });
}

function requireStructuralCommit(
  result: HostCommitResult,
  sequence: number,
): number {
  invariant(
    result.sequence === sequence &&
      result.mounted &&
      Number.isSafeInteger(result.hostRevision) &&
      (result.hostRevision ?? 0) > 0,
    `Fabric Host commit ${String(sequence)} did not publish an exact native revision.`,
  );
  return result.hostRevision as number;
}

async function run(): Promise<void> {
  try {
    const binding = getNativeHostBinding();
    await waitForNativeSurface({ binding, timeoutMs: PROOF_TIMEOUT_MS });
    const host = createNativeFabricHost({ binding, descriptors: DESCRIPTORS });
    invariant(
      host.platform === "android" || host.platform === "ios",
      `The framework-free physical proof requires Android or iOS, received ${JSON.stringify(host.platform)}.`,
    );
    const surface = host.createSurface({ name: "framework-free-fabric-host" });
    const nodes = {
      root: host.allocateNode(surface),
      content: host.allocateNode(surface),
      title: host.allocateNode(surface),
      titleText: host.allocateNode(surface),
      state: host.allocateNode(surface),
      stateText: host.allocateNode(surface),
      rowContainer: host.allocateNode(surface),
      update: host.allocateNode(surface),
      updateLabel: host.allocateNode(surface),
      updateLabelText: host.allocateNode(surface),
      dispose: host.allocateNode(surface),
      disposeLabel: host.allocateNode(surface),
      disposeLabelText: host.allocateNode(surface),
    } as const;
    const rows = ["A", "B", "C"].map((label) => ({
      label: `Fabric reorder row ${label}`,
      node: host.allocateNode(surface),
      text: host.allocateNode(surface),
      rawText: host.allocateNode(surface),
    }));
    const mountedSequences = new Set<number>();
    const framedSequences = new Set<number>();
    const lifecycle: HostLifecycleEvent[] = [];
    let phase: "mounted" | "updated" | "disposing" = "mounted";
    let handlingEvent = false;

    const detachLifecycle = host.subscribeLifecycle?.((event) => {
      lifecycle.push(event);
      if (event.type === "commit-mounted") {
        mountedSequences.add(event.sequence);
      } else {
        framedSequences.add(event.sequence);
      }
    });
    invariant(
      detachLifecycle !== undefined,
      "The physical Fabric Host did not expose commit lifecycle events.",
    );

    const teardownMutations = (): readonly HostMutation[] => [
      { type: "remove-child", parent: nodes.title, child: nodes.titleText },
      { type: "delete-node", node: nodes.titleText },
      { type: "remove-child", parent: nodes.content, child: nodes.title },
      { type: "delete-node", node: nodes.title },
      { type: "remove-child", parent: nodes.state, child: nodes.stateText },
      { type: "delete-node", node: nodes.stateText },
      { type: "remove-child", parent: nodes.content, child: nodes.state },
      { type: "delete-node", node: nodes.state },
      ...rows.flatMap<HostMutation>((row) => [
        { type: "remove-child", parent: row.text, child: row.rawText },
        { type: "delete-node", node: row.rawText },
        { type: "remove-child", parent: row.node, child: row.text },
        { type: "delete-node", node: row.text },
        { type: "remove-child", parent: nodes.rowContainer, child: row.node },
        { type: "delete-node", node: row.node },
      ]),
      {
        type: "remove-child",
        parent: nodes.content,
        child: nodes.rowContainer,
      },
      { type: "delete-node", node: nodes.rowContainer },
      {
        type: "remove-child",
        parent: nodes.updateLabel,
        child: nodes.updateLabelText,
      },
      { type: "delete-node", node: nodes.updateLabelText },
      {
        type: "remove-child",
        parent: nodes.update,
        child: nodes.updateLabel,
      },
      { type: "delete-node", node: nodes.updateLabel },
      { type: "remove-child", parent: nodes.content, child: nodes.update },
      { type: "delete-node", node: nodes.update },
      {
        type: "remove-child",
        parent: nodes.disposeLabel,
        child: nodes.disposeLabelText,
      },
      { type: "delete-node", node: nodes.disposeLabelText },
      {
        type: "remove-child",
        parent: nodes.dispose,
        child: nodes.disposeLabel,
      },
      { type: "delete-node", node: nodes.disposeLabel },
      { type: "remove-child", parent: nodes.content, child: nodes.dispose },
      { type: "delete-node", node: nodes.dispose },
      { type: "remove-child", parent: nodes.root, child: nodes.content },
      { type: "delete-node", node: nodes.content },
      { type: "delete-node", node: nodes.root },
    ];

    const handleEvent = async (event: NativeEvent): Promise<void> => {
      invariant(
        !handlingEvent,
        "Fabric Host delivered overlapping press events.",
      );
      handlingEvent = true;
      try {
        invariant(
          event.surface === surface &&
            event.name === "press" &&
            event.priority === "discrete" &&
            event.bubbles &&
            !event.coalescible,
          "Fabric Host delivered malformed framework-free press metadata.",
        );
        if (phase === "mounted") {
          invariant(
            event.target === nodes.update && event.observedSequence >= 1,
            "The first physical press did not target the update node.",
          );
          await waitFor(
            () => mountedSequences.has(1) && framedSequences.has(1),
            "Fabric Host did not mount and frame the initial rows.",
          );
          const initialRows = rows.map((row) =>
            host.measure(surface, row.node, 1),
          );
          for (const [index, measurement] of initialRows.entries()) {
            invariant(
              measurement.observedSequence >= 1 &&
                measurement.width > 0 &&
                Math.abs(measurement.height - ROW_HEIGHT) < 0.5 &&
                Math.abs(measurement.y - index * ROW_HEIGHT) < 0.5,
              `Invalid initial row geometry: ${JSON.stringify(initialRows)}.`,
            );
          }
          // Keep the count, styles, identities, and surrounding tree unchanged.
          // A simultaneous prop/text update can dirty Yoga and mask a reorder
          // bug. Exercise the reverse and the return path in separate commits.
          for (const sequence of [2, 3, 4]) {
            const orderedRows = sequence === 3 ? rows : [...rows].reverse();
            requireStructuralCommit(
              host.commit({
                surface,
                sequence,
                priority: "user-blocking",
                mutations: orderedRows.map((row) => ({
                  type: "insert-child",
                  parent: nodes.rowContainer,
                  child: row.node,
                })),
              }),
              sequence,
            );
            await waitFor(
              () =>
                mountedSequences.has(sequence) && framedSequences.has(sequence),
              `Fabric Host did not mount and frame reorder ${String(sequence)}.`,
            );
            const measurements = orderedRows.map((row) =>
              host.measure(surface, row.node, sequence),
            );
            for (const [index, measurement] of measurements.entries()) {
              invariant(
                measurement.observedSequence >= sequence &&
                  measurement.width > 0 &&
                  Math.abs(measurement.height - ROW_HEIGHT) < 0.5 &&
                  Math.abs(measurement.y - index * ROW_HEIGHT) < 0.5,
                `Fabric Host retained stale row positions after reorder ${String(sequence)}: ${JSON.stringify(measurements)}.`,
              );
            }
          }
          console.log("SOLID_NATIVE_FABRIC_HOST_REORDER_SUCCEEDED");
          const revision = requireStructuralCommit(
            host.commit({
              surface,
              sequence: UPDATED_SEQUENCE,
              priority: "user-blocking",
              causalContext: { operationId: "fabric-host-physical-update" },
              mutations: [
                {
                  type: "update-text",
                  node: nodes.stateText,
                  text: UPDATED_STATE,
                },
              ],
            }),
            UPDATED_SEQUENCE,
          );
          phase = "updated";
          console.log(
            "SOLID_NATIVE_FABRIC_HOST_UPDATE_SUCCEEDED",
            JSON.stringify({
              observedSequence: event.observedSequence,
              revision,
            }),
          );
          return;
        }

        invariant(
          phase === "updated" &&
            event.target === nodes.dispose &&
            event.observedSequence >= UPDATED_SEQUENCE,
          "The second physical press did not target the disposal node after the update.",
        );
        phase = "disposing";
        await waitFor(
          () =>
            [1, 2, 3, 4, UPDATED_SEQUENCE].every(
              (sequence) =>
                mountedSequences.has(sequence) && framedSequences.has(sequence),
            ),
          "Fabric Host did not publish the initial and updated mount-to-frame boundaries.",
        );
        console.log(
          "SOLID_NATIVE_FABRIC_HOST_FRAME_SUCCEEDED",
          JSON.stringify({ lifecycleCount: lifecycle.length }),
        );
        const revision = requireStructuralCommit(
          host.commit({
            surface,
            sequence: TEARDOWN_SEQUENCE,
            priority: "user-blocking",
            causalContext: { operationId: "fabric-host-physical-teardown" },
            mutations: teardownMutations(),
          }),
          TEARDOWN_SEQUENCE,
        );
        await waitFor(
          () => mountedSequences.has(TEARDOWN_SEQUENCE),
          "Fabric Host did not publish the teardown mount boundary.",
        );
        await host.destroySurface(surface);
        invariant(
          !readNativeSurfaceInfo(binding).ready,
          "The framework-free Fabric surface remained ready after teardown.",
        );
        console.log(
          "SOLID_NATIVE_FABRIC_HOST_TEARDOWN_SUCCEEDED",
          JSON.stringify({ revision, lifecycleCount: lifecycle.length }),
        );
      } finally {
        handlingEvent = false;
      }
    };

    host.subscribe((event) => {
      void handleEvent(event).catch(reportFatal);
    });

    const initialRevision = requireStructuralCommit(
      host.commit({
        surface,
        sequence: 1,
        priority: "normal",
        causalContext: { operationId: "fabric-host-physical-mount" },
        mutations: [
          {
            type: "create-element",
            node: nodes.root,
            component: "RootView",
            props: {
              style: { backgroundColor: "#eff6ff", flex: 1 },
            },
          },
          {
            type: "create-element",
            node: nodes.content,
            component: "View",
            props: {
              style: {
                flex: 1,
                justifyContent: "center",
                padding: 24,
              },
            },
          },
          {
            type: "create-element",
            node: nodes.title,
            component: "Text",
            props: {
              accessible: true,
              accessibilityRole: "header",
              style: { color: "#111827", fontSize: 26, marginBottom: 12 },
            },
          },
          { type: "create-text", node: nodes.titleText, text: ROOT_TITLE },
          {
            type: "create-element",
            node: nodes.state,
            component: "Text",
            props: {
              accessible: true,
              style: { color: "#1e3a8a", fontSize: 16, marginBottom: 16 },
            },
          },
          { type: "create-text", node: nodes.stateText, text: INITIAL_STATE },
          {
            type: "create-element",
            node: nodes.rowContainer,
            component: "View",
            props: {
              style: { height: rows.length * ROW_HEIGHT, marginBottom: 16 },
            },
          },
          ...rows.flatMap<HostMutation>((row) => [
            {
              type: "create-element",
              node: row.node,
              component: "View",
              props: {
                accessible: true,
                accessibilityLabel: row.label,
                style: { height: ROW_HEIGHT, backgroundColor: "#dbeafe" },
              },
            },
            {
              type: "create-element",
              node: row.text,
              component: "Text",
              props: { style: { fontSize: 16, color: "#111827" } },
            },
            { type: "create-text", node: row.rawText, text: row.label },
            { type: "insert-child", parent: row.text, child: row.rawText },
            { type: "insert-child", parent: row.node, child: row.text },
            {
              type: "insert-child",
              parent: nodes.rowContainer,
              child: row.node,
            },
          ]),
          {
            type: "create-element",
            node: nodes.update,
            component: "Pressable",
            props: {
              accessible: true,
              accessibilityLabel: UPDATE_LABEL,
              accessibilityRole: "button",
              style: {
                backgroundColor: "#2563eb",
                borderRadius: 8,
                marginBottom: 12,
                padding: 14,
              },
            },
          },
          {
            type: "update-event-listeners",
            node: nodes.update,
            events: ["press"],
          },
          {
            type: "create-element",
            node: nodes.updateLabel,
            component: "Text",
            props: { style: { color: "#ffffff", fontSize: 17 } },
          },
          {
            type: "create-text",
            node: nodes.updateLabelText,
            text: UPDATE_LABEL,
          },
          {
            type: "create-element",
            node: nodes.dispose,
            component: "Pressable",
            props: {
              accessible: true,
              accessibilityLabel: DISPOSE_LABEL,
              accessibilityRole: "button",
              style: {
                backgroundColor: "#334155",
                borderRadius: 8,
                padding: 14,
              },
            },
          },
          {
            type: "update-event-listeners",
            node: nodes.dispose,
            events: ["press"],
          },
          {
            type: "create-element",
            node: nodes.disposeLabel,
            component: "Text",
            props: { style: { color: "#ffffff", fontSize: 17 } },
          },
          {
            type: "create-text",
            node: nodes.disposeLabelText,
            text: DISPOSE_LABEL,
          },
          { type: "insert-child", parent: nodes.title, child: nodes.titleText },
          { type: "insert-child", parent: nodes.state, child: nodes.stateText },
          {
            type: "insert-child",
            parent: nodes.updateLabel,
            child: nodes.updateLabelText,
          },
          {
            type: "insert-child",
            parent: nodes.update,
            child: nodes.updateLabel,
          },
          {
            type: "insert-child",
            parent: nodes.disposeLabel,
            child: nodes.disposeLabelText,
          },
          {
            type: "insert-child",
            parent: nodes.dispose,
            child: nodes.disposeLabel,
          },
          { type: "insert-child", parent: nodes.content, child: nodes.title },
          { type: "insert-child", parent: nodes.content, child: nodes.state },
          {
            type: "insert-child",
            parent: nodes.content,
            child: nodes.rowContainer,
          },
          { type: "insert-child", parent: nodes.content, child: nodes.update },
          { type: "insert-child", parent: nodes.content, child: nodes.dispose },
          { type: "insert-child", parent: nodes.root, child: nodes.content },
        ],
      }),
      1,
    );
    console.log(
      "SOLID_NATIVE_FABRIC_HOST_READY",
      JSON.stringify({
        initialRevision,
        nodeCount: Object.keys(nodes).length + rows.length * 3,
        platform: host.platform,
      }),
    );
  } catch (error) {
    reportFatal(error);
  }
}

void run();
