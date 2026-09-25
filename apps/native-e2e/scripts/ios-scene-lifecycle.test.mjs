import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("the physical app and generated starter share the scene lifecycle adapter", async () => {
  const app = await readFile(
    new URL("../ios/SolidNativeE2E/AppDelegate.swift", import.meta.url),
    "utf8",
  );
  const starter = await readFile(
    new URL(
      "../../../packages/cli/templates/react-native-0.87/ios/AppDelegate.swift",
      import.meta.url,
    ),
    "utf8",
  );
  const info = await readFile(
    new URL("../ios/SolidNativeE2E/Info.plist", import.meta.url),
    "utf8",
  );
  const sceneAdapter = (source) =>
    source.match(/class SolidNativeSceneDelegate:[\s\S]*?\n\}\n/u)?.[0];
  assert.ok(sceneAdapter(app));
  assert.equal(sceneAdapter(app), sceneAdapter(starter));
  for (const source of [app, starter]) {
    assert.doesNotMatch(source, /UIWindow\(frame:|applicationDidBecomeActive/u);
    assert.match(
      source,
      /didFinishLaunchingWithOptions[\s\S]*pendingLaunchOptions = launchOptions\s*return true/u,
    );
    assert.match(
      source,
      /connectScene[\s\S]*guard window == nil[\s\S]*options\.urlContexts\.first[\s\S]*runtimeLaunchOptions\[\.url\] = context\.url/u,
    );
    assert.match(
      source,
      /options\.userActivities[\s\S]*NSUserActivityTypeBrowsingWeb[\s\S]*runtimeLaunchOptions\[\.url\] = activity\.webpageURL/u,
    );
    assert.match(source, /UIWindow\(windowScene: scene\)/u);
    assert.match(
      source,
      /disconnectScene[\s\S]*guard window\?\.windowScene === scene[\s\S]*solidNativeApplication\?\.stop\(\)[\s\S]*reactNativeFactory = nil[\s\S]*window = nil/u,
    );
    assert.match(source, /sceneDidBecomeActive[\s\S]*activateScene\(scene\)/u);
    assert.match(
      source,
      /openURLContexts[\s\S]*\.openInPlace: context\.options\.openInPlace[\s\S]*open: context\.url, options: options/u,
    );
    assert.match(
      source,
      /continue userActivity[\s\S]*NSUserActivityTypeBrowsingWeb[\s\S]*application\(UIApplication\.shared, open: url\)/u,
    );
  }
  assert.match(info, /UIApplicationSupportsMultipleScenes<\/key>\s*<false\/>/u);
  assert.match(info, /UIWindowSceneSessionRoleApplication/u);
  assert.match(info, /\$\(PRODUCT_MODULE_NAME\)\.SolidNativeSceneDelegate/u);
});
