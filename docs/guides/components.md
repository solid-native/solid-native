# UI & Components

Solid Native components compile directly to native Fabric views through Solid 2's universal renderer. Signal updates patch only the affected native prop or text leaf—components never re-run on state changes.

## Basic component

```tsx
/** @jsxImportSource @solidnative-dev/core */
import { createSignal } from "solid-js";
import {
  Button,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from "@solidnative-dev/core";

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

Exported from [`@solidnative-dev/core`](../../packages/core/README.md):

| Category               | Primitives                                                                          |
| ---------------------- | ----------------------------------------------------------------------------------- |
| **Layout & safe area** | `View`, `SafeAreaProvider`, `SafeAreaView`, `KeyboardAvoidingView`, `StatusBar`     |
| **Text & media**       | `Text`, `Image`, `ActivityIndicator`                                                |
| **Input & controls**   | `Button`, `Pressable`, `TextInput`, `TextInputFocusGroup`, `Switch`                 |
| **Scrolling & lists**  | `ScrollView`, `RefreshableScrollView`, `KeyboardAwareScrollView`, `VirtualizedList` |
| **Overlays & screens** | `Modal`, `Screen`, `ScreenStack`, `ScreenHeader`, `TabsHost`, `TabsScreen`          |
| **Styling**            | `StyleSheet.create`, `StyleSheet.compose`, `StyleSheet.flatten`, `absoluteFill`     |

## Platform packages

Native device capabilities ship as separate, React-free packages with typed Solid bindings (see [Authoring Packages](./authoring-packages.md) to build and publish your own):

| Package                                                                      | Capability                                               |
| ---------------------------------------------------------------------------- | -------------------------------------------------------- |
| [`@solidnative-dev/storage`](../../packages/storage/README.md)               | Bounded key-value persistence (`AsyncStorage` 3 backend) |
| [`@solidnative-dev/secure-storage`](../../packages/secure-storage/README.md) | iOS Keychain / Android Keystore secrets                  |
| [`@solidnative-dev/networking`](../../packages/networking/README.md)         | Bounded HTTP requests, JSON resources, and SSE streams   |
| [`@solidnative-dev/camera`](../../packages/camera/README.md)                 | Native camera preview and photo capture                  |
| [`@solidnative-dev/images`](../../packages/images/README.md)                 | Image dimensions, prefetching, and cache inspection      |
| [`@solidnative-dev/notifications`](../../packages/notifications/README.md)   | Local notification permissions, display, and events      |
| [`@solidnative-dev/dialogs`](../../packages/dialogs/README.md)               | Native platform alerts and confirmation sheets           |
| [`@solidnative-dev/sharing`](../../packages/sharing/README.md)               | Native iOS/Android share sheet                           |
| [`@solidnative-dev/clipboard`](../../packages/clipboard/README.md)           | Bounded, privacy-safe clipboard read/write               |
| [`@solidnative-dev/localization`](../../packages/localization/README.md)     | Startup locale and native RTL layout direction           |
| [`@solidnative-dev/accessibility`](../../packages/accessibility/README.md)   | Screen-reader state, reduce-motion, and announcements    |
| [`@solidnative-dev/vibration`](../../packages/vibration/README.md)           | Owner-scoped vibration patterns and haptic leases        |
