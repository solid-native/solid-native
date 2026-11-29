/** @jsxImportSource @solidnative-dev/core */
import "react-native/setup-env";

import { CORE_COMPONENT_DESCRIPTORS, Text, View } from "@solidnative-dev/core";
import { createDevelopmentSolidDiagnosticsController } from "@solidnative-dev/devtools/solid-diagnostics";
import {
  createCausalTelemetry,
  createCausalTimeline,
} from "@solidnative-dev/observability";
import { CausalComputation } from "@solidnative-dev/renderer";
import { createReactNativeCausalDebugTransport } from "@solidnative-dev/runtime/react-native-causal-debug";
import { startNativeApplication } from "@solidnative-dev/runtime";
import { createSignal, onCleanup } from "solid-js";

export const DIAGNOSTICS_COUNTER_NAME = "solid-native.diagnostics.counter";
export const DIAGNOSTICS_OUTPUT_NAME = "solid-native.diagnostics.output";
const UPDATE_INTERVAL_MS = 100;

function DiagnosticsProof() {
  const [count, setCount] = createSignal(0, {
    name: DIAGNOSTICS_COUNTER_NAME,
  });

  const interval = setInterval(() => {
    setCount((value) => value + 1);
  }, UPDATE_INTERVAL_MS);
  onCleanup(() => clearInterval(interval));

  return (
    <View
      accessible
      accessibilityLabel="Solid Native diagnostics physical proof"
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <CausalComputation name={DIAGNOSTICS_OUTPUT_NAME}>
        <Text accessibilityRole="header" style={{ fontSize: 24 }}>
          Diagnostics count: {count()}
        </Text>
      </CausalComputation>
    </View>
  );
}

const timeline = createCausalTimeline();
const telemetry = createCausalTelemetry({ sink: timeline.sink });
let activeApplication:
  Awaited<ReturnType<typeof startNativeApplication>> | undefined;
createReactNativeCausalDebugTransport(timeline, {
  reportError: (error) =>
    console.error("SOLID_NATIVE_DIAGNOSTICS_TRANSPORT_FAILED", error),
  solidDiagnostics: createDevelopmentSolidDiagnosticsController(),
  snapshotTree: () =>
    activeApplication === undefined || activeApplication.root.disposed
      ? undefined
      : activeApplication.root.snapshotTree(),
});

void startNativeApplication(() => <DiagnosticsProof />, {
  descriptors: CORE_COMPONENT_DESCRIPTORS,
  surface: { name: "solid-diagnostics-physical-proof" },
  telemetry,
})
  .then((application) => {
    activeApplication = application;
    console.log("SOLID_NATIVE_DIAGNOSTICS_READY");
  })
  .catch((error: unknown) => {
    console.error("SOLID_NATIVE_DIAGNOSTICS_FAILED", error);
    void Promise.resolve().then(() => {
      throw error instanceof Error ? error : new Error(String(error));
    });
  });
