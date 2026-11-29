import {
  createComponent,
  onCleanup,
  type Element as SolidElement,
} from "solid-js";

import { createDevelopmentErrorController } from "./index.js";
import { installReactNativeDevelopmentErrorBridge } from "./react-native.js";
import type { DevelopmentRootProps } from "./root.js";
import { DevelopmentErrorOverlay, DevelopmentNetworkPanel } from "./solid.js";
import { DevelopmentCausalPanel } from "./causal-solid.js";
import { DevelopmentTreePanel } from "./tree-solid.js";

/** Development implementation selected only by the Solid Native Metro resolver. */
export function DevelopmentRoot(props: DevelopmentRootProps): SolidElement {
  const controller = props.controller ?? createDevelopmentErrorController();
  const bridge =
    props.errorBridgeOptions === undefined
      ? installReactNativeDevelopmentErrorBridge(controller)
      : installReactNativeDevelopmentErrorBridge(
          controller,
          props.errorBridgeOptions,
        );
  onCleanup(() => bridge.remove());

  return createComponent(DevelopmentErrorOverlay, {
    controller,
    get children() {
      const application =
        props.causalTimeline !== undefined
          ? createComponent(DevelopmentCausalPanel, {
              timeline: props.causalTimeline,
              ...(props.solidDiagnostics === undefined
                ? {}
                : { solidDiagnostics: props.solidDiagnostics }),
              ...(props.snapshotTree === undefined
                ? {}
                : { snapshotTree: props.snapshotTree }),
              ...(props.measureTreeNode === undefined
                ? {}
                : { measureTreeNode: props.measureTreeNode }),
              get children() {
                return props.children;
              },
              ...(props.causalPanelOptions?.initiallyOpen === undefined
                ? {}
                : {
                    initiallyOpen: props.causalPanelOptions.initiallyOpen,
                  }),
              ...(props.causalPanelOptions?.maxVisibleOperations === undefined
                ? {}
                : {
                    maxVisibleOperations:
                      props.causalPanelOptions.maxVisibleOperations,
                  }),
              ...(props.causalPanelOptions?.maxVisibleTreeNodes === undefined
                ? {}
                : {
                    maxVisibleTreeNodes:
                      props.causalPanelOptions.maxVisibleTreeNodes,
                  }),
            })
          : props.snapshotTree !== undefined
            ? createComponent(DevelopmentTreePanel, {
                snapshotTree: props.snapshotTree,
                ...(props.measureTreeNode === undefined
                  ? {}
                  : { measureTreeNode: props.measureTreeNode }),
                get children() {
                  return props.children;
                },
                ...(props.treePanelOptions?.initiallyOpen === undefined
                  ? {}
                  : { initiallyOpen: props.treePanelOptions.initiallyOpen }),
                ...(props.treePanelOptions?.maxVisibleNodes === undefined
                  ? {}
                  : {
                      maxVisibleNodes: props.treePanelOptions.maxVisibleNodes,
                    }),
              })
            : props.children;
      if (props.networkInspector === undefined) return application;
      return createComponent(DevelopmentNetworkPanel, {
        inspector: props.networkInspector,
        children: application,
        ...(props.networkPanelOptions?.initiallyOpen === undefined
          ? {}
          : { initiallyOpen: props.networkPanelOptions.initiallyOpen }),
        ...(props.networkPanelOptions?.maxVisibleRequests === undefined
          ? {}
          : {
              maxVisibleRequests: props.networkPanelOptions.maxVisibleRequests,
            }),
      });
    },
    ...(props.showStack === undefined ? {} : { showStack: props.showStack }),
    ...(props.onDismiss === undefined ? {} : { onDismiss: props.onDismiss }),
  });
}
