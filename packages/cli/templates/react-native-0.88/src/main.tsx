/** @jsxImportSource @solidnative-dev/core */
import "react-native/setup-env";

import { CORE_COMPONENT_DESCRIPTORS } from "@solidnative-dev/core";
import { createInspectableNetworkService } from "@solidnative-dev/devtools/network-service";
import { DevelopmentRoot } from "@solidnative-dev/devtools/root";
import { createDevelopmentSolidDiagnosticsController } from "@solidnative-dev/devtools/solid-diagnostics";
import { createReactNativeNetworkService } from "@solidnative-dev/networking/react-native";
import {
  createCausalTelemetry,
  createCausalTimeline,
} from "@solidnative-dev/observability";
import {
  getNativeHostBinding,
  startNativeApplication,
} from "@solidnative-dev/runtime";
import { createReactNativeCausalDebugTransport } from "@solidnative-dev/runtime/react-native-causal-debug";

import { App } from "./App";

const binding = getNativeHostBinding();
const network = createInspectableNetworkService(
  createReactNativeNetworkService(),
);
const causalTimeline = __DEV__
  ? createCausalTimeline({ capacity: 2_000 })
  : undefined;
const telemetry =
  causalTimeline === undefined
    ? undefined
    : createCausalTelemetry({ sink: causalTimeline.sink });
const solidDiagnostics =
  causalTimeline === undefined
    ? undefined
    : createDevelopmentSolidDiagnosticsController();
let activeApplication:
  Awaited<ReturnType<typeof startNativeApplication>> | undefined;
const snapshotTree =
  causalTimeline === undefined
    ? undefined
    : () =>
        activeApplication === undefined || activeApplication.root.disposed
          ? undefined
          : activeApplication.root.snapshotTree();
const measureTreeNode =
  causalTimeline === undefined
    ? undefined
    : (handle: number) =>
        activeApplication === undefined || activeApplication.root.disposed
          ? undefined
          : activeApplication.root.measureNodeByHandle(handle);
if (causalTimeline !== undefined) {
  createReactNativeCausalDebugTransport(causalTimeline, {
    reportError: (error) =>
      console.error("Solid Native causal-debug transport failed.", error),
    solidDiagnostics,
    snapshotTree,
  });
}

void startNativeApplication(
  () => (
    <DevelopmentRoot
      causalTimeline={causalTimeline}
      measureTreeNode={measureTreeNode}
      networkInspector={network.inspector}
      snapshotTree={snapshotTree}
      solidDiagnostics={solidDiagnostics}
    >
      <App network={network.service} />
    </DevelopmentRoot>
  ),
  {
    binding,
    descriptors: CORE_COMPONENT_DESCRIPTORS,
    surface: { name: "main" },
    telemetry,
  },
)
  .then((application) => {
    activeApplication = application;
  })
  .catch((error: unknown) => {
    console.error("Solid Native application startup failed.", error);
    void Promise.resolve().then(() => {
      throw error instanceof Error ? error : new Error(String(error));
    });
  });
