# `@solidnative-dev/vibration`

Bounded, owner-safe vibration leases for Solid Native applications. Calls React Native's `Vibration` TurboModule directly without loading `Libraries/Vibration/Vibration.js`.

## Installation

```sh
pnpm add @solidnative-dev/vibration
```

On Android, declare the vibration permission in `AndroidManifest.xml`:

```xml
<uses-permission android:name="android.permission.VIBRATE" />
```

## Usage

```ts
import { createReactNativeVibrationService } from "@solidnative-dev/vibration/react-native";
import { createVibrationController } from "@solidnative-dev/vibration/solid";

const vibration = createVibrationController(
  createReactNativeVibrationService(),
);

vibration.vibrate({ durationMs: 80 });

const lease = vibration.vibrate({
  pattern: [
    { delayMs: 0, durationMs: 60 },
    { delayMs: 90, durationMs: 120 },
  ],
  repeat: true,
});

lease.cancel();
```

## Entrypoints

| Import                                    | Key exports                                                                                                                                                                                                                      |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@solidnative-dev/vibration`              | `createVibrationService`, `VibrationService`, `VibrationRequest`, `VibrationSegment`, `VibrationHandle`, `VIBRATION_DEFAULT_DURATION_MS` (`400`), `VIBRATION_MAX_DURATION_MS` (`60000`), `VIBRATION_MAX_PATTERN_SEGMENTS` (`64`) |
| `@solidnative-dev/vibration/react-native` | `createReactNativeVibrationService`                                                                                                                                                                                              |
| `@solidnative-dev/vibration/solid`        | `createVibrationController`, `SolidVibrationController`, `VibrationOwnerDisposedError`                                                                                                                                           |

## Behavior & platform notes

- **Revocable leases & owner cleanup:** Starting a new vibration cancels the previous lease, while cancelling an older lease cannot stop newer feedback from another Solid owner. Disposing the current Solid owner cancels only that owner's active lease so repeating patterns never outlive a screen.
- **Platform behavior:** Android plays a single native waveform. Because iOS exposes a fixed system pulse, the iOS adapter schedules pulse timing using each segment's duration as spacing before the next pulse; cancellation prevents future pulses but cannot interrupt one already playing.
- **Bounds:** Single durations (up to 60 s), segment count (up to 64), and total cycle length (up to 300 s) are validated before crossing the native boundary.
