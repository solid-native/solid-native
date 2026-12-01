import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  buildDocsSite,
  renderMarkdown,
  resolveMarkdownHref,
} from "./build-docs-site.mjs";

test("rewrites internal markdown, ADR, and repository source links safely", () => {
  const docPathToSlug = new Map([
    ["README.md", ""],
    ["docs/architecture.md", "architecture"],
    ["docs/host-contract.md", "host-contract"],
    ["docs/adr/0001-first-host-backend.md", "adr/0001-first-host-backend"],
    ["docs/adr/README.md", "adr"],
  ]);

  assert.equal(
    resolveMarkdownHref("docs/architecture.md", "README.md", docPathToSlug),
    "/architecture/",
  );
  assert.equal(
    resolveMarkdownHref(
      "./host-contract.md#transactions",
      "docs/architecture.md",
      docPathToSlug,
    ),
    "/host-contract/#transactions",
  );
  assert.equal(
    resolveMarkdownHref("../README.md", "docs/architecture.md", docPathToSlug),
    "/",
  );
  assert.equal(
    resolveMarkdownHref(
      "adr/0001-first-host-backend.md",
      "docs/architecture.md",
      docPathToSlug,
    ),
    "/adr/0001-first-host-backend/",
  );
  assert.equal(
    resolveMarkdownHref(
      "../packages/renderer/src/index.ts",
      "docs/architecture.md",
      docPathToSlug,
    ),
    "https://github.com/solid-native/solid-native/blob/main/packages/renderer/src/index.ts",
  );
  assert.equal(
    resolveMarkdownHref("javascript:alert(1)", "README.md", docPathToSlug),
    "#",
  );
});

test("renders GFM alerts, tables, fenced code blocks, and escaped HTML safely", () => {
  const rendered = renderMarkdown(
    [
      "# Title",
      "",
      "> [!WARNING]",
      "> Preview <script>alert(1)</script> notice.",
      "",
      "| Col A | Col B |",
      "| :--- | ---: |",
      "| `code` | **bold** |",
      "",
      "```ts",
      "const x = 1 < 2;",
      "```",
    ].join("\n"),
    {
      sourceDocPath: "docs/example.md",
      docPathToSlug: new Map(),
      unresolvedMarkdownLinks: [],
    },
  );

  assert.match(rendered.html, /callout-warning/u);
  assert.doesNotMatch(rendered.html, /<script>/u);
  assert.match(rendered.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/u);
  assert.match(
    rendered.html,
    /<table>[\s\S]*<code>code<\/code>[\s\S]*<strong>bold<\/strong>/u,
  );
  assert.match(rendered.html, /language-ts[\s\S]*tok-kw[\s\S]*&lt;/u);
});

test("builds the complete static docs site for solidnative.dev with zero broken links", async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), "solid-native-docs-"));
  const outDir = path.join(tempRoot, "site");
  try {
    const summary = await buildDocsSite({
      outDir,
      origin: "https://solidnative.dev",
    });
    assert.equal(summary.pageCount, 40);

    const [
      homeHtml,
      quickstartHtml,
      componentsHtml,
      authoringHtml,
      architectureHtml,
      devtoolsHtml,
      secureStorageHtml,
      corePkgHtml,
      searchJson,
      sitemapXml,
      robotsTxt,
      headers,
      redirects,
      notFoundHtml,
      stylesCss,
      faviconDark,
      faviconLight,
    ] = await Promise.all([
      readFile(path.join(outDir, "index.html"), "utf8"),
      readFile(path.join(outDir, "guides", "quickstart", "index.html"), "utf8"),
      readFile(path.join(outDir, "guides", "components", "index.html"), "utf8"),
      readFile(
        path.join(outDir, "guides", "authoring-packages", "index.html"),
        "utf8",
      ),
      readFile(
        path.join(outDir, "guides", "architecture", "index.html"),
        "utf8",
      ),
      readFile(path.join(outDir, "guides", "devtools", "index.html"), "utf8"),
      readFile(
        path.join(outDir, "packages", "secure-storage", "index.html"),
        "utf8",
      ),
      readFile(path.join(outDir, "packages", "core", "index.html"), "utf8"),
      readFile(path.join(outDir, "search-index.json"), "utf8").then(JSON.parse),
      readFile(path.join(outDir, "sitemap.xml"), "utf8"),
      readFile(path.join(outDir, "robots.txt"), "utf8"),
      readFile(path.join(outDir, "_headers"), "utf8"),
      readFile(path.join(outDir, "_redirects"), "utf8"),
      readFile(path.join(outDir, "404.html"), "utf8"),
      readFile(path.join(outDir, "assets", summary.assets.stylesName), "utf8"),
      readFile(
        path.join(outDir, "assets", summary.assets.faviconDarkName),
        "utf8",
      ),
      readFile(
        path.join(outDir, "assets", summary.assets.faviconLightName),
        "utf8",
      ),
    ]);

    assert.match(summary.assets.stylesName, /^styles\.[a-f0-9]{8}\.css$/u);
    assert.match(summary.assets.siteJsName, /^site\.[a-f0-9]{8}\.js$/u);
    assert.match(homeHtml, new RegExp(summary.assets.stylesName, "u"));

    assert.match(
      homeHtml,
      /<link rel="canonical" href="https:\/\/solidnative\.dev\/" \/>/u,
    );
    assert.match(homeHtml, /Solid 2, native to the metal\./u);
    assert.match(homeHtml, /class="brand-logo"/u);
    assert.match(homeHtml, /class="hero-logo"/u);
    assert.match(homeHtml, /class="arch-diagram-svg"/u);
    assert.match(homeHtml, /SHARED C\+\+ FOUNDATION/u);
    assert.match(homeHtml, /class="tok-kw"/u);
    assert.match(stylesCss, /--bg:\s*#03152c;/u);
    assert.match(stylesCss, /--accent:\s*#0aa0ef;/u);
    assert.match(faviconDark, /#65C5FF/u);
    assert.match(faviconLight, /#0A4593/u);
    assert.match(
      quickstartHtml,
      /<link rel="canonical" href="https:\/\/solidnative\.dev\/guides\/quickstart\/" \/>/u,
    );
    assert.match(quickstartHtml, /class="sidebar"/u);
    assert.doesNotMatch(quickstartHtml, /ADR 0001/u);
    assert.match(
      devtoolsHtml,
      /<link rel="canonical" href="https:\/\/solidnative\.dev\/guides\/devtools\/" \/>/u,
    );
    assert.match(
      authoringHtml,
      /<link rel="canonical" href="https:\/\/solidnative\.dev\/guides\/authoring-packages\/" \/>/u,
    );
    assert.match(
      componentsHtml,
      /<a href="\/packages\/storage\/"><code>@solidnative-dev\/storage<\/code><\/a>/u,
    );
    assert.match(
      componentsHtml,
      /<a href="\/packages\/secure-storage\/"><code>@solidnative-dev\/secure-storage<\/code><\/a>/u,
    );
    assert.match(
      componentsHtml,
      /<a href="\/packages\/images\/"><code>@solidnative-dev\/images<\/code><\/a>/u,
    );
    assert.match(
      componentsHtml,
      /<a href="\/packages\/core\/"><code>@solidnative-dev\/core<\/code><\/a>/u,
    );
    assert.match(componentsHtml, /href="\/guides\/authoring-packages\/"/u);
    assert.doesNotMatch(componentsHtml, /<a\b[^>]*><\/a>/u);
    assert.match(architectureHtml, /class="doc-diagram-svg"/u);
    assert.match(architectureHtml, /Solid Native System Layers/u);
    assert.doesNotMatch(architectureHtml, /<a\b[^>]*><\/a>/u);
    assert.match(
      secureStorageHtml,
      /<link rel="canonical" href="https:\/\/solidnative\.dev\/packages\/secure-storage\/" \/>/u,
    );
    assert.match(
      secureStorageHtml,
      /<details class="nav-group nav-collapsible" open><summary>Platform Packages<\/summary>/u,
    );
    assert.match(
      corePkgHtml,
      /<link rel="canonical" href="https:\/\/solidnative\.dev\/packages\/core\/" \/>/u,
    );
    assert.equal(searchJson.length, summary.pageCount);
    assert.match(
      sitemapXml,
      /https:\/\/solidnative\.dev\/packages\/secure-storage\//u,
    );
    assert.match(
      sitemapXml,
      /https:\/\/solidnative\.dev\/guides\/quickstart\//u,
    );
    assert.match(
      robotsTxt,
      /Sitemap: https:\/\/solidnative\.dev\/sitemap\.xml/u,
    );
    assert.match(headers, /X-Content-Type-Options: nosniff/u);
    assert.match(redirects, /\/observability\/ \/guides\/devtools\/ 301/u);
    assert.match(notFoundHtml, /Page not found/u);
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});
