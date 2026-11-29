import assert from "node:assert/strict";
import { isAbsolute } from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const {
  createSolidNativeFullReloadPattern,
  createSolidNativeMetroResolver,
  solidNativeTransformWorkerPath,
} = require("@solidnative-dev/metro");

test("exports a resolvable Metro transform worker", () => {
  assert.equal(isAbsolute(solidNativeTransformWorkerPath), true);
  assert.deepEqual(
    Object.keys(require(solidNativeTransformWorkerPath)).sort(),
    ["getCacheKey", "transform"],
  );
});

test("canonicalizes Metro imports onto one browser Solid runtime", () => {
  const resolveRequest = createSolidNativeMetroResolver(
    fileURLToPath(new URL("../../../apps/native-e2e", import.meta.url)),
  );
  const requested = [];
  const context = {
    dev: false,
    resolveRequest(_context, moduleName) {
      requested.push(moduleName);
      return moduleName;
    },
  };

  resolveRequest(context, "solid-js", "android");
  resolveRequest(context, "@solidjs/signals", "android");
  resolveRequest(context, "@solidjs/signals/attribution", "android");
  resolveRequest(context, "@solidjs/universal", "android");
  resolveRequest(context, "@solidnative-dev/renderer", "android");

  assert.match(requested[0], /solid-js\/dist\/solid\.js$/);
  assert.match(requested[1], /@solidjs\/signals\/dist\/prod\/index\.js$/);
  assert.match(requested[2], /@solidjs\/signals\/dist\/prod\/attribution\.js$/);
  assert.match(requested[3], /@solidjs\/universal\/dist\/universal\.js$/);
  assert.equal(requested[4], "@solidnative-dev/renderer");

  const developmentContext = { ...context, dev: true };
  resolveRequest(developmentContext, "solid-js", "ios");
  resolveRequest(developmentContext, "solid-js/attribution", "ios");
  resolveRequest(developmentContext, "@solidjs/signals", "ios");
  resolveRequest(developmentContext, "@solidjs/signals/attribution", "ios");
  resolveRequest(developmentContext, "@solidjs/universal", "ios");

  assert.match(requested[5], /solid-js\/dist\/solid\.dev\.js$/);
  assert.match(requested[6], /solid-js\/dist\/attribution\.js$/);
  assert.match(requested[7], /@solidjs\/signals\/dist\/dev\.js$/);
  assert.match(requested[8], /@solidjs\/signals\/dist\/dev\.attribution\.js$/);
  assert.match(requested[9], /@solidjs\/universal\/dist\/universal\.dev\.js$/);
});

test("loads the diagnostic root only for development bundles", () => {
  const resolveRequest = createSolidNativeMetroResolver(
    fileURLToPath(new URL("../../../apps/native-e2e", import.meta.url)),
  );
  const productionRoot = fileURLToPath(
    new URL("../../devtools/dist/root.js", import.meta.url),
  );
  const context = {
    dev: false,
    resolveRequest(_context, moduleName) {
      assert.equal(moduleName, "@solidnative-dev/devtools/root");
      return { type: "sourceFile", filePath: productionRoot };
    },
  };

  assert.deepEqual(
    resolveRequest(context, "@solidnative-dev/devtools/root", "android"),
    { type: "sourceFile", filePath: productionRoot },
  );
  assert.deepEqual(
    resolveRequest(
      { ...context, dev: true },
      "@solidnative-dev/devtools/root",
      "ios",
    ),
    {
      type: "sourceFile",
      filePath: fileURLToPath(
        new URL("../../devtools/dist/root-development.js", import.meta.url),
      ),
    },
  );
  assert.throws(
    () =>
      resolveRequest(
        {
          dev: true,
          resolveRequest: () => "@solidnative-dev/devtools/root",
        },
        "@solidnative-dev/devtools/root",
        "android",
      ),
    /reviewed production shim/u,
  );
});

test("loads Solid diagnostics capture only for development bundles", () => {
  const resolveRequest = createSolidNativeMetroResolver(
    fileURLToPath(new URL("../../../apps/native-e2e", import.meta.url)),
  );
  const productionService = fileURLToPath(
    new URL("../../devtools/dist/solid-diagnostics.js", import.meta.url),
  );
  const context = {
    dev: false,
    resolveRequest(_context, moduleName) {
      assert.equal(moduleName, "@solidnative-dev/devtools/solid-diagnostics");
      return { type: "sourceFile", filePath: productionService };
    },
  };

  assert.deepEqual(
    resolveRequest(
      context,
      "@solidnative-dev/devtools/solid-diagnostics",
      "android",
    ),
    { type: "sourceFile", filePath: productionService },
  );
  assert.deepEqual(
    resolveRequest(
      { ...context, dev: true },
      "@solidnative-dev/devtools/solid-diagnostics",
      "ios",
    ),
    {
      type: "sourceFile",
      filePath: fileURLToPath(
        new URL(
          "../../devtools/dist/solid-diagnostics-development.js",
          import.meta.url,
        ),
      ),
    },
  );
});

test("instruments native networking only for development bundles", () => {
  const resolveRequest = createSolidNativeMetroResolver(
    fileURLToPath(new URL("../../../apps/native-e2e", import.meta.url)),
  );
  const productionService = fileURLToPath(
    new URL("../../devtools/dist/network-service.js", import.meta.url),
  );
  const context = {
    dev: false,
    resolveRequest(_context, moduleName) {
      assert.equal(moduleName, "@solidnative-dev/devtools/network-service");
      return { type: "sourceFile", filePath: productionService };
    },
  };

  assert.deepEqual(
    resolveRequest(context, "@solidnative-dev/devtools/network-service", "ios"),
    { type: "sourceFile", filePath: productionService },
  );
  assert.deepEqual(
    resolveRequest(
      { ...context, dev: true },
      "@solidnative-dev/devtools/network-service",
      "android",
    ),
    {
      type: "sourceFile",
      filePath: fileURLToPath(
        new URL(
          "../../devtools/dist/network-service-development.js",
          import.meta.url,
        ),
      ),
    },
  );
});

test("forces application modules outside node_modules through full reload", () => {
  const projectRoot = fileURLToPath(
    new URL("../../../apps/native-e2e", import.meta.url),
  );
  const pattern = createSolidNativeFullReloadPattern(projectRoot);

  assert.match(`${projectRoot}/index.js`, pattern);
  assert.match(`${projectRoot}/src/App.tsx`, pattern);
  assert.doesNotMatch(`${projectRoot}/src/README.md`, pattern);
  assert.doesNotMatch(
    `${projectRoot}/node_modules/example/src/Component.tsx`,
    pattern,
  );
  assert.doesNotMatch(`${projectRoot}-sibling/src/App.tsx`, pattern);
  const specialRoot = `${projectRoot}/Project (draft) [1]`;
  assert.match(
    `${specialRoot}/src/App.tsx`,
    createSolidNativeFullReloadPattern(specialRoot),
  );
  assert.throws(
    () => createSolidNativeFullReloadPattern("relative/project"),
    /absolute path/,
  );
});
