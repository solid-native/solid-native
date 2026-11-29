# Quickstart

Solid Native is in **Technical Preview** (all workspace packages are `0.0.0` and run from a source checkout while public npm packaging and licensing are finalized).

## Requirements

| Tool        | Version                              |
| ----------- | ------------------------------------ |
| **Node.js** | `^22.13.0`, `^24.3.0`, or `>=26.0.0` |
| **pnpm**    | `12.23.0` via Corepack               |
| **iOS**     | macOS + Xcode + CocoaPods            |
| **Android** | Android Studio + Android SDK / NDK   |

## 1. Clone and verify the workspace

```sh
git clone https://github.com/solid-native/solid-native.git
cd solid-native

corepack enable
corepack prepare pnpm@12.23.0 --activate
pnpm install --frozen-lockfile
pnpm ci:verify
```

`pnpm ci:verify` checks formatting, dependency licenses, native boundary rules, TypeScript builds across all 30 workspace projects, packed tarball installation, and unit tests.

## 2. Run the in-memory Solid renderer sandbox

Try the OXC compiler and transactional renderer locally without a simulator or phone:

```sh
pnpm --filter @solid-native/native-sandbox start
```

## 3. Generate and verify a fresh standalone app

To test the exact external user experience (`solid-native create`, `add navigation`, `doctor`, and Metro/OXC bundling) from packed tarballs:

```sh
pnpm run starter:verify

# Also compile Release Android + iOS projects on macOS:
pnpm run starter:verify -- --platform all --native-build
```

## 4. Inspect or run the native E2E app

```sh
node packages/cli/dist/bin.js doctor --cwd apps/native-e2e
node packages/cli/dist/bin.js build ios --cwd apps/native-e2e --dry-run
node packages/cli/dist/bin.js build android --cwd apps/native-e2e --dry-run
```

> [!TIP]
> **Deep dive:** For physical-device runner flags, signing setup, and release gates, see [Getting Started (Full Reference)](../getting-started.md) and [Developer Platform](../developer-platform.md).
