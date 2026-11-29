import assert from "node:assert/strict";
import test from "node:test";

import {
  REACT_NATIVE_0_88_RELEASE,
  VERIFIED_REACT_NATIVE_RELEASE,
  assertVerifiedReactNativePlatform,
} from "@solidnative-dev/react-native-compat";

test("keeps package, runtime, and Hermes release identities explicit", () => {
  assert.equal(VERIFIED_REACT_NATIVE_RELEASE, REACT_NATIVE_0_88_RELEASE);
  assert.deepEqual(REACT_NATIVE_0_88_RELEASE, {
    packageVersion: "0.88.1",
    runtimeVersion: "0.88.1",
    runtimeVersionParts: { major: 0, minor: 88, patch: 1 },
    hermesCompilerVersion: "260318099.0.5",
    hermesBytecodeVersion: 99,
  });
  assert.equal(Object.isFrozen(REACT_NATIVE_0_88_RELEASE), true);
  assert.equal(
    Object.isFrozen(REACT_NATIVE_0_88_RELEASE.runtimeVersionParts),
    true,
  );
});

test("recognizes Android and iOS only on the verified normalized runtime", () => {
  assert.deepEqual(
    assertVerifiedReactNativePlatform(
      {
        reactNativeVersion: { major: 0, minor: 88, patch: 1 },
        Version: 36,
      },
      "Native test",
    ),
    { platform: "android", runtimeVersion: "0.88.1" },
  );
  assert.deepEqual(
    assertVerifiedReactNativePlatform(
      {
        reactNativeVersion: { major: 0, minor: 88, patch: 1 },
        systemName: "iOS",
      },
      "Native test",
    ),
    { platform: "ios", runtimeVersion: "0.88.1" },
  );
});

test("rejects runtime drift and malformed platform constants", () => {
  assert.throws(
    () =>
      assertVerifiedReactNativePlatform(
        {
          reactNativeVersion: { major: 0, minor: 89, patch: 0 },
          Version: 36,
        },
        "Native test",
      ),
    /Native test is verified only with React Native runtime 0\.88\.1; received 0\.89\.0/u,
  );
  assert.throws(
    () =>
      assertVerifiedReactNativePlatform(
        {
          reactNativeVersion: { major: 0, minor: 88, patch: 1 },
        },
        "Native test",
      ),
    /did not identify an Android or iOS runtime/u,
  );
  assert.throws(
    () =>
      assertVerifiedReactNativePlatform(
        {
          reactNativeVersion: { major: 0, minor: "88", patch: 1 },
          Version: 36,
        },
        "Native test",
      ),
    /reactNativeVersion\.minor must be a non-negative safe integer/u,
  );
});
