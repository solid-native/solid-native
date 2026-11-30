# ADR 0001: React Native lower half as the first host backend

- Status: Accepted
- Date: 2026-08-19 (accepted 2026-11-30)

## Context

A complete native platform needs a JavaScript engine, interop layer, layout, native components, mounting, modules, platform build integration, and years of platform-specific behavior. Reimplementing all of that before validating Solid's rendering model would delay useful evidence.

NativeScript already supports Solid 2 and is valuable prior art, but using it as the only foundation would make the product a NativeScript flavor rather than establish the desired React Native ecosystem and runtime compatibility path.

React Native's lower-level implementation provides Hermes, JSI, Yoga, Fabric, native views, TurboModules, and Codegen under permissive open-source licensing. Fabric is nevertheless shaped around React/Fiber and is not a stable framework-neutral API.

## Decision

Use a pinned React Native release line as the first native backend. Adapt or extract the lower-level runtime behind a Solid-owned, versioned host contract. Do not expose Fabric or React types in application-facing packages.

Use NativeScript as a reference renderer and consider it as a later backend for the same contract.

## Consequences

Benefits:

- Fastest path to real native views and production-proven platform behavior
- Potential compatibility with TurboModules and Fabric Native Components
- Reuse of Hermes, Yoga, build integration, and native core components
- Concrete benchmark comparison against ordinary React Native

Costs:

- Upstream internals may change frequently
- Some Fabric assumptions may be inseparable from Fiber
- Compatibility requires a strict tested version matrix
- The project must retain license notices and conduct trademark/legal review
- A future standalone backend may still be necessary

## Validation

Completed (2026-11-29):

- `@solidnative-dev/fabric-host` mounts, updates, reorders, receives events,
  measures, and tears down native Fabric trees without React or Solid in the
  bundle, verified in Release builds on both physical iPhone 17 Pro (iOS 27.2.1)
  and physical Pixel 9a (Android 17).
- The entire backend upgraded from React Native `0.87.0` (Hermes HBC 98) to
  `0.88.1` (Hermes HBC 99) behind the 36-header `react-native-boundary.json`
  seam with zero behavioral C++, Objective-C++, Swift, Kotlin, or CMake changes.
