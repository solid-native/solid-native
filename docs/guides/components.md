# UI & Components

Solid Native components compile directly to native Fabric views through Solid 2's universal renderer. Signal updates patch only the affected native prop or text leaf—components never re-run on state changes.

## Basic component

```tsx
/** @jsxImportSource @solid-native/core */
import { createSignal } from "solid-js";
import {
  Button,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from "@solid-native/core";

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 24, gap: 16, justifyContent: "center" },
  title: { fontSize: 28, fontWeight: "700" },
  counter: { fontSize: 18 },
});

export function ProfileCard() {
  const [likes, setLikes] = createSignal(0);

  return (
    <SafeAreaView style={styles.screen}>
      <Text style={styles.title}>Solid Native</Text>
      <View>
        <Text style={styles.counter}>Likes: {likes()}</Text>
      </View>
      <Button title="Like" onPress={() => setLikes((n) => n + 1)} />
    </SafeAreaView>
  );
}
```

## Core UI primitives

Exported from `@solid-native/core`:

| Category               | Primitives                                                                          |
| ---------------------- | ----------------------------------------------------------------------------------- |
| **Layout & safe area** | `View`, `SafeAreaProvider`, `SafeAreaView`, `KeyboardAvoidingView`, `StatusBar`     |
| **Text & media**       | `Text`, `Image`, `ActivityIndicator`                                                |
| **Input & controls**   | `Button`, `Pressable`, `TextInput`, `TextInputFocusGroup`, `Switch`                 |
| **Scrolling & lists**  | `ScrollView`, `RefreshableScrollView`, `KeyboardAwareScrollView`, `VirtualizedList` |
| **Overlays & screens** | `Modal`, `Screen`, `ScreenStack`, `ScreenHeader`, `TabsHost`, `TabsScreen`          |
| **Styling**            | `StyleSheet.create`, `StyleSheet.compose`, `StyleSheet.flatten`, `absoluteFill`     |

## Platform packages

Native device capabilities ship as separate, React-free packages with typed Solid bindings:

| Package                        | Capability                                               |
| ------------------------------ | -------------------------------------------------------- |
| `@solid-native/storage`        | Bounded key-value persistence (`AsyncStorage` 3 backend) |
| `@solid-native/secure-storage` | iOS Keychain / Android Keystore secrets                  |
| `@solid-native/networking`     | Bounded HTTP requests, JSON resources, and SSE streams   |
| `@solid-native/camera`         | Native camera preview and capture                        |
| `@solid-native/notifications`  | Local & push notification permissions and events         |
| `@solid-native/dialogs`        | Native platform alerts and confirmation sheets           |
| `@solid-native/sharing`        | Native iOS/Android share sheet                           |
| `@solid-native/clipboard`      | Clipboard read/write                                     |
| `@solid-native/localization`   | Locale, RTL, and currency/region reactivity              |
| `@solid-native/accessibility`  | Screen-reader state, reduce-motion, and announcements    |
| `@solid-native/vibration`      | Haptic feedback and vibration patterns                   |

> [!TIP]
> **Deep dive:** See [Host Contract](../host-contract.md) for how props, text leaves, and events cross the Fabric boundary.
