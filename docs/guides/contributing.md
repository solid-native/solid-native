# Contributing

Solid Native is in technical preview. Contributions that strengthen reliability, expand native platform coverage, or improve developer experience are welcome.

## Development setup

Requires **Node.js 22+** (22, 24, or 26) and **pnpm 12.23+**:

```sh
git clone https://github.com/solid-native/solid-native.git
cd solid-native
pnpm install --frozen-lockfile
```

## Verification gates

Run the full repository gate before opening a pull request:

```sh
pnpm run ci:verify
```

`ci:verify` runs formatting, dependency license verification, host-contract boundary checks, TypeScript builds, isolated tarball packing (`packages:verify`), type checks, and all deterministic unit/integration suites.

Individual commands while iterating:

```sh
pnpm build
pnpm check
pnpm test
pnpm format
pnpm docs:build
```

To verify the full generated starter workflow outside the workspace:

```sh
pnpm run starter:verify
pnpm run starter:verify -- --platform all --native-build
```

## Repository layout

| Directory                | Contents                                                            |
| :----------------------- | :------------------------------------------------------------------ |
| `packages/compiler`      | Babel-free OXC Solid 2 universal TSX compiler & source-map composer |
| `packages/renderer`      | Solid 2 custom universal renderer with atomic commit batching       |
| `packages/host-contract` | Versioned JS/native mutation, event, and worklet ABI                |
| `packages/fabric-host`   | C++/JSI Fabric host runtime (`CADisplayLink` / `Choreographer`)     |
| `packages/core`          | Core native UI components & `StyleSheet`                            |
| `packages/navigation`    | TanStack Router + native stacks, tabs, headers, and sheets          |
| `packages/animation`     | UI-thread worklet graph compiler & native animation hooks           |
| `packages/devtools`      | On-device DevTools HUD & UI Tree highlight overlay                  |
| `packages/observability` | Causal timeline, OpenTelemetry & Sentry exporters                   |
| `packages/testing`       | In-memory Fabric host (`renderNative`) & OXC Node test loader       |
| `packages/cli`           | `sn` (`solid-native`) CLI, codegen, doctor, and release checks      |
| `apps/native-e2e`        | Physical-device iOS & Android integration harness                   |

## Engineering principles

- **Keep Solid APIs backend-neutral:** never leak React or a single React Native version into public `@solidnative-dev/*` APIs.
- **Prove deterministically first:** cover renderer and lifecycle contracts in `@solidnative-dev/testing` before qualifying on physical hardware.
- **Treat cleanup and accessibility as core:** every native resource binds to a Solid owner (`onCleanup`), and accessibility roles/states are first-class.
- **Keep dependencies lean:** every new dependency requires license review (`pnpm licenses:verify`).
