# Native Modules & Compatibility

Solid Native reuses React Native's native autolinking, Codegen, TurboModules, and Fabric component infrastructure—without loading React at runtime.

## What works out of the box

React Native packages fall into three clear categories in Solid Native:

| Package category                                                          | Works directly? | How Solid Native integrates it                                     |
| :------------------------------------------------------------------------ | :-------------- | :----------------------------------------------------------------- |
| **Pure native TurboModules** (storage, biometrics, crypto, notifications) | **Yes**         | Autolinked normally; call via generated typed Solid bindings       |
| **Native Fabric components** (screens, safe area, camera, maps)           | **Yes**         | Autolinked natively; exposed via typed Solid descriptors           |
| **React JS wrappers & UI kits** (importing `react` or React hooks)        | **No**          | Replace the thin JS layer with a Solid adapter (`@solid-native/*`) |

## Generating typed Solid bindings

`solid-native generate` scans your app's `specs/` directory and requested third-party libraries for React Native Codegen specs, then emits a typed Solid TypeScript binding file—with zero React imports:

```sh
solid-native generate \
  --platform all \
  --solid-library @react-native-async-storage/async-storage
```

To scaffold an owner-safe Solid adapter around a generated TurboModule:

```sh
solid-native adapter create RNAsyncStorage \
  --library @react-native-async-storage/async-storage \
  --output adapters/RNAsyncStorage.ts
```

## Auditing library compatibility

Check your project's native dependencies and verify every declared compatibility claim against installed packages and native autolinking:

```sh
solid-native compatibility check
solid-native compatibility check --platform ios --json
```

The compatibility check confirms that:

- Every claimed TurboModule or Fabric component matches an installed native spec.
- Production bundles stay 100% free of `react` or React-wrapped JS barrels (`solid-native bundle sources`).
- Native build compatibility fingerprints stay deterministic across iOS and Android releases.

## First-party native packages

Common mobile capabilities already ship as owner-safe Solid adapters with zero React runtime imports:

- **Storage & secrets:** `@solid-native/storage`, `@solid-native/secure-storage`
- **Networking & links:** `@solid-native/networking`, `@solid-native/linking`, `@solid-native/sharing`
- **Media & device:** `@solid-native/camera`, `@solid-native/images`, `@solid-native/notifications`, `@solid-native/vibration`
- **UI & system:** `@solid-native/navigation`, `@solid-native/dialogs`, `@solid-native/clipboard`, `@solid-native/localization`, `@solid-native/accessibility`
