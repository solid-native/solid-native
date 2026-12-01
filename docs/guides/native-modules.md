# Native Modules & Compatibility

Solid Native reuses React Native's native autolinking, Codegen, TurboModules, and Fabric component infrastructure—without loading React at runtime.

## What works out of the box

React Native packages fall into three clear categories in Solid Native:

| Package category                                                          | Works directly? | How Solid Native integrates it                                        |
| :------------------------------------------------------------------------ | :-------------- | :-------------------------------------------------------------------- |
| **Pure native TurboModules** (storage, biometrics, crypto, notifications) | **Yes**         | Autolinked normally; call via generated typed Solid bindings          |
| **Native Fabric components** (screens, safe area, camera, maps)           | **Yes**         | Autolinked natively; exposed via typed Solid descriptors              |
| **React JS wrappers & UI kits** (importing `react` or React hooks)        | **No**          | Replace the thin JS layer with a Solid adapter (`@solidnative-dev/*`) |

## Generating typed Solid bindings

`sn generate` scans your app's `specs/` directory and requested third-party libraries for React Native Codegen specs, then emits a typed Solid TypeScript binding file—with zero React imports:

```sh
sn generate \
  --platform all \
  --solid-library @react-native-async-storage/async-storage
```

To scaffold an owner-safe Solid adapter around a generated TurboModule:

```sh
sn adapter create RNAsyncStorage \
  --library @react-native-async-storage/async-storage \
  --output adapters/RNAsyncStorage.ts
```

## Auditing library compatibility

Check your project's native dependencies and verify every declared compatibility claim against installed packages and native autolinking:

```sh
sn compatibility check
sn compatibility check --platform ios --json
```

The compatibility check confirms that:

- Every claimed TurboModule or Fabric component matches an installed native spec.
- Production bundles stay 100% free of `react` or React-wrapped JS barrels (`sn bundle sources`).
- Native build compatibility fingerprints stay deterministic across iOS and Android releases.

## First-party native packages

Common mobile capabilities already ship as owner-safe Solid adapters with zero React runtime imports:

- **Storage & secrets:** [`@solidnative-dev/storage`](../../packages/storage/README.md), [`@solidnative-dev/secure-storage`](../../packages/secure-storage/README.md)
- **Networking & sharing:** [`@solidnative-dev/networking`](../../packages/networking/README.md), [`@solidnative-dev/sharing`](../../packages/sharing/README.md) (outgoing deep links live in [`@solidnative-dev/core`](../../packages/core/README.md) / [`@solidnative-dev/runtime`](../../packages/runtime/README.md))
- **Media & device:** [`@solidnative-dev/camera`](../../packages/camera/README.md), [`@solidnative-dev/images`](../../packages/images/README.md), [`@solidnative-dev/notifications`](../../packages/notifications/README.md), [`@solidnative-dev/vibration`](../../packages/vibration/README.md)
- **UI & system:** [`@solidnative-dev/navigation`](../../packages/navigation/README.md), [`@solidnative-dev/dialogs`](../../packages/dialogs/README.md), [`@solidnative-dev/clipboard`](../../packages/clipboard/README.md), [`@solidnative-dev/localization`](../../packages/localization/README.md), [`@solidnative-dev/accessibility`](../../packages/accessibility/README.md)

To build and publish your own Solid Native package or adapter around a third-party native library, see [Authoring Packages](./authoring-packages.md).
