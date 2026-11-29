# CLI, Bundling & Releases

`@solid-native/cli` manages project scaffolding, Babel-free Metro bundling, native iOS/Android builds, testing, diagnostics, and verifiable releases.

## Command reference

| Command                            | Purpose                                                         |
| :--------------------------------- | :-------------------------------------------------------------- |
| `solid-native create <name>`       | Scaffold a new app with visible `ios/` and `android/` projects  |
| `solid-native add navigation`      | Add TanStack Router + native `react-native-screens` & patch     |
| `solid-native doctor`              | Verify Node, pnpm, Xcode/Android toolchains, Fabric, and Hermes |
| `solid-native start`               | Start Metro with the Babel-free OXC Solid 2 transformer         |
| `solid-native run ios\|android`    | Build, install, and launch on simulator, emulator, or device    |
| `solid-native build ios\|android`  | Compile native Release or Debug artifacts                       |
| `solid-native test`                | Run TSX component and unit tests via Node + OXC loader          |
| `solid-native generate`            | Generate typed Solid bindings from React Native Codegen specs   |
| `solid-native compatibility check` | Audit native library compatibility claims                       |
| `solid-native bundle ios\|android` | Build Hermes production bundle + verifiable manifest            |
| `solid-native fingerprint`         | Compute native binary compatibility SHA-256 fingerprints        |
| `solid-native logs` / `open`       | Stream filtered device logs or dispatch deep links              |
| `solid-native debug ...`           | Capture and inspect device causal traces and UI trees           |
| `solid-native release ...`         | Create, sign, and verify release envelopes                      |

Every mutating or device-executing command supports `--dry-run` and `--json` for predictable CI scripting.

## Babel-free Metro configuration

Solid Native replaces Babel inside Metro with a compiled OXC Solid 2 transform worker and strict Solid resolver:

```js
const { getDefaultConfig, mergeConfig } = require("@react-native/metro-config");
const {
  createSolidNativeFullReloadPattern,
  createSolidNativeMetroResolver,
  solidNativeTransformWorkerPath,
} = require("@solid-native/metro");

module.exports = mergeConfig(getDefaultConfig(__dirname), {
  transformerPath: solidNativeTransformWorkerPath,
  resolver: {
    resolveRequest: createSolidNativeMetroResolver(__dirname),
    unstable_forceFullRefreshPatterns: [
      createSolidNativeFullReloadPattern(__dirname),
    ],
  },
});
```

## Verifying production bundles & releases

Verify that a release bundle contains zero `react` or DevTools imports and matches its manifest digest:

```sh
# 1. Build bundle + manifest
solid-native bundle ios --output build/ios

# 2. Verify bundle integrity & source-map exclusions
solid-native bundle verify build/ios/solid-native-bundle.json
solid-native bundle sources build/ios/index.ios.bundle.map \
  --forbid-containing "node_modules/react/" \
  --forbid-containing "@solid-native/devtools"

# 3. Compute native compatibility fingerprint
solid-native fingerprint --platform all
```

For production distribution, `solid-native release create`, `sign`, and `verify-signature` bind the JS bundle manifest, compiled `.ipa`/`.apk`/`.aab`, Android signing certificates, and native compatibility fingerprint into one cryptographically verifiable envelope.
