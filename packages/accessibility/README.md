# `@solidnative-dev/accessibility`

Validated native accessibility preferences, announcements, and owner-scoped fine-grained Solid accessors. Drives React Native's Android `AccessibilityInfo` and iOS `AccessibilityManager` TurboModules directly without evaluating `AccessibilityInfo.js`.

## Installation

```sh
pnpm add @solidnative-dev/accessibility
```

No extra native dependency is required—uses React Native's built-in accessibility TurboModules.

## Usage

```ts
import { createReactNativeAccessibilityService } from "@solidnative-dev/accessibility/react-native";
import { createAccessibilityPreferences } from "@solidnative-dev/accessibility/solid";
import { getReactNativePlatformServices } from "@solidnative-dev/runtime/react-native";

const accessibility = createAccessibilityPreferences(
  createReactNativeAccessibilityService(),
  {
    appState: getReactNativePlatformServices(),
    onError: console.error,
  },
);

if (accessibility.reduceMotionEnabled()) {
  // Prefer reduced motion—can also be passed directly to createNativeViewAnimation.
}

accessibility.announce({
  message: "Draft saved",
  queue: true,
  priority: "default",
});
```

## Entrypoints

| Import                                        | Key exports                                                                                                                                                     |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@solidnative-dev/accessibility`              | `createAccessibilityService`, `AccessibilityService`, `AccessibilityPreferences`, `AccessibilityAnnouncement`, `ACCESSIBILITY_MAX_ANNOUNCEMENT_LENGTH` (`4096`) |
| `@solidnative-dev/accessibility/react-native` | `createReactNativeAccessibilityService`                                                                                                                         |
| `@solidnative-dev/accessibility/solid`        | `createAccessibilityPreferences`, `AccessibilityPreferencesController`, `AccessibilityPreferencesOptions`                                                       |

## Behavior & platform notes

- **Fine-grained preference accessors:** Common accessors cover `screenReaderEnabled`, `reduceMotionEnabled`, `invertColorsEnabled`, and `grayscaleEnabled`. The discriminated controller adds Android-specific (`highTextContrastEnabled`, `accessibilityServiceEnabled`) and iOS-specific (`boldTextEnabled`, `darkerSystemColorsEnabled`, `reduceTransparencyEnabled`, `prefersCrossFadeTransitions`) accessors.
- **Animation integration:** Pass `accessibility.reduceMotionEnabled` directly as the `reduceMotion` option to `createNativeViewAnimation` from `@solidnative-dev/animation`.
- **Startup & foreground refresh:** Initial loading starts after Solid component construction (tracked via `ready`) to avoid writing inside Solid 2 owned computations. Passing `appState` refreshes the snapshot once whenever the app returns from inactive to active (useful for iOS cross-fade preference, which has no native change event); you can also call `accessibility.refresh()` explicitly.
- **Platform differences & privacy:** Android ignores announcement `queue` and `priority`, and iOS returns the requested timeout unchanged. Preference changes emit `platform.accessibility.preference` causal events without recording preference names, values, or announcement text.
