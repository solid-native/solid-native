# Status & Benchmarks

Solid Native is in **Beta**. The full stack—compiler, transactional renderer, Fabric host, TanStack native navigation, 120 Hz worklets, DevTools, and CLI—runs end-to-end on physical iOS and Android hardware.

## Current toolchain pins

| Layer               | Verified version                                                     |
| ------------------- | -------------------------------------------------------------------- |
| **Solid**           | `solid-js` / `@solidjs/universal` `2.0.4`                            |
| **Native backend**  | React Native `0.88.1` (Fabric, Hermes HBC 99, New Architecture)      |
| **Navigation**      | `@tanstack/router-core` `1.171.26` + `react-native-screens` `4.27.0` |
| **Package manager** | `pnpm@12.23.0` · Node `22` / `24` / `26`                             |

## Physical-device proofs

| Suite                           | Hardware                     | Result                                                                                                      |
| ------------------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **120 Hz UI-thread worklets**   | iPhone 17 Pro (`iOS 27.2.1`) | **601 frames**, **600/600** locked 120 Hz intervals (`0` dropped, `p50/p95/p99 = 8.335 ms`, max `8.367 ms`) |
| **Virtualized list scroll**     | iPhone 17 Pro (`iOS 27.2.1`) | **98.61 fps**, **0** system or application hitches (`47.4 s`)                                               |
| **Native tabs & sheets**        | iPhone 17 Pro (`iOS 27.2.1`) | **PASSED** (`58.7 s`, `0` failures, full causal ownership)                                                  |
| **DevTools + visual highlight** | iPhone 17 Pro (`iOS 27.2.1`) | **PASSED** (`69.3 s`, live Fabric bounds overlay + prod bundle strip verified)                              |
| **Packed external starter**     | iPhone 17 Pro & Pixel 9a     | **PASSED** (`sn create` + `add navigation`, Release APK/AAB & signed `.app`)                                |

## What's ready vs. what's next

- **Working today:** Core UI primitives, OXC Metro compiler, Fabric JSI host, TanStack native stacks/tabs/sheets, 120 Hz worklets & gestures, 11 platform API packages, on-device DevTools & causal tracing, and CLI (`create`, `add navigation`, `doctor`, `build`, `run`, `bundle verify`).
- **Published on npm (`0.1.0-beta.0`, MIT):** All 27 `@solidnative-dev/*` packages are publicly installable via `@solidnative-dev/cli` (`sn create`, `add navigation`, `doctor`, `test`, `build`, `run`, `bundle`) with tokenless OIDC Trusted Publishing and Sigstore provenance.
- **Up next:** Expanding Pixel 9a `0.88.1` requalification parity alongside iPhone 17 Pro, adding `create-solid-native`, vector icons/SVG, permissions, biometrics/auth, and Expo Modules Core interop evaluation.
