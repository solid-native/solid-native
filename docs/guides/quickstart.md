# Quickstart

Solid Native **`0.1.0-alpha.0`** is published on npm under `@solidnative-dev/*` (MIT license, Technical Preview).

## Requirements

| Tool        | Version                              |
| ----------- | ------------------------------------ |
| **Node.js** | `^22.13.0`, `^24.3.0`, or `>=26.0.0` |
| **pnpm**    | `12.23.0` via Corepack               |
| **iOS**     | macOS + Xcode + CocoaPods            |
| **Android** | Android Studio + Android SDK / NDK   |

## 1. Create a new app

```sh
pnpm dlx --package=@solidnative-dev/cli@alpha sn create MyApp
cd MyApp
pnpm install
```

This generates a standalone project with visible `ios/` and `android/` folders, the Babel-free OXC Metro config, and an example Solid 2 app.

## 2. Verify your environment & run tests

```sh
# Check Node, pnpm, Xcode/Android toolchains, Fabric, and Hermes
pnpm sn doctor

# Run TSX component tests in Node (no simulator needed)
pnpm sn test
```

## 3. Start Metro and run natively

```sh
# Start the Babel-free OXC Metro dev server
pnpm sn start

# In another terminal, build & launch on iOS or Android
pnpm sn run ios
pnpm sn run android
```

## 4. Add native navigation (optional)

```sh
pnpm sn add navigation
```

This installs `@solidnative-dev/navigation`, `react-native-screens`, and applies the verified native patch in `pnpm-workspace.yaml`.

## Developing from source

To contribute to the monorepo itself:

```sh
git clone https://github.com/solid-native/solid-native.git
cd solid-native
pnpm install --frozen-lockfile
pnpm ci:verify
```
