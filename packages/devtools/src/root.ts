import type { Element as SolidElement } from "solid-js";
import type {
  CausalTimeline,
  TreeDebugSnapshot,
} from "@solidnative-dev/observability";

import type {
  DevelopmentErrorController,
  DevelopmentErrorSnapshot,
} from "./index.js";
import type { ReactNativeDevelopmentErrorBridgeOptions } from "./react-native.js";
import type { DevelopmentNetworkInspector } from "./network.js";
import type { DevelopmentSolidDiagnosticsController } from "./solid-diagnostics.js";
import type { DevelopmentTreeMeasureProvider } from "./tree-solid.js";

export interface DevelopmentRootNetworkPanelOptions {
  readonly initiallyOpen?: boolean;
  readonly maxVisibleRequests?: number;
}

export interface DevelopmentRootCausalPanelOptions {
  readonly initiallyOpen?: boolean;
  readonly maxVisibleOperations?: number;
  readonly maxVisibleTreeNodes?: number;
}

export interface DevelopmentRootTreePanelOptions {
  readonly initiallyOpen?: boolean;
  readonly maxVisibleNodes?: number;
}

export interface DevelopmentRootProps {
  readonly children: SolidElement;
  /** Uses an internal bounded controller when omitted. */
  readonly controller?: DevelopmentErrorController;
  readonly errorBridgeOptions?: ReactNativeDevelopmentErrorBridgeOptions;
  /** Adds the native network badge/panel in development builds only. */
  readonly networkInspector?: DevelopmentNetworkInspector | undefined;
  readonly networkPanelOptions?: DevelopmentRootNetworkPanelOptions;
  /** Adds the manually refreshed causal graph inspector in development builds only. */
  readonly causalTimeline?: CausalTimeline | undefined;
  /** Enriches the causal panel with manual Solid attribution capture. */
  readonly solidDiagnostics?: DevelopmentSolidDiagnosticsController | undefined;
  /** Adds a manually refreshed, value-free live UI tree inspector in development builds only. */
  readonly snapshotTree?: (() => TreeDebugSnapshot | undefined) | undefined;
  /** Measures a mounted element node by handle to visually highlight its screen bounds in development builds only. */
  readonly measureTreeNode?: DevelopmentTreeMeasureProvider | undefined;
  readonly causalPanelOptions?: DevelopmentRootCausalPanelOptions;
  readonly treePanelOptions?: DevelopmentRootTreePanelOptions;
  /** Stack text is visible by default and may contain application data. */
  readonly showStack?: boolean;
  readonly onDismiss?: (error: DevelopmentErrorSnapshot) => unknown;
}

/**
 * Production pass-through selected by `@solidnative-dev/metro`. Development
 * builds resolve the same public entry point to the full diagnostic root.
 */
export function DevelopmentRoot(props: DevelopmentRootProps): SolidElement {
  return props.children;
}
