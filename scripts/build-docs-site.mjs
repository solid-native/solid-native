/**
 * Zero-dependency static documentation site builder for https://solidnative.dev
 * (designed for direct Cloudflare Pages deployment:
 *   Build command: node scripts/build-docs-site.mjs
 *   Build output directory: build/docs-site
 *   Canonical domain: solidnative.dev; redirect solid-native.dev -> solidnative.dev).
 *
 * Reads directly from README.md, docs/*.md, and docs/adr/*.md without adding
 * any third-party npm dependencies to the workspace license inventory.
 */
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

function assetFingerprint(content) {
  return createHash("sha256").update(content, "utf8").digest("hex").slice(0, 8);
}

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const DEFAULT_ORIGIN = "https://solidnative.dev";
const DEFAULT_OUT_DIR = path.join(REPO_ROOT, "build", "docs-site");
const REPOSITORY_URL = "https://github.com/solid-native/solid-native";
const REPOSITORY_BLOB_BASE = `${REPOSITORY_URL}/blob/main`;

export const SIDEBAR_GROUPS = Object.freeze([
  Object.freeze({
    title: "Get Started",
    items: Object.freeze([
      {
        docPath: "docs/guides/quickstart.md",
        slug: "guides/quickstart",
        label: "Quickstart",
      },
      {
        docPath: "docs/guides/why-solid-native.md",
        slug: "guides/why-solid-native",
        label: "Why Solid Native",
      },
    ]),
  }),
  Object.freeze({
    title: "Core Guides",
    items: Object.freeze([
      {
        docPath: "docs/guides/components.md",
        slug: "guides/components",
        label: "UI & Components",
      },
      {
        docPath: "docs/guides/navigation.md",
        slug: "guides/navigation",
        label: "Navigation",
      },
      {
        docPath: "docs/guides/animations.md",
        slug: "guides/animations",
        label: "Animations & Worklets",
      },
      {
        docPath: "docs/guides/native-modules.md",
        slug: "guides/native-modules",
        label: "Native Modules",
      },
      {
        docPath: "docs/guides/authoring-packages.md",
        slug: "guides/authoring-packages",
        label: "Authoring Packages",
      },
    ]),
  }),
  Object.freeze({
    title: "Tooling & Quality",
    items: Object.freeze([
      {
        docPath: "docs/guides/cli.md",
        slug: "guides/cli",
        label: "CLI & Releases",
      },
      {
        docPath: "docs/guides/testing.md",
        slug: "guides/testing",
        label: "Testing",
      },
      {
        docPath: "docs/guides/devtools.md",
        slug: "guides/devtools",
        label: "DevTools & Observability",
      },
    ]),
  }),
  Object.freeze({
    title: "Platform Packages",
    defaultOpen: false,
    items: Object.freeze([
      {
        docPath: "packages/storage/README.md",
        slug: "packages/storage",
        label: "storage",
      },
      {
        docPath: "packages/secure-storage/README.md",
        slug: "packages/secure-storage",
        label: "secure-storage",
      },
      {
        docPath: "packages/networking/README.md",
        slug: "packages/networking",
        label: "networking",
      },
      {
        docPath: "packages/camera/README.md",
        slug: "packages/camera",
        label: "camera",
      },
      {
        docPath: "packages/images/README.md",
        slug: "packages/images",
        label: "images",
      },
      {
        docPath: "packages/notifications/README.md",
        slug: "packages/notifications",
        label: "notifications",
      },
      {
        docPath: "packages/dialogs/README.md",
        slug: "packages/dialogs",
        label: "dialogs",
      },
      {
        docPath: "packages/sharing/README.md",
        slug: "packages/sharing",
        label: "sharing",
      },
      {
        docPath: "packages/clipboard/README.md",
        slug: "packages/clipboard",
        label: "clipboard",
      },
      {
        docPath: "packages/localization/README.md",
        slug: "packages/localization",
        label: "localization",
      },
      {
        docPath: "packages/accessibility/README.md",
        slug: "packages/accessibility",
        label: "accessibility",
      },
      {
        docPath: "packages/vibration/README.md",
        slug: "packages/vibration",
        label: "vibration",
      },
    ]),
  }),
  Object.freeze({
    title: "Core & Tooling Packages",
    defaultOpen: false,
    items: Object.freeze([
      {
        docPath: "packages/core/README.md",
        slug: "packages/core",
        label: "core",
      },
      {
        docPath: "packages/navigation/README.md",
        slug: "packages/navigation",
        label: "navigation",
      },
      {
        docPath: "packages/animation/README.md",
        slug: "packages/animation",
        label: "animation",
      },
      {
        docPath: "packages/runtime/README.md",
        slug: "packages/runtime",
        label: "runtime",
      },
      {
        docPath: "packages/renderer/README.md",
        slug: "packages/renderer",
        label: "renderer",
      },
      {
        docPath: "packages/fabric-host/README.md",
        slug: "packages/fabric-host",
        label: "fabric-host",
      },
      {
        docPath: "packages/host-contract/README.md",
        slug: "packages/host-contract",
        label: "host-contract",
      },
      {
        docPath: "packages/cli/README.md",
        slug: "packages/cli",
        label: "cli",
      },
      {
        docPath: "packages/testing/README.md",
        slug: "packages/testing",
        label: "testing",
      },
      {
        docPath: "packages/devtools/README.md",
        slug: "packages/devtools",
        label: "devtools",
      },
      {
        docPath: "packages/observability/README.md",
        slug: "packages/observability",
        label: "observability",
      },
      {
        docPath: "packages/codegen/README.md",
        slug: "packages/codegen",
        label: "codegen",
      },
      {
        docPath: "packages/compiler/README.md",
        slug: "packages/compiler",
        label: "compiler",
      },
      {
        docPath: "packages/metro/README.md",
        slug: "packages/metro",
        label: "metro",
      },
      {
        docPath: "packages/react-native-compat/README.md",
        slug: "packages/react-native-compat",
        label: "react-native-compat",
      },
    ]),
  }),
  Object.freeze({
    title: "Architecture & Project",
    items: Object.freeze([
      {
        docPath: "docs/guides/architecture.md",
        slug: "guides/architecture",
        label: "Architecture",
      },
      {
        docPath: "docs/guides/status.md",
        slug: "guides/status",
        label: "Status & Benchmarks",
      },
      {
        docPath: "docs/guides/contributing.md",
        slug: "contributing",
        label: "Contributing",
      },
    ]),
  }),
]);

const LEGACY_REDIRECTS = `/getting-started /guides/quickstart/ 301
/getting-started/ /guides/quickstart/ 301
/why-solid-native /guides/why-solid-native/ 301
/why-solid-native/ /guides/why-solid-native/ 301
/navigation /guides/navigation/ 301
/navigation/ /guides/navigation/ 301
/observability /guides/devtools/ 301
/observability/ /guides/devtools/ 301
/architecture /guides/architecture/ 301
/architecture/ /guides/architecture/ 301
/host-contract /guides/architecture/ 301
/host-contract/ /guides/architecture/ 301
/react-native-compatibility /guides/native-modules/ 301
/react-native-compatibility/ /guides/native-modules/ 301
/developer-platform /guides/cli/ 301
/developer-platform/ /guides/cli/ 301
/release-envelopes /guides/cli/ 301
/release-envelopes/ /guides/cli/ 301
/compatibility-fingerprints /guides/cli/ 301
/compatibility-fingerprints/ /guides/cli/ 301
/device-proof-receipts /guides/cli/ 301
/device-proof-receipts/ /guides/cli/ 301
/project-status /guides/status/ 301
/project-status/ /guides/status/ 301
/benchmarks /guides/status/ 301
/benchmarks/ /guides/status/ 301
/roadmap /guides/status/ 301
/roadmap/ /guides/status/ 301
/overview / 301
/overview/ / 301
`;

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function slugifyHeading(text, counts) {
  const plain = text
    .replace(/`([^`]+)`/gu, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/gu, "$1")
    .replace(/[*_~]/gu, "")
    .trim()
    .toLowerCase();
  const base =
    plain
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .replace(/\s+/gu, "-")
      .replace(/-+/gu, "-")
      .replace(/^-|-$/gu, "") || "section";
  const seen = counts.get(base) ?? 0;
  counts.set(base, seen + 1);
  return seen === 0 ? base : `${base}-${String(seen)}`;
}

function normalizePosix(value) {
  return value.split(path.sep).join("/");
}

export function routeHrefForSlug(slug) {
  return slug === "" ? "/" : `/${slug}/`;
}

export function resolveMarkdownHref(rawHref, sourceDocPath, docPathToSlug) {
  const trimmed = rawHref.trim();
  if (
    trimmed.length === 0 ||
    trimmed.startsWith("#") ||
    /^(?:https?:|mailto:|tel:)/iu.test(trimmed)
  ) {
    return trimmed;
  }
  if (/^(?:javascript|vbscript|data):/iu.test(trimmed)) {
    return "#";
  }

  const hashIndex = trimmed.indexOf("#");
  const targetPart = hashIndex === -1 ? trimmed : trimmed.slice(0, hashIndex);
  const hashPart = hashIndex === -1 ? "" : trimmed.slice(hashIndex);
  const queryIndex = targetPart.indexOf("?");
  const filePart =
    queryIndex === -1 ? targetPart : targetPart.slice(0, queryIndex);

  const sourceDir = path.posix.dirname(normalizePosix(sourceDocPath));
  const resolved = path.posix.normalize(
    filePart.startsWith("/")
      ? filePart.slice(1)
      : path.posix.join(sourceDir === "." ? "" : sourceDir, filePart),
  );

  if (docPathToSlug.has(resolved)) {
    const slug = docPathToSlug.get(resolved);
    return `${routeHrefForSlug(slug)}${hashPart}`;
  }
  if (docPathToSlug.has(`${resolved}/README.md`)) {
    const slug = docPathToSlug.get(`${resolved}/README.md`);
    return `${routeHrefForSlug(slug)}${hashPart}`;
  }

  // Link repository code/artifacts directly to GitHub.
  if (
    resolved.startsWith("packages/") ||
    resolved.startsWith("apps/") ||
    resolved.startsWith("scripts/") ||
    resolved.startsWith("docs/") ||
    resolved === "package.json" ||
    resolved === "pnpm-workspace.yaml"
  ) {
    return `${REPOSITORY_BLOB_BASE}/${resolved}${hashPart}`;
  }

  return trimmed;
}

function renderInlineMarkdown(text, context, sharedTokens = null) {
  const isRoot = sharedTokens === null;
  const tokens = sharedTokens ?? [];
  const stash = (html) => {
    const id = `\u0000T${String(tokens.length)}\u0000`;
    tokens.push(html);
    return id;
  };

  let working = text;

  // 1. Inline code spans first so contents are never further transformed.
  working = working.replace(/(`+)([^`]+?)\1/gu, (_match, _ticks, code) =>
    stash(`<code>${escapeHtml(code)}</code>`),
  );

  // 2. Images ![alt](src)
  working = working.replace(
    /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/gu,
    (_match, alt, src, title) => {
      const resolvedSrc = resolveMarkdownHref(
        src,
        context.sourceDocPath,
        context.docPathToSlug,
      );
      const titleAttr =
        title === undefined ? "" : ` title="${escapeHtml(title)}"`;
      return stash(
        `<img src="${escapeHtml(resolvedSrc)}" alt="${escapeHtml(alt)}" loading="lazy"${titleAttr} />`,
      );
    },
  );

  // 3. Links [label](href)
  working = working.replace(
    /\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/gu,
    (_match, label, href, title) => {
      const resolvedHref = resolveMarkdownHref(
        href,
        context.sourceDocPath,
        context.docPathToSlug,
      );
      if (
        !href.startsWith("http://") &&
        !href.startsWith("https://") &&
        !href.startsWith("#") &&
        href.includes(".md") &&
        resolvedHref === href.trim()
      ) {
        context.unresolvedMarkdownLinks.push({
          sourceDocPath: context.sourceDocPath,
          href,
        });
      }
      const external = /^https?:\/\//iu.test(resolvedHref);
      const attrs = external
        ? ' target="_blank" rel="noopener noreferrer"'
        : "";
      const titleAttr =
        title === undefined ? "" : ` title="${escapeHtml(title)}"`;
      const renderedLabel = renderInlineMarkdown(label, context, tokens);
      return stash(
        `<a href="${escapeHtml(resolvedHref)}"${titleAttr}${attrs}>${renderedLabel}</a>`,
      );
    },
  );

  // 4. Autolinks <https://...>
  working = working.replace(/<(https?:\/\/[^\s>]+)>/gu, (_match, url) =>
    stash(
      `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(url)}</a>`,
    ),
  );

  // 5. Escape raw HTML in remaining text.
  working = escapeHtml(working);

  // 6. Strong, emphasis, strikethrough.
  working = working.replace(/\*\*([^*]+)\*\*/gu, "<strong>$1</strong>");
  working = working.replace(/__([^_]+)__/gu, "<strong>$1</strong>");
  working = working.replace(/~~([^~]+)~~/gu, "<del>$1</del>");
  working = working.replace(
    /(^|[\s(—–-])\*([^*\n]+)\*(?=[\s).,;:!?—–-]|$)/gu,
    "$1<em>$2</em>",
  );
  working = working.replace(
    /(^|[\s(—–-])_([^_\n]+)_(?=[\s).,;:!?—–-]|$)/gu,
    "$1<em>$2</em>",
  );

  // 7. Restore stashed inline HTML tokens at the root call, expanding nested
  // tokens such as inline code spans inside link labels.
  if (!isRoot) {
    return working;
  }
  let output = working;
  for (let pass = 0; pass < 8 && /\u0000T\d+\u0000/u.test(output); pass += 1) {
    output = output.replace(/\u0000T(\d+)\u0000/gu, (_match, index) => {
      return tokens[Number(index)] ?? "";
    });
  }
  return output;
}

function splitTableCells(line) {
  const trimmed = line.trim().replace(/^\|/u, "").replace(/\|$/u, "");
  const cells = [];
  let current = "";
  let escaped = false;
  for (const ch of trimmed) {
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (ch === "|") {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseTableAlignments(separatorLine) {
  const trimmed = separatorLine.trim();
  if (!trimmed.includes("-")) return undefined;
  const cells = splitTableCells(trimmed);
  if (cells.length === 0) return undefined;
  const alignments = [];
  for (const cell of cells) {
    if (!/^:?-{3,}:?$/u.test(cell)) return undefined;
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    alignments.push(
      left && right ? "center" : right ? "right" : left ? "left" : "",
    );
  }
  return alignments;
}

const JS_KEYWORDS = new Set([
  "as",
  "async",
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "default",
  "else",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "from",
  "function",
  "if",
  "import",
  "in",
  "interface",
  "let",
  "new",
  "null",
  "of",
  "readonly",
  "return",
  "switch",
  "throw",
  "true",
  "try",
  "type",
  "typeof",
  "undefined",
  "var",
  "void",
  "while",
]);

const SHELL_COMMANDS = new Set([
  "cd",
  "corepack",
  "git",
  "node",
  "npx",
  "pnpm",
  "solid-native",
]);

function highlightCode(code, rawLang) {
  const lang = String(rawLang || "").toLowerCase();
  if (
    lang === "ts" ||
    lang === "tsx" ||
    lang === "js" ||
    lang === "jsx" ||
    lang === "javascript" ||
    lang === "typescript"
  ) {
    const pattern =
      /(\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`|<\/?[A-Z][A-Za-z0-9_.]*|\b\d+(?:_\d+)*(?:\.\d+)?\b|\b[A-Za-z_$][A-Za-z0-9_$]*\b)/gu;
    let out = "";
    let last = 0;
    for (const match of code.matchAll(pattern)) {
      const idx = match.index ?? 0;
      if (idx > last) out += escapeHtml(code.slice(last, idx));
      const tok = match[0];
      let cls = "";
      if (tok.startsWith("//") || tok.startsWith("/*")) {
        cls = "tok-com";
      } else if (
        tok.startsWith('"') ||
        tok.startsWith("'") ||
        tok.startsWith("`")
      ) {
        cls = "tok-str";
      } else if (tok.startsWith("<")) {
        cls = "tok-tag";
      } else if (/^\d/u.test(tok)) {
        cls = "tok-num";
      } else if (JS_KEYWORDS.has(tok)) {
        cls = "tok-kw";
      } else if (/^[A-Z][A-Za-z0-9_]*$/u.test(tok)) {
        cls = "tok-type";
      }
      out += cls
        ? `<span class="${cls}">${escapeHtml(tok)}</span>`
        : escapeHtml(tok);
      last = idx + tok.length;
    }
    if (last < code.length) out += escapeHtml(code.slice(last));
    return out;
  }

  if (lang === "sh" || lang === "bash" || lang === "shell" || lang === "zsh") {
    return code
      .split("\n")
      .map((line) => {
        const trimmed = line.trim();
        if (trimmed.startsWith("#")) {
          return `<span class="tok-com">${escapeHtml(line)}</span>`;
        }
        const tokenPattern =
          /(#[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|--?[A-Za-z0-9_-]+|\b[A-Za-z][A-Za-z0-9_-]*\b)/gu;
        let out = "";
        let last = 0;
        let firstWord = true;
        for (const match of line.matchAll(tokenPattern)) {
          const idx = match.index ?? 0;
          if (idx > last) out += escapeHtml(line.slice(last, idx));
          const tok = match[0];
          let cls = "";
          if (tok.startsWith("#")) {
            cls = "tok-com";
          } else if (tok.startsWith('"') || tok.startsWith("'")) {
            cls = "tok-str";
          } else if (tok.startsWith("-")) {
            cls = "tok-num";
          } else if (firstWord && SHELL_COMMANDS.has(tok)) {
            cls = "tok-kw";
          }
          firstWord = false;
          out += cls
            ? `<span class="${cls}">${escapeHtml(tok)}</span>`
            : escapeHtml(tok);
          last = idx + tok.length;
        }
        if (last < line.length) out += escapeHtml(line.slice(last));
        return out;
      })
      .join("\n");
  }

  if (lang === "json") {
    const pattern =
      /("(?:\\.|[^"\\\n])*"(?=\s*:)|"(?:\\.|[^"\\\n])*"|\b(?:true|false|null)\b|-?\b\d+(?:\.\d+)?\b)/gu;
    let out = "";
    let last = 0;
    for (const match of code.matchAll(pattern)) {
      const idx = match.index ?? 0;
      if (idx > last) out += escapeHtml(code.slice(last, idx));
      const tok = match[0];
      const nextSlice = code.slice(idx + tok.length);
      let cls = "tok-num";
      if (tok.startsWith('"')) {
        cls = /^\s*:/u.test(nextSlice) ? "tok-tag" : "tok-str";
      } else if (tok === "true" || tok === "false" || tok === "null") {
        cls = "tok-kw";
      }
      out += `<span class="${cls}">${escapeHtml(tok)}</span>`;
      last = idx + tok.length;
    }
    if (last < code.length) out += escapeHtml(code.slice(last));
    return out;
  }

  return escapeHtml(code);
}

const ALERT_TITLES = Object.freeze({
  NOTE: "Note",
  TIP: "Tip",
  IMPORTANT: "Important",
  WARNING: "Warning",
  CAUTION: "Caution",
});

export function renderMarkdown(markdown, options) {
  const lines = markdown.replace(/\r\n?/gu, "\n").split("\n");
  const headings = [];
  const headingCounts = new Map();
  const context = {
    sourceDocPath: options.sourceDocPath,
    docPathToSlug: options.docPathToSlug,
    unresolvedMarkdownLinks: options.unresolvedMarkdownLinks ?? [],
  };

  let index = 0;
  const htmlParts = [];

  const isBlockBoundary = (line) => {
    if (line === undefined) return true;
    const trimmed = line.trim();
    if (trimmed.length === 0) return true;
    if (/^(?:```|~~~)/u.test(trimmed)) return true;
    if (/^#{1,6}\s+/u.test(trimmed)) return true;
    if (/^(?:---+|\*\*\*+|___+)$/u.test(trimmed)) return true;
    if (/^>\s?/u.test(trimmed)) return true;
    if (/^[-*+]\s+/u.test(trimmed)) return true;
    if (/^\d+\.\s+/u.test(trimmed)) return true;
    return false;
  };

  const renderList = (startIndex, baseIndent) => {
    const firstMatch = lines[startIndex].match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/u);
    const ordered = /\d+\./u.test(firstMatch[2]);
    const tag = ordered ? "ol" : "ul";
    const items = [];
    let cursor = startIndex;

    while (cursor < lines.length) {
      const line = lines[cursor];
      if (line.trim().length === 0) {
        const nextLine = lines[cursor + 1];
        if (nextLine === undefined) {
          cursor += 1;
          break;
        }
        const nextMatch = nextLine.match(/^(\s*)([-*+]|\d+\.)\s+/u);
        if (
          nextMatch !== null &&
          nextMatch[1].length === baseIndent &&
          /\d+\./u.test(nextMatch[2]) === ordered
        ) {
          cursor += 1;
          continue;
        }
        break;
      }
      const match = line.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/u);
      if (
        match === null ||
        match[1].length !== baseIndent ||
        /\d+\./u.test(match[2]) !== ordered
      ) {
        break;
      }

      const itemLines = [match[3]];
      let nestedHtml = "";
      cursor += 1;

      while (cursor < lines.length) {
        const cont = lines[cursor];
        if (cont.trim().length === 0) break;
        const nextListMatch = cont.match(/^(\s*)([-*+]|\d+\.)\s+/u);
        if (nextListMatch !== null) {
          if (nextListMatch[1].length > baseIndent) {
            const nested = renderList(cursor, nextListMatch[1].length);
            nestedHtml += nested.html;
            cursor = nested.nextIndex;
            continue;
          }
          break;
        }
        const indentMatch = cont.match(/^(\s+)/u);
        if (indentMatch !== null && indentMatch[1].length > baseIndent) {
          itemLines.push(cont.trim());
          cursor += 1;
          continue;
        }
        if (indentMatch === null && !isBlockBoundary(cont)) {
          itemLines.push(cont.trim());
          cursor += 1;
          continue;
        }
        break;
      }

      items.push(
        `<li>${renderInlineMarkdown(itemLines.join(" "), context)}${nestedHtml}</li>`,
      );
    }

    return {
      html: `<${tag}>${items.join("")}</${tag}>`,
      nextIndex: cursor,
    };
  };

  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();

    if (trimmed.length === 0) {
      index += 1;
      continue;
    }

    // Inline architecture SVG diagram (replaces the following ASCII fallback block on the web site).
    if (trimmed === "<!-- diagram:architecture-stack -->") {
      index += 1;
      while (index < lines.length && lines[index].trim().length === 0) {
        index += 1;
      }
      const fallbackFence = lines[index]?.trim().match(/^(`{3,}|~{3,})/u);
      if (fallbackFence !== null && fallbackFence !== undefined) {
        const fenceChar = fallbackFence[1][0];
        const fenceLen = fallbackFence[1].length;
        index += 1;
        while (index < lines.length) {
          const closeMatch = lines[index]
            .trim()
            .match(new RegExp(`^${fenceChar}{${String(fenceLen)},}$`, "u"));
          index += 1;
          if (closeMatch !== null) break;
        }
      }
      htmlParts.push(
        `<figure class="doc-diagram-frame">${renderArchitectureLayersSvg()}</figure>`,
      );
      continue;
    }

    // Fenced code block
    const fenceMatch = trimmed.match(/^(```+|~~~+)\s*([^\s`~]*)/u);
    if (fenceMatch !== null) {
      const fence = fenceMatch[1];
      const lang = fenceMatch[2] || "text";
      const codeLines = [];
      index += 1;
      while (index < lines.length) {
        if (lines[index].trim().startsWith(fence)) {
          index += 1;
          break;
        }
        codeLines.push(lines[index]);
        index += 1;
      }
      const codeText = codeLines.join("\n");
      htmlParts.push(
        `<div class="code-block"><div class="code-header"><span class="code-lang">${escapeHtml(lang)}</span><button class="copy-btn" type="button" data-copy>Copy</button></div><pre><code class="language-${escapeHtml(lang)}">${highlightCode(codeText, lang)}</code></pre></div>`,
      );
      continue;
    }

    // ATX Heading
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*?)\s*#*$/u);
    if (headingMatch !== null) {
      const level = headingMatch[1].length;
      const rawText = headingMatch[2];
      const id = slugifyHeading(rawText, headingCounts);
      const plainText = rawText
        .replace(/`([^`]+)`/gu, "$1")
        .replace(/\[([^\]]+)\]\([^)]+\)/gu, "$1")
        .replace(/[*_~]/gu, "")
        .trim();
      headings.push({ level, id, text: plainText });
      const rendered = renderInlineMarkdown(rawText, context);
      const anchor =
        level >= 2
          ? `<a class="heading-anchor" href="#${escapeHtml(id)}" aria-label="Link to ${escapeHtml(plainText)}">#</a>`
          : "";
      htmlParts.push(
        `<h${String(level)} id="${escapeHtml(id)}">${rendered}${anchor}</h${String(level)}>`,
      );
      index += 1;
      continue;
    }

    // Horizontal rule
    if (/^(?:---+|\*\*\*+|___+)$/u.test(trimmed)) {
      htmlParts.push("<hr />");
      index += 1;
      continue;
    }

    // GFM Table
    if (
      trimmed.includes("|") &&
      index + 1 < lines.length &&
      parseTableAlignments(lines[index + 1]) !== undefined
    ) {
      const headers = splitTableCells(line);
      const alignments = parseTableAlignments(lines[index + 1]);
      index += 2;
      const rows = [];
      while (index < lines.length) {
        const rowLine = lines[index].trim();
        if (rowLine.length === 0 || !rowLine.includes("|")) break;
        rows.push(splitTableCells(lines[index]));
        index += 1;
      }
      const headHtml = headers
        .map((cell, cellIndex) => {
          const align = alignments[cellIndex]
            ? ` style="text-align:${alignments[cellIndex]}"`
            : "";
          return `<th${align}>${renderInlineMarkdown(cell, context)}</th>`;
        })
        .join("");
      const bodyHtml = rows
        .map(
          (row) =>
            `<tr>${headers
              .map((_, cellIndex) => {
                const align = alignments[cellIndex]
                  ? ` style="text-align:${alignments[cellIndex]}"`
                  : "";
                return `<td${align}>${renderInlineMarkdown(row[cellIndex] ?? "", context)}</td>`;
              })
              .join("")}</tr>`,
        )
        .join("");
      htmlParts.push(
        `<div class="table-wrap"><table><thead><tr>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table></div>`,
      );
      continue;
    }

    // Blockquote / GFM Alert
    if (/^>\s?/u.test(trimmed)) {
      const quoteLines = [];
      while (index < lines.length && /^>\s?/u.test(lines[index].trim())) {
        quoteLines.push(lines[index].trim().replace(/^>\s?/u, ""));
        index += 1;
      }
      const alertMatch = quoteLines[0]?.match(
        /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]$/u,
      );
      if (alertMatch !== null) {
        const kind = alertMatch[1];
        const inner = renderMarkdown(quoteLines.slice(1).join("\n"), {
          sourceDocPath: context.sourceDocPath,
          docPathToSlug: context.docPathToSlug,
          unresolvedMarkdownLinks: context.unresolvedMarkdownLinks,
        });
        htmlParts.push(
          `<aside class="callout callout-${kind.toLowerCase()}"><div class="callout-title">${ALERT_TITLES[kind]}</div><div class="callout-body">${inner.html}</div></aside>`,
        );
      } else {
        const inner = renderMarkdown(quoteLines.join("\n"), {
          sourceDocPath: context.sourceDocPath,
          docPathToSlug: context.docPathToSlug,
          unresolvedMarkdownLinks: context.unresolvedMarkdownLinks,
        });
        htmlParts.push(`<blockquote>${inner.html}</blockquote>`);
      }
      continue;
    }

    // List
    const listMatch = line.match(/^(\s*)([-*+]|\d+\.)\s+/u);
    if (listMatch !== null) {
      const listResult = renderList(index, listMatch[1].length);
      htmlParts.push(listResult.html);
      index = listResult.nextIndex;
      continue;
    }

    // Paragraph
    const paraLines = [trimmed];
    index += 1;
    while (index < lines.length && !isBlockBoundary(lines[index])) {
      if (
        lines[index].includes("|") &&
        index + 1 < lines.length &&
        parseTableAlignments(lines[index + 1]) !== undefined
      ) {
        break;
      }
      paraLines.push(lines[index].trim());
      index += 1;
    }
    htmlParts.push(
      `<p>${renderInlineMarkdown(paraLines.join(" "), context)}</p>`,
    );
  }

  return {
    html: htmlParts.join("\n"),
    headings,
  };
}

function stripMarkdownToPlainText(markdown) {
  return markdown
    .replace(/```[\s\S]*?```/gu, " ")
    .replace(/`([^`]+)`/gu, "$1")
    .replace(/!\[([^\]]*)\]\([^)]+\)/gu, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/gu, "$1")
    .replace(/^#+\s+/gmu, "")
    .replace(/[>*_~|]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function extractDescription(markdown) {
  const lines = markdown.replace(/\r\n?/gu, "\n").split("\n");
  const buffer = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (line.length === 0) {
      if (buffer.length > 0) break;
      continue;
    }
    if (
      line.startsWith("#") ||
      line.startsWith(">") ||
      line.startsWith("```") ||
      line.startsWith("|") ||
      line.startsWith("-")
    ) {
      if (buffer.length > 0) break;
      continue;
    }
    buffer.push(line);
  }
  const summary = stripMarkdownToPlainText(buffer.join(" "));
  return summary.length > 165 ? `${summary.slice(0, 162)}...` : summary;
}

async function discoverMarkdownDocs(repoRoot) {
  const found = new Set();
  for (const group of SIDEBAR_GROUPS) {
    for (const item of group.items) {
      found.add(item.docPath);
    }
  }
  const guidesDir = path.join(repoRoot, "docs", "guides");
  try {
    for (const entry of await readdir(guidesDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(".md")) {
        found.add(`docs/guides/${entry.name}`);
      }
    }
  } catch {
    // Allow synthetic test repos without docs/guides/.
  }
  return found;
}

function buildSidebarAndPages(discoveredDocs) {
  const groups = [];
  const docPathToSlug = new Map();
  const seenDocs = new Set();

  for (const group of SIDEBAR_GROUPS) {
    const items = [];
    for (const item of group.items) {
      if (!discoveredDocs.has(item.docPath)) continue;
      seenDocs.add(item.docPath);
      docPathToSlug.set(item.docPath, item.slug);
      items.push(item);
    }
    if (items.length > 0) {
      groups.push({
        title: group.title,
        defaultOpen: group.defaultOpen !== false,
        items,
      });
    }
  }

  // Automatically include any additional markdown docs added under docs/ or docs/adr/.
  const extraItems = [];
  for (const docPath of [...discoveredDocs].sort()) {
    if (seenDocs.has(docPath)) continue;
    const slug = docPath.replace(/^docs\//u, "").replace(/\.md$/u, "");
    const label = path.posix
      .basename(slug)
      .split("-")
      .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
      .join(" ");
    docPathToSlug.set(docPath, slug);
    extraItems.push({ docPath, slug, label });
  }
  if (extraItems.length > 0) {
    groups.push({ title: "Additional Docs", items: extraItems });
  }

  const orderedPages = groups.flatMap((group) =>
    group.items.map((item) => ({ ...item, group: group.title })),
  );

  return { groups, orderedPages, docPathToSlug };
}

function renderSidebarHtml(groups, currentSlug) {
  return groups
    .map((group) => {
      const hasCurrent = group.items.some((item) => item.slug === currentSlug);
      const links = group.items
        .map((item) => {
          const active =
            item.slug === currentSlug ? ' aria-current="page"' : "";
          return `<li><a href="${escapeHtml(routeHrefForSlug(item.slug))}"${active}>${escapeHtml(item.label)}</a></li>`;
        })
        .join("");
      if (group.defaultOpen !== false) {
        return `<section class="nav-group"><h2>${escapeHtml(group.title)}</h2><ul>${links}</ul></section>`;
      }
      const openAttr = hasCurrent ? " open" : "";
      return `<details class="nav-group nav-collapsible"${openAttr}><summary>${escapeHtml(group.title)}</summary><ul>${links}</ul></details>`;
    })
    .join("");
}

function renderBrandMarkSvg({
  idPrefix,
  className = "brand-logo",
  width = 28,
  height = 28,
}) {
  return `<svg class="${escapeHtml(className)}" xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" viewBox="0 0 64 64" fill="none" aria-hidden="true">
  <defs>
    <linearGradient id="${idPrefix}-shell" x1="14" y1="3" x2="50" y2="61" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="var(--logo-shell-top)"/>
      <stop offset="100%" stop-color="var(--logo-shell-bottom)"/>
    </linearGradient>
    <linearGradient id="${idPrefix}-rim" x1="14" y1="3" x2="50" y2="61" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="var(--logo-sheen-start)"/>
      <stop offset="100%" stop-color="var(--logo-sheen-end)"/>
    </linearGradient>
    <linearGradient id="${idPrefix}-sheen-a" x1="22" y1="15" x2="55" y2="28" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="var(--logo-sheen-start)"/>
      <stop offset="100%" stop-color="var(--logo-sheen-end)"/>
    </linearGradient>
    <linearGradient id="${idPrefix}-sheen-b" x1="48" y1="31" x2="9" y2="45" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="var(--logo-sheen-end)"/>
      <stop offset="100%" stop-color="var(--logo-sheen-start)"/>
    </linearGradient>
  </defs>
  <rect x="14" y="3" width="36" height="58" rx="9.5" fill="url(#${idPrefix}-shell)" stroke="url(#${idPrefix}-rim)" stroke-opacity="var(--logo-rim-opacity)" stroke-width="1.8"/>
  <rect x="17" y="6" width="30" height="52" rx="6.8" fill="var(--logo-screen)"/>
  <rect x="26.5" y="7.4" width="11" height="2.2" rx="1.1" fill="var(--logo-pill)"/>
  <rect x="25" y="54.4" width="14" height="2.1" rx="1.05" fill="var(--logo-pill)"/>
  <g class="logo-ribbon">
    <path d="M55.5 21.0C45.8 13.8 33.4 13.2 24.4 16.4C21.8 17.4 19.8 18.8 18.5 20.6L14.4 27.6L26.0 29.2C31.4 31.2 38.0 31.4 44.2 30.2L50.6 28.8L55.5 21.0Z" fill="url(#${idPrefix}-sheen-a)"/>
    <path d="M19.2 21.0L17.6 21.5C12.4 23.2 11.2 28.0 14.6 31.6C18.6 35.6 26.8 37.2 33.4 35.2L50.6 28.8C41.4 21.4 28.6 18.4 19.2 21.0Z" fill="var(--logo-face)"/>
    <path d="M47.4 33.2C44.6 30.4 39.6 29.0 34.0 30.2L13.8 35.2L8.5 43.2L40.2 48.0L47.2 39.8C49.2 37.4 49.2 35.0 47.4 33.2Z" fill="url(#${idPrefix}-sheen-b)"/>
    <path d="M41.2 41.2C38.4 38.4 33.2 37.2 27.6 38.4L8.5 43.4C17.8 50.8 30.2 52.0 38.4 49.4C43.6 47.6 44.8 44.4 41.2 41.2Z" fill="var(--logo-face)"/>
  </g>
</svg>`;
}

function renderStandaloneLogoSvg(theme) {
  const isDark = theme === "dark";
  const bgTile = isDark ? "#03152c" : "#ffffff";
  const shellTop = isDark ? "#0b284d" : "#eef5fc";
  const shellBottom = isDark ? "#051833" : "#dceaf8";
  const screen = isDark ? "#04162e" : "#ffffff";
  const rimStart = isDark ? "#65C5FF" : "#008EDC";
  const rimEnd = isDark ? "#0AA0EF" : "#0265B2";
  const rimOpacity = isDark ? "0.65" : "0.45";
  const pill = isDark ? "#28538a" : "#b4cbe4";
  const face = isDark ? "#FFFFFF" : "#0A4593";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <defs>
    <linearGradient id="sn-shell" x1="14" y1="3" x2="50" y2="61" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${shellTop}"/>
      <stop offset="100%" stop-color="${shellBottom}"/>
    </linearGradient>
    <linearGradient id="sn-sheen-a" x1="22" y1="15" x2="55" y2="28" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${rimStart}"/>
      <stop offset="100%" stop-color="${rimEnd}"/>
    </linearGradient>
    <linearGradient id="sn-sheen-b" x1="48" y1="31" x2="9" y2="45" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${rimEnd}"/>
      <stop offset="100%" stop-color="${rimStart}"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="${bgTile}"/>
  <rect x="14" y="4" width="36" height="56" rx="9" fill="url(#sn-shell)" stroke="url(#sn-sheen-a)" stroke-opacity="${rimOpacity}" stroke-width="1.8"/>
  <rect x="17" y="7" width="30" height="50" rx="6.4" fill="${screen}"/>
  <rect x="26.5" y="8.4" width="11" height="2.2" rx="1.1" fill="${pill}"/>
  <rect x="25" y="53.4" width="14" height="2.1" rx="1.05" fill="${pill}"/>
  <path d="M55.5 21.0C45.8 13.8 33.4 13.2 24.4 16.4C21.8 17.4 19.8 18.8 18.5 20.6L14.4 27.6L26.0 29.2C31.4 31.2 38.0 31.4 44.2 30.2L50.6 28.8L55.5 21.0Z" fill="url(#sn-sheen-a)"/>
  <path d="M19.2 21.0L17.6 21.5C12.4 23.2 11.2 28.0 14.6 31.6C18.6 35.6 26.8 37.2 33.4 35.2L50.6 28.8C41.4 21.4 28.6 18.4 19.2 21.0Z" fill="${face}"/>
  <path d="M47.4 33.2C44.6 30.4 39.6 29.0 34.0 30.2L13.8 35.2L8.5 43.2L40.2 48.0L47.2 39.8C49.2 37.4 49.2 35.0 47.4 33.2Z" fill="url(#sn-sheen-b)"/>
  <path d="M41.2 41.2C38.4 38.4 33.2 37.2 27.6 38.4L8.5 43.4C17.8 50.8 30.2 52.0 38.4 49.4C43.6 47.6 44.8 44.4 41.2 41.2Z" fill="${face}"/>
</svg>
`;
}

const HOME_SNIPPET_TSX = `import { createSignal } from "solid-js";
import { Button, Text, View } from "@solidnative-dev/core";
import { createUIWorkletGraph } from "@solidnative-dev/animation";
import {
  createNativeViewAnimation,
} from "@solidnative-dev/animation/native";

const lift = createUIWorkletGraph(
  { progress: 0 },
  ({ progress }, { interpolate }) => ({
    translateY: interpolate(progress, [0, 1], [0, -14]),
    scaleY: interpolate(progress, [0, 1], [1, 1.04]),
  }),
);

export function Counter() {
  const [count, setCount] = createSignal(0);
  const anim = createNativeViewAnimation(lift);
  const tap = () => {
    const next = count() + 1;
    setCount(next);
    anim.animate({ progress: next % 2 }, {
      durationMilliseconds: 220, easing: "ease-out",
    });
  };
  return (
    <View ref={anim.ref}>
      <Text>Taps: {count()}</Text>
      <Button title="Tap" onPress={tap} />
    </View>
  );
}`;

const ICON_MENU = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>`;
const ICON_CLOSE = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>`;
const ICON_SEARCH = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>`;
const ICON_GITHUB = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.3-1.8-1.3-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.7 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3z"/></svg>`;
const ICON_THEME = `<svg class="icon-sun" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg><svg class="icon-moon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>`;

function renderSharedFabricDiagramSvg() {
  return `<svg class="arch-diagram-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 418" fill="none" role="img" aria-labelledby="arch-diagram-title arch-diagram-desc">
  <title id="arch-diagram-title">Shared React Native Fabric Foundation</title>
  <desc id="arch-diagram-desc">Diagram showing Solid Native and React Native as peer renderers sitting on top of the shared React Native Fabric, Hermes JSI, TurboModules and Nitro, and Autolinking foundation over native iOS and Android platforms.</desc>
  <defs>
    <linearGradient id="arch-sn-bg" x1="16" y1="16" x2="552" y2="158" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.04"/>
    </linearGradient>
    <linearGradient id="arch-sn-stroke" x1="16" y1="16" x2="552" y2="158" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="var(--accent-strong)"/>
      <stop offset="100%" stop-color="var(--accent)"/>
    </linearGradient>
    <linearGradient id="arch-base-bg" x1="16" y1="212" x2="944" y2="320" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="var(--bg-elevated)"/>
      <stop offset="100%" stop-color="var(--bg-subtle)"/>
    </linearGradient>
    <marker id="arch-arrow-accent" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M1.5 1.5 L8.5 5 L1.5 8.5 Z" fill="var(--accent-strong)"/>
    </marker>
    <marker id="arch-arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M1.5 1.5 L8.5 5 L1.5 8.5 Z" fill="var(--border-strong)"/>
    </marker>
  </defs>

  <!-- Tier 1 Left: Solid Native -->
  <rect x="16" y="16" width="536" height="142" rx="14" fill="var(--bg-elevated)"/>
  <rect x="16" y="16" width="536" height="142" rx="14" fill="url(#arch-sn-bg)" stroke="url(#arch-sn-stroke)" stroke-width="1.6"/>
  <text x="34" y="45" fill="var(--text)" font-size="18" font-weight="750" letter-spacing="-0.02em">Solid Native</text>
  <rect x="374" y="27" width="162" height="22" rx="11" fill="var(--accent-soft)" stroke="var(--accent)" stroke-opacity="0.5" stroke-width="1"/>
  <text x="455" y="41.5" text-anchor="middle" fill="var(--accent-strong)" font-size="10" font-weight="750" letter-spacing="0.06em">ZERO REACT · ZERO FIBER</text>
  <text x="34" y="66" fill="var(--text-muted)" font-size="12.5">Fine-grained Solid 2 signals compiled directly to native Fabric mutations</text>

  <rect x="32" y="84" width="160" height="58" rx="10" fill="var(--bg)" fill-opacity="0.72" stroke="var(--accent)" stroke-opacity="0.38" stroke-width="1"/>
  <text x="112" y="108" text-anchor="middle" fill="var(--text)" font-size="13" font-weight="650">Solid 2 + OXC</text>
  <text x="112" y="127" text-anchor="middle" fill="var(--text-muted)" font-size="11.5">Universal TSX compiler</text>

  <rect x="204" y="84" width="160" height="58" rx="10" fill="var(--bg)" fill-opacity="0.72" stroke="var(--accent)" stroke-opacity="0.38" stroke-width="1"/>
  <text x="284" y="108" text-anchor="middle" fill="var(--text)" font-size="13" font-weight="650">Direct Fabric Host</text>
  <text x="284" y="127" text-anchor="middle" fill="var(--text-muted)" font-size="11.5">C++ UIManager + worklets</text>

  <rect x="376" y="84" width="160" height="58" rx="10" fill="var(--bg)" fill-opacity="0.72" stroke="var(--accent)" stroke-opacity="0.38" stroke-width="1"/>
  <text x="456" y="108" text-anchor="middle" fill="var(--text)" font-size="13" font-weight="650">Solid Adapters</text>
  <text x="456" y="127" text-anchor="middle" fill="var(--text-muted)" font-size="11.5">@solidnative-dev/*</text>

  <!-- Tier 1 Right: React Native (Peer Renderer) -->
  <rect x="576" y="16" width="368" height="142" rx="14" fill="var(--bg-subtle)" stroke="var(--border-strong)" stroke-width="1.2" stroke-dasharray="5 4"/>
  <text x="594" y="45" fill="var(--text-muted)" font-size="18" font-weight="700" letter-spacing="-0.02em">React Native</text>
  <rect x="814" y="27" width="114" height="22" rx="11" fill="var(--bg-elevated)" stroke="var(--border)" stroke-width="1"/>
  <text x="871" y="41.5" text-anchor="middle" fill="var(--text-muted)" font-size="10" font-weight="700" letter-spacing="0.06em">PEER RENDERER</text>
  <text x="594" y="66" fill="var(--text-muted)" font-size="12.5">React reconciler targeting the same native runtime</text>

  <rect x="592" y="84" width="162" height="58" rx="10" fill="var(--bg-elevated)" stroke="var(--border)" stroke-width="1"/>
  <text x="673" y="108" text-anchor="middle" fill="var(--text-muted)" font-size="13" font-weight="650">React + Fiber</text>
  <text x="673" y="127" text-anchor="middle" fill="var(--text-muted)" font-size="11.5">Virtual DOM diffing</text>

  <rect x="766" y="84" width="162" height="58" rx="10" fill="var(--bg-elevated)" stroke="var(--border)" stroke-width="1"/>
  <text x="847" y="108" text-anchor="middle" fill="var(--text-muted)" font-size="13" font-weight="650">RN JS Wrappers</text>
  <text x="847" y="127" text-anchor="middle" fill="var(--text-muted)" font-size="11.5">React hooks &amp; components</text>

  <!-- Connectors Tier 1 -> Tier 2 -->
  <line x1="284" y1="158" x2="284" y2="208" stroke="var(--accent-strong)" stroke-width="2" marker-end="url(#arch-arrow-accent)"/>
  <rect x="164" y="171" width="240" height="22" rx="11" fill="var(--bg)" stroke="var(--accent)" stroke-opacity="0.55" stroke-width="1"/>
  <text x="284" y="185.5" text-anchor="middle" fill="var(--accent-strong)" font-size="11" font-weight="650">Direct JSI commits · 120 Hz worklets</text>

  <line x1="760" y1="158" x2="760" y2="208" stroke="var(--border-strong)" stroke-width="1.5" stroke-dasharray="4 3" marker-end="url(#arch-arrow-muted)"/>
  <rect x="702" y="171" width="116" height="22" rx="11" fill="var(--bg)" stroke="var(--border)" stroke-width="1"/>
  <text x="760" y="185.5" text-anchor="middle" fill="var(--text-muted)" font-size="11" font-weight="600">Fiber commits</text>

  <!-- Tier 2: Shared Native Foundation -->
  <rect x="16" y="212" width="928" height="108" rx="14" fill="url(#arch-base-bg)" stroke="var(--border-strong)" stroke-width="1.4"/>
  <rect x="32" y="226" width="166" height="20" rx="10" fill="var(--accent-soft)"/>
  <text x="115" y="239.5" text-anchor="middle" fill="var(--accent-strong)" font-size="10" font-weight="750" letter-spacing="0.06em">SHARED C++ FOUNDATION</text>
  <text x="210" y="240.5" fill="var(--text)" font-size="14.5" font-weight="700" letter-spacing="-0.01em">React Native New Architecture</text>
  <text x="928" y="240" text-anchor="end" fill="var(--text-muted)" font-size="11.5">Shared C++ core · same native module ecosystem</text>

  <rect x="32" y="256" width="215" height="48" rx="9" fill="var(--bg)" stroke="var(--border)" stroke-width="1"/>
  <text x="139.5" y="276" text-anchor="middle" fill="var(--text)" font-size="12.5" font-weight="650">Fabric Renderer</text>
  <text x="139.5" y="293" text-anchor="middle" fill="var(--text-muted)" font-size="11">C++ UIManager · ShadowTree · Yoga</text>

  <rect x="259" y="256" width="215" height="48" rx="9" fill="var(--bg)" stroke="var(--border)" stroke-width="1"/>
  <text x="366.5" y="276" text-anchor="middle" fill="var(--text)" font-size="12.5" font-weight="650">Hermes &amp; JSI</text>
  <text x="366.5" y="293" text-anchor="middle" fill="var(--text-muted)" font-size="11">Synchronous C++ host bindings</text>

  <rect x="486" y="256" width="215" height="48" rx="9" fill="var(--bg)" stroke="var(--border)" stroke-width="1"/>
  <text x="593.5" y="276" text-anchor="middle" fill="var(--text)" font-size="12.5" font-weight="650">TurboModules &amp; Nitro</text>
  <text x="593.5" y="293" text-anchor="middle" fill="var(--text-muted)" font-size="11">VisionCamera · Keychain · Storage</text>

  <rect x="713" y="256" width="215" height="48" rx="9" fill="var(--bg)" stroke="var(--border)" stroke-width="1"/>
  <text x="820.5" y="276" text-anchor="middle" fill="var(--text)" font-size="12.5" font-weight="650">Autolinking &amp; Codegen</text>
  <text x="820.5" y="293" text-anchor="middle" fill="var(--text-muted)" font-size="11">CocoaPods · Gradle · typed specs</text>

  <!-- Connectors Tier 2 -> Tier 3 -->
  <line x1="242" y1="320" x2="242" y2="346" stroke="var(--border-strong)" stroke-width="1.6" marker-end="url(#arch-arrow-muted)"/>
  <line x1="718" y1="320" x2="718" y2="346" stroke="var(--border-strong)" stroke-width="1.6" marker-end="url(#arch-arrow-muted)"/>

  <!-- Tier 3: Native OS Platforms -->
  <rect x="16" y="350" width="452" height="52" rx="12" fill="var(--bg-elevated)" stroke="var(--border)" stroke-width="1.2"/>
  <text x="242" y="372" text-anchor="middle" fill="var(--text)" font-size="13.5" font-weight="700">iOS Native</text>
  <text x="242" y="390" text-anchor="middle" fill="var(--text-muted)" font-size="11.5">UIKit · Metal · CADisplayLink (120 Hz) · Keychain</text>

  <rect x="492" y="350" width="452" height="52" rx="12" fill="var(--bg-elevated)" stroke="var(--border)" stroke-width="1.2"/>
  <text x="718" y="372" text-anchor="middle" fill="var(--text)" font-size="13.5" font-weight="700">Android Native</text>
  <text x="718" y="390" text-anchor="middle" fill="var(--text-muted)" font-size="11.5">Android Views · Vulkan/Skia · Choreographer (120 Hz) · Keystore</text>
</svg>`;
}

function renderArchitectureLayersSvg() {
  return `<svg class="doc-diagram-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 464" fill="none" role="img" aria-labelledby="layers-diagram-title layers-diagram-desc">
  <title id="layers-diagram-title">Solid Native System Layers</title>
  <desc id="layers-diagram-desc">Five-layer stack from Solid 2 Application through OXC Universal Compiler, Transactional Renderer, Versioned Host Contract, to the Native Host Backend running on React Native 0.88.1 Fabric.</desc>
  <defs>
    <linearGradient id="layers-app-bg" x1="16" y1="16" x2="744" y2="80" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.04"/>
    </linearGradient>
    <linearGradient id="layers-app-stroke" x1="16" y1="16" x2="744" y2="80" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="var(--accent-strong)"/>
      <stop offset="100%" stop-color="var(--accent)"/>
    </linearGradient>
    <linearGradient id="layers-native-bg" x1="16" y1="376" x2="744" y2="448" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="var(--bg-elevated)"/>
      <stop offset="100%" stop-color="var(--bg-subtle)"/>
    </linearGradient>
    <marker id="layers-arrow-accent" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M1.5 1.5 L8.5 5 L1.5 8.5 Z" fill="var(--accent-strong)"/>
    </marker>
    <marker id="layers-arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M1.5 1.5 L8.5 5 L1.5 8.5 Z" fill="var(--border-strong)"/>
    </marker>
  </defs>

  <!-- Layer 01: Solid 2 Application -->
  <rect x="16" y="16" width="728" height="64" rx="12" fill="var(--bg-elevated)"/>
  <rect x="16" y="16" width="728" height="64" rx="12" fill="url(#layers-app-bg)" stroke="url(#layers-app-stroke)" stroke-width="1.5"/>
  <rect x="30" y="34" width="28" height="28" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-opacity="0.45" stroke-width="1"/>
  <text x="44" y="52" text-anchor="middle" fill="var(--accent-strong)" font-size="11.5" font-weight="750">01</text>
  <text x="72" y="43" fill="var(--text)" font-size="15" font-weight="700" letter-spacing="-0.01em">Solid 2 Application</text>
  <text x="728" y="42" text-anchor="end" fill="var(--accent-strong)" font-size="11.5" font-weight="650" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">.tsx · solid-js · TanStack Router</text>
  <text x="72" y="63" fill="var(--text-muted)" font-size="12.5">createSignal · createMemo · createAsync · owner-scoped effects</text>

  <line x1="380" y1="80" x2="380" y2="102" stroke="var(--accent-strong)" stroke-width="1.8" marker-end="url(#layers-arrow-accent)"/>

  <!-- Layer 02: OXC Universal Compiler -->
  <rect x="16" y="106" width="728" height="64" rx="12" fill="var(--bg-elevated)" stroke="var(--border)" stroke-width="1.2"/>
  <rect x="30" y="124" width="28" height="28" rx="8" fill="var(--bg-subtle)" stroke="var(--border)" stroke-width="1"/>
  <text x="44" y="142" text-anchor="middle" fill="var(--text-muted)" font-size="11.5" font-weight="700">02</text>
  <text x="72" y="133" fill="var(--text)" font-size="15" font-weight="700" letter-spacing="-0.01em">OXC Universal Compiler</text>
  <text x="728" y="132" text-anchor="end" fill="var(--text-muted)" font-size="11.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">@solidnative-dev/compiler · metro</text>
  <text x="72" y="153" fill="var(--text-muted)" font-size="12.5">Babel-free universal TSX transform with composed Metro source maps</text>

  <line x1="380" y1="170" x2="380" y2="192" stroke="var(--border-strong)" stroke-width="1.6" marker-end="url(#layers-arrow-muted)"/>

  <!-- Layer 03: Transactional Renderer -->
  <rect x="16" y="196" width="728" height="64" rx="12" fill="var(--bg-elevated)" stroke="var(--border)" stroke-width="1.2"/>
  <rect x="30" y="214" width="28" height="28" rx="8" fill="var(--bg-subtle)" stroke="var(--border)" stroke-width="1"/>
  <text x="44" y="232" text-anchor="middle" fill="var(--text-muted)" font-size="11.5" font-weight="700">03</text>
  <text x="72" y="223" fill="var(--text)" font-size="15" font-weight="700" letter-spacing="-0.01em">Transactional Renderer</text>
  <text x="728" y="222" text-anchor="end" fill="var(--text-muted)" font-size="11.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">@solidnative-dev/renderer</text>
  <text x="72" y="243" fill="var(--text-muted)" font-size="12.5">Fine-grained node, prop, and text operations coalesced into atomic commits</text>

  <line x1="380" y1="260" x2="380" y2="282" stroke="var(--border-strong)" stroke-width="1.6" marker-end="url(#layers-arrow-muted)"/>

  <!-- Layer 04: Versioned Host Contract -->
  <rect x="16" y="286" width="728" height="64" rx="12" fill="var(--bg-subtle)" stroke="var(--accent)" stroke-opacity="0.6" stroke-width="1.4" stroke-dasharray="5 4"/>
  <rect x="30" y="304" width="28" height="28" rx="8" fill="var(--accent-soft)" stroke="var(--accent)" stroke-opacity="0.45" stroke-width="1"/>
  <text x="44" y="322" text-anchor="middle" fill="var(--accent-strong)" font-size="11.5" font-weight="750">04</text>
  <text x="72" y="313" fill="var(--text)" font-size="15" font-weight="700" letter-spacing="-0.01em">Versioned Host Contract</text>
  <text x="728" y="312" text-anchor="end" fill="var(--accent-strong)" font-size="11.5" font-weight="650" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">@solidnative-dev/host-contract</text>
  <text x="72" y="333" fill="var(--text-muted)" font-size="12.5">Platform-neutral commit, event, measurement, and UI-thread worklet protocol</text>

  <line x1="380" y1="350" x2="380" y2="372" stroke="var(--accent-strong)" stroke-width="1.8" marker-end="url(#layers-arrow-accent)"/>

  <!-- Layer 05: Native Host Backend -->
  <rect x="16" y="376" width="728" height="72" rx="12" fill="url(#layers-native-bg)" stroke="var(--border-strong)" stroke-width="1.4"/>
  <rect x="30" y="398" width="28" height="28" rx="8" fill="var(--bg)" stroke="var(--border-strong)" stroke-width="1"/>
  <text x="44" y="416" text-anchor="middle" fill="var(--text)" font-size="11.5" font-weight="750">05</text>
  <text x="72" y="405" fill="var(--text)" font-size="15" font-weight="700" letter-spacing="-0.01em">Native Host Backend</text>
  <text x="728" y="404" text-anchor="end" fill="var(--text-muted)" font-size="11.5" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">@solidnative-dev/fabric-host → RN 0.88.1</text>
  <text x="72" y="427" fill="var(--text-muted)" font-size="12.5">Hermes JSI · C++ Fabric ShadowTree · Yoga · TurboModules &amp; Nitro · UIKit / Android Views</text>
</svg>`;
}

function renderLandingPage() {
  return `
<section class="home-hero">
  <div class="home-hero-copy">
    <div class="hero-badge">Solid 2 · iOS &amp; Android · Beta</div>
    <h1>Solid 2, native to the metal.</h1>
    <p class="home-lead">
      Fine-grained signals compiled straight to native Fabric views—zero React,
      zero Fiber, 120&nbsp;Hz UI-thread animations.
    </p>
    <div class="hero-actions">
      <a class="btn btn-primary" href="/guides/quickstart/">Get Started</a>
      <a class="btn btn-secondary" href="/guides/why-solid-native/">Why Solid Native</a>
      <a class="btn btn-ghost" href="${REPOSITORY_URL}" target="_blank" rel="noopener noreferrer">GitHub</a>
    </div>
  </div>
  <div class="hero-emblem" aria-hidden="true">
    ${renderBrandMarkSvg({ idPrefix: "hero-sn", className: "hero-logo", width: 132, height: 132 })}
  </div>
</section>

<section class="home-showcase" aria-label="Example and highlights">
  <div class="code-block home-code">
    <div class="code-header">
      <span class="code-lang">Counter.tsx</span>
      <button class="copy-btn" type="button" data-copy>Copy</button>
    </div>
    <pre><code class="language-tsx">${highlightCode(HOME_SNIPPET_TSX, "tsx")}</code></pre>
  </div>
  <div class="home-pillars">
    <article class="pillar">
      <h3>Direct Fabric commits</h3>
      <p>Signals patch exact native props and text leaves with zero virtual DOM diffing.</p>
    </article>
    <article class="pillar">
      <h3>Babel-free OXC compiler</h3>
      <p>Compiles Solid 2 universal TSX straight inside Metro with composed source maps.</p>
    </article>
    <article class="pillar">
      <h3>Native navigation</h3>
      <p>TanStack Router drives real iOS &amp; Android stacks, headers, sheets, and tabs.</p>
    </article>
    <article class="pillar">
      <h3>120&nbsp;Hz UI-thread worklets</h3>
      <p>Springs, decay, and gestures run directly on CADisplayLink and Choreographer.</p>
    </article>
  </div>
</section>

<section class="home-architecture" aria-label="Shared Fabric architecture">
  <div class="home-arch-header">
    <div>
      <div class="home-arch-kicker">Shared Foundation</div>
      <h2>Same Fabric engine, zero React.</h2>
      <p>
        Solid Native connects Solid 2 directly to React Native&rsquo;s C++ Fabric renderer,
        Hermes JSI, and autolinked native modules—so you skip React and Fiber while keeping
        the full iOS and Android native ecosystem.
      </p>
    </div>
    <div class="home-arch-actions">
      <a class="btn btn-secondary" href="/guides/architecture/">Architecture</a>
      <a class="btn btn-ghost" href="/guides/authoring-packages/">Authoring Packages</a>
    </div>
  </div>
  <div class="home-arch-frame">
    ${renderSharedFabricDiagramSvg()}
  </div>
</section>

<section class="home-links" aria-label="Explore documentation">
  <a class="home-link-card" href="/guides/quickstart/">
    <strong>Quickstart</strong>
    <span>Create your first app via npm</span>
  </a>
  <a class="home-link-card" href="/guides/navigation/">
    <strong>Navigation</strong>
    <span>TanStack Router + native stacks</span>
  </a>
  <a class="home-link-card" href="/guides/devtools/">
    <strong>DevTools</strong>
    <span>UI Tree highlight &amp; causal traces</span>
  </a>
  <a class="home-link-card" href="/guides/status/">
    <strong>Status &amp; Benchmarks</strong>
    <span>120&nbsp;Hz device proofs &amp; roadmap</span>
  </a>
</section>`;
}

function renderLayout({
  origin,
  title,
  description,
  slug,
  groups,
  bodyHtml,
  tocHeadings,
  prevPage,
  nextPage,
  sourceDocPath,
  assets,
  isHome = false,
}) {
  const canonicalUrl = `${origin.replace(/\/$/u, "")}${routeHrefForSlug(slug)}`;
  const fullTitle = isHome
    ? "Solid Native — Solid 2 for iOS and Android"
    : `${title} · Solid Native`;
  const tocItems = tocHeadings.filter((h) => h.level === 2 || h.level === 3);
  const tocHtml =
    tocItems.length === 0
      ? ""
      : `<aside class="toc" aria-label="On this page">
  <div class="toc-title">On this page</div>
  <ul>
    ${tocItems
      .map(
        (heading) =>
          `<li class="toc-l${String(heading.level)}"><a href="#${escapeHtml(heading.id)}">${escapeHtml(heading.text)}</a></li>`,
      )
      .join("\n    ")}
  </ul>
</aside>`;

  const pagerHtml =
    prevPage !== undefined || nextPage !== undefined
      ? `<nav class="pager" aria-label="Page navigation">
  ${
    prevPage !== undefined
      ? `<a class="pager-link prev" href="${escapeHtml(routeHrefForSlug(prevPage.slug))}"><span class="pager-dir">Previous</span><span class="pager-label">${escapeHtml(prevPage.label)}</span></a>`
      : `<span></span>`
  }
  ${
    nextPage !== undefined
      ? `<a class="pager-link next" href="${escapeHtml(routeHrefForSlug(nextPage.slug))}"><span class="pager-dir">Next</span><span class="pager-label">${escapeHtml(nextPage.label)}</span></a>`
      : `<span></span>`
  }
</nav>`
      : "";

  const editLink =
    sourceDocPath === undefined
      ? ""
      : `<div class="doc-footer">
  <a href="${REPOSITORY_BLOB_BASE}/${escapeHtml(sourceDocPath)}" target="_blank" rel="noopener noreferrer">View source on GitHub</a>
  <span>Canonical docs: <a href="${escapeHtml(canonicalUrl)}">solidnative.dev</a></span>
</div>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Solid Native" />
  <meta property="og:title" content="${escapeHtml(fullTitle)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta name="twitter:card" content="summary" />
  <meta name="color-scheme" content="dark light" />
  <meta name="theme-color" content="#03152c" media="(prefers-color-scheme: dark)" />
  <meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
  <link rel="icon" type="image/svg+xml" href="${escapeHtml(assets.faviconDarkHref)}" media="(prefers-color-scheme: dark)" data-favicon />
  <link rel="icon" type="image/svg+xml" href="${escapeHtml(assets.faviconLightHref)}" media="(prefers-color-scheme: light)" data-favicon />
  <link rel="stylesheet" href="${escapeHtml(assets.stylesHref)}" />
  <script>
    (function () {
      try {
        var saved = localStorage.getItem("sn-theme");
        if (saved === "light" || saved === "dark") {
          document.documentElement.dataset.theme = saved;
          var icons = document.querySelectorAll('link[rel="icon"][data-favicon]');
          if (icons.length) {
            for (var i = 1; i < icons.length; i++) icons[i].remove();
            icons[0].removeAttribute("media");
            icons[0].href = saved === "light" ? ${JSON.stringify(assets.faviconLightHref)} : ${JSON.stringify(assets.faviconDarkHref)};
          }
        }
      } catch (e) {}
    })();
  </script>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="topbar-left">
        <button class="icon-btn mobile-menu-btn" type="button" data-menu-toggle aria-label="Toggle navigation" aria-expanded="false">${ICON_MENU}</button>
        <a class="brand" href="/">
          ${renderBrandMarkSvg({ idPrefix: "nav-sn", className: "brand-logo", width: 30, height: 30 })}
          <span class="brand-name">Solid Native</span>
        </a>
        <nav class="topbar-nav" aria-label="Primary">
          <a class="topbar-link${slug.startsWith("guides/") && slug !== "guides/architecture" && slug !== "guides/status" ? " active" : ""}" href="/guides/quickstart/">Guides</a>
          <a class="topbar-link${slug === "guides/architecture" ? " active" : ""}" href="/guides/architecture/">Architecture</a>
          <a class="topbar-link${slug === "guides/status" ? " active" : ""}" href="/guides/status/">Status</a>
        </nav>
      </div>
      <div class="topbar-right">
        <button class="search-trigger" type="button" data-search-open aria-label="Search documentation">
          ${ICON_SEARCH}
          <span>Search docs…</span>
          <kbd>⌘K</kbd>
        </button>
        <a class="icon-btn" href="${REPOSITORY_URL}" target="_blank" rel="noopener noreferrer" aria-label="Solid Native on GitHub">${ICON_GITHUB}</a>
        <button class="icon-btn theme-btn" type="button" data-theme-toggle aria-label="Toggle color theme">${ICON_THEME}</button>
      </div>
    </div>
  </header>

  ${
    isHome
      ? `<nav class="sidebar home-mobile-drawer" data-sidebar aria-label="Mobile navigation">
    ${renderSidebarHtml(groups, slug)}
  </nav>
  <div class="sidebar-backdrop" data-sidebar-backdrop hidden></div>
  <main class="home-shell">
    ${renderLandingPage()}
    <footer class="home-footer">
      <span>Solid Native · Beta (Solid 2.0.4 · RN 0.88.1 Fabric)</span>
      <nav aria-label="Footer">
        <a href="/guides/quickstart/">Guides</a>
        <a href="/guides/architecture/">Architecture</a>
        <a href="/guides/status/">Status</a>
        <a href="/contributing/">Contributing</a>
        <a href="${REPOSITORY_URL}" target="_blank" rel="noopener noreferrer">GitHub</a>
      </nav>
    </footer>
  </main>`
      : `<div class="layout">
    <nav class="sidebar" data-sidebar aria-label="Documentation navigation">
      ${renderSidebarHtml(groups, slug)}
    </nav>
    <div class="sidebar-backdrop" data-sidebar-backdrop hidden></div>

    <main class="content">
      <article class="prose">
        ${bodyHtml}
      </article>
      ${pagerHtml}
      ${editLink}
    </main>

    ${tocHtml}
  </div>`
  }

  <div class="search-modal" data-search-modal hidden role="dialog" aria-modal="true" aria-label="Search documentation">
    <div class="search-panel">
      <div class="search-input-row">
        ${ICON_SEARCH}
        <input type="search" data-search-input placeholder="Search Solid Native guides (quickstart, navigation, worklets, devtools)…" autocomplete="off" />
        <button class="icon-btn" type="button" data-search-close aria-label="Close search">${ICON_CLOSE}</button>
      </div>
      <div class="search-results" data-search-results></div>
    </div>
  </div>

  <script src="${escapeHtml(assets.siteJsHref)}" defer></script>
</body>
</html>
`;
}

const FAVICON_DARK_SVG = renderStandaloneLogoSvg("dark");
const FAVICON_LIGHT_SVG = renderStandaloneLogoSvg("light");
const FAVICON_SVG = FAVICON_DARK_SVG;

const STYLES_CSS = `:root {
  --bg: #03152c;
  --bg-elevated: #071e3b;
  --bg-subtle: #0c284e;
  --border: #173a68;
  --border-strong: #23508b;
  --text: #edf4fc;
  --text-muted: #93b0d4;
  --accent: #0aa0ef;
  --accent-strong: #65c5ff;
  --accent-soft: rgba(10, 160, 239, 0.16);
  --btn-primary-bg: #0aa0ef;
  --btn-primary-text: #03152c;
  --hero-bg: radial-gradient(circle at 86% 24%, rgba(101, 197, 255, 0.2), transparent 48%), linear-gradient(135deg, #071e3d 0%, #0a2f60 55%, #062145 100%);
  --emblem-bg: radial-gradient(circle at 50% 50%, rgba(101, 197, 255, 0.24) 0%, rgba(10, 160, 239, 0.08) 48%, transparent 72%);
  --code-bg: #051833;
  --warning-bg: rgba(255, 212, 0, 0.1);
  --warning-border: #ffd400;
  --note-bg: rgba(10, 160, 239, 0.12);
  --note-border: #0aa0ef;
  --shadow: 0 18px 48px rgba(1, 8, 18, 0.55);
  --logo-shell-top: #0b2b54;
  --logo-shell-bottom: #051833;
  --logo-screen: #04162e;
  --logo-sheen-start: #65c5ff;
  --logo-sheen-end: #0aa0ef;
  --logo-rim-opacity: 0.65;
  --logo-pill: #2b5a94;
  --logo-face: #ffffff;
  --tok-kw: #7dd3fc;
  --tok-str: #7ee7c7;
  --tok-com: #6c8bb0;
  --tok-num: #ffd400;
  --tok-tag: #65c5ff;
  --tok-type: #a5d8ff;
}

@media (prefers-color-scheme: light) {
  :root:not([data-theme="dark"]) {
    --bg: #ffffff;
    --bg-elevated: #ffffff;
    --bg-subtle: #f5f7fa;
    --border: #dfe4ec;
    --border-strong: #c3ccd9;
    --text: #03152c;
    --text-muted: #52647a;
    --accent: #0a4593;
    --accent-strong: #0265b2;
    --accent-soft: rgba(0, 142, 220, 0.1);
    --btn-primary-bg: #0a4593;
    --btn-primary-text: #ffffff;
    --hero-bg: radial-gradient(circle at 86% 24%, rgba(0, 142, 220, 0.13), transparent 50%), linear-gradient(135deg, #f8fbff 0%, #edf4fc 100%);
    --emblem-bg: radial-gradient(circle at 50% 50%, rgba(0, 142, 220, 0.16) 0%, rgba(2, 101, 178, 0.05) 48%, transparent 72%);
    --code-bg: #f3f5f9;
    --warning-bg: #fffbeb;
    --warning-border: #d97706;
    --note-bg: #eef7fd;
    --note-border: #0265b2;
    --shadow: 0 18px 48px rgba(3, 21, 44, 0.12);
    --logo-shell-top: #eef5fc;
    --logo-shell-bottom: #dceaf8;
    --logo-screen: #ffffff;
    --logo-sheen-start: #008edc;
    --logo-sheen-end: #0265b2;
    --logo-rim-opacity: 0.45;
    --logo-pill: #b4cbe4;
    --logo-face: #0a4593;
    --tok-kw: #0a4593;
    --tok-str: #046c4e;
    --tok-com: #6b7f99;
    --tok-num: #b45309;
    --tok-tag: #0265b2;
    --tok-type: #0070c0;
  }
}

:root[data-theme="light"] {
  --bg: #ffffff;
  --bg-elevated: #ffffff;
  --bg-subtle: #f5f7fa;
  --border: #dfe4ec;
  --border-strong: #c3ccd9;
  --text: #03152c;
  --text-muted: #52647a;
  --accent: #0a4593;
  --accent-strong: #0265b2;
  --accent-soft: rgba(0, 142, 220, 0.1);
  --btn-primary-bg: #0a4593;
  --btn-primary-text: #ffffff;
  --hero-bg: radial-gradient(circle at 86% 24%, rgba(0, 142, 220, 0.13), transparent 50%), linear-gradient(135deg, #f8fbff 0%, #edf4fc 100%);
  --emblem-bg: radial-gradient(circle at 50% 50%, rgba(0, 142, 220, 0.16) 0%, rgba(2, 101, 178, 0.05) 48%, transparent 72%);
  --code-bg: #f3f5f9;
  --warning-bg: #fffbeb;
  --warning-border: #d97706;
  --note-bg: #eef7fd;
  --note-border: #0265b2;
  --shadow: 0 18px 48px rgba(3, 21, 44, 0.12);
  --logo-shell-top: #eef5fc;
  --logo-shell-bottom: #dceaf8;
  --logo-screen: #ffffff;
  --logo-sheen-start: #008edc;
  --logo-sheen-end: #0265b2;
  --logo-rim-opacity: 0.45;
  --logo-pill: #b4cbe4;
  --logo-face: #0a4593;
  --tok-kw: #0a4593;
  --tok-str: #046c4e;
  --tok-com: #6b7f99;
  --tok-num: #b45309;
  --tok-tag: #0265b2;
  --tok-type: #0070c0;
}

* { box-sizing: border-box; }
html { scroll-behavior: smooth; scroll-padding-top: 76px; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
  line-height: 1.65;
  -webkit-font-smoothing: antialiased;
}

a { color: var(--accent-strong); text-decoration: none; }
a:hover { text-decoration: underline; }

.topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  height: 60px;
  background: color-mix(in srgb, var(--bg) 88%, transparent);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border);
}
.topbar-inner {
  max-width: 1440px;
  height: 100%;
  margin: 0 auto;
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.topbar-left, .topbar-right { display: flex; align-items: center; gap: 12px; }
.topbar-nav { display: flex; align-items: center; gap: 16px; margin-left: 16px; }
.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--text);
  font-weight: 750;
  font-size: 16px;
  letter-spacing: -0.01em;
}
.brand:hover { text-decoration: none; }
.brand-logo { display: block; flex: 0 0 auto; }
.topbar-link { color: var(--text-muted); font-size: 14px; font-weight: 600; transition: color 0.12s ease; }
.topbar-link:hover, .topbar-link.active { color: var(--text); text-decoration: none; }
.topbar-link.active { color: var(--accent-strong); }

.icon-btn {
  appearance: none;
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text);
  border-radius: 8px;
  width: 34px;
  height: 34px;
  cursor: pointer;
  font-size: 15px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: border-color 0.12s ease, color 0.12s ease;
}
.icon-btn:hover { border-color: var(--accent); text-decoration: none; }
.mobile-menu-btn { display: none; }
.home-mobile-drawer { display: none; }
.theme-btn .icon-moon { display: none; }
@media (prefers-color-scheme: light) {
  :root:not([data-theme="dark"]) .theme-btn .icon-sun { display: none; }
  :root:not([data-theme="dark"]) .theme-btn .icon-moon { display: block; }
}
:root[data-theme="light"] .theme-btn .icon-sun { display: none; }
:root[data-theme="light"] .theme-btn .icon-moon { display: block; }

.search-trigger {
  appearance: none;
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text-muted);
  border-radius: 9px;
  padding: 6px 10px 6px 12px;
  font-size: 13px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  transition: border-color 0.12s ease, color 0.12s ease;
}
.search-trigger:hover { border-color: var(--accent); color: var(--text); }
.search-trigger kbd {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  padding: 1px 6px;
  border: 1px solid var(--border);
  border-radius: 5px;
  background: var(--bg-subtle);
}

.layout {
  max-width: 1440px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: 268px minmax(0, 1fr) 232px;
  gap: 0;
}

.sidebar {
  position: sticky;
  top: 60px;
  height: calc(100vh - 60px);
  overflow-y: auto;
  padding: 24px 16px 40px 20px;
  border-right: 1px solid var(--border);
}
.nav-group { margin-bottom: 20px; }
.nav-group h2,
.nav-collapsible > summary {
  margin: 0 0 8px 10px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-muted);
}
.nav-collapsible > summary {
  list-style: none;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 8px 4px 0;
  user-select: none;
}
.nav-collapsible > summary::-webkit-details-marker { display: none; }
.nav-collapsible > summary::after {
  content: "▸";
  font-size: 11px;
  transition: transform 0.14s ease;
}
.nav-collapsible[open] > summary::after { transform: rotate(90deg); }
.nav-collapsible > summary:hover { color: var(--text); }
.nav-group ul { list-style: none; margin: 0; padding: 0; }
.nav-group a {
  display: block;
  padding: 6px 10px;
  border-radius: 7px;
  font-size: 14px;
  color: var(--text-muted);
  transition: background 0.12s ease, color 0.12s ease;
}
.nav-group a:hover { background: var(--bg-subtle); color: var(--text); text-decoration: none; }
.nav-group a[aria-current="page"] {
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-weight: 650;
}

.content {
  min-width: 0;
  padding: 32px 44px 72px;
}

.home-shell {
  max-width: 1080px;
  margin: 0 auto;
  padding: 52px 24px 64px;
}
.home-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 36px;
  padding: 44px;
  border-radius: 20px;
  background: var(--hero-bg);
  border: 1px solid var(--border);
  margin-bottom: 28px;
}
.home-hero-copy { min-width: 0; flex: 1; }
.home-hero h1 {
  margin: 0 0 14px;
  font-size: clamp(32px, 4.6vw, 48px);
  line-height: 1.08;
  letter-spacing: -0.035em;
}
.home-lead {
  margin: 0 0 26px;
  max-width: 54ch;
  font-size: 18px;
  line-height: 1.55;
  color: var(--text-muted);
}
.hero-emblem {
  flex: 0 0 auto;
  width: 152px;
  height: 152px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--emblem-bg);
}
.hero-logo {
  display: block;
  width: 132px;
  height: 132px;
  filter: drop-shadow(0 14px 28px rgba(2, 101, 178, 0.3));
}
.logo-ribbon {
  filter: drop-shadow(0 2px 4px rgba(3, 21, 44, 0.35));
}
.hero-badge {
  display: inline-block;
  font-size: 12px;
  font-weight: 700;
  color: var(--accent-strong);
  background: var(--accent-soft);
  border: 1px solid color-mix(in srgb, var(--accent) 42%, transparent);
  padding: 4px 11px;
  border-radius: 999px;
  margin-bottom: 16px;
}
.hero-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.btn {
  display: inline-flex;
  align-items: center;
  padding: 10px 18px;
  border-radius: 9px;
  font-size: 14px;
  font-weight: 650;
  border: 1px solid transparent;
}
.btn:hover { text-decoration: none; }
.btn-primary { background: var(--btn-primary-bg); color: var(--btn-primary-text); }
.btn-primary:hover { filter: brightness(1.08); }
.btn-secondary { background: var(--bg-elevated); border-color: var(--border); color: var(--text); }
.btn-secondary:hover { border-color: var(--accent); }
.btn-ghost { color: var(--text-muted); border-color: var(--border); }
.btn-ghost:hover { color: var(--text); border-color: var(--accent); }

.home-showcase {
  display: grid;
  grid-template-columns: minmax(0, 1.38fr) minmax(0, 1fr);
  gap: 20px;
  align-items: stretch;
  margin-bottom: 24px;
}
.home-code {
  margin: 0;
  display: flex;
  flex-direction: column;
}
.code-block.home-code pre { flex: 1; padding: 14px 16px; font-size: 12.2px; line-height: 1.44; }
.home-pillars {
  display: grid;
  grid-template-columns: 1fr;
  grid-template-rows: repeat(4, 1fr);
  gap: 12px;
}
.pillar {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 16px 20px;
  border-radius: 12px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
}
.pillar h3 { margin: 0 0 4px; font-size: 15px; letter-spacing: -0.01em; }
.pillar p { margin: 0; font-size: 13.5px; color: var(--text-muted); line-height: 1.5; }

.home-architecture {
  padding: 28px;
  border-radius: 18px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  margin-bottom: 24px;
}
.home-arch-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 20px;
}
.home-arch-kicker {
  font-size: 11px;
  font-weight: 750;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--accent-strong);
  margin-bottom: 6px;
}
.home-arch-header h2 {
  margin: 0 0 8px;
  font-size: clamp(21px, 2.5vw, 27px);
  line-height: 1.2;
  letter-spacing: -0.025em;
}
.home-arch-header p {
  margin: 0;
  max-width: 62ch;
  font-size: 14.5px;
  color: var(--text-muted);
  line-height: 1.55;
}
.home-arch-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  flex-shrink: 0;
}
.home-arch-frame {
  overflow-x: auto;
  border-radius: 14px;
  background: var(--bg);
  border: 1px solid var(--border);
  padding: 12px;
}
.arch-diagram-svg {
  display: block;
  width: 100%;
  min-width: 680px;
  height: auto;
  font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
}

.home-links {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 40px;
}
.home-link-card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 16px 18px;
  border-radius: 12px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  transition: border-color 0.14s ease, transform 0.14s ease;
}
.home-link-card:hover { border-color: var(--accent); transform: translateY(-1px); text-decoration: none; }
.home-link-card strong { color: var(--text); font-size: 14.5px; }
.home-link-card span { color: var(--text-muted); font-size: 13px; }

.home-footer {
  padding-top: 22px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  color: var(--text-muted);
}
.home-footer nav { display: flex; gap: 16px; }
.home-footer a { color: var(--text-muted); }
.home-footer a:hover { color: var(--text); }

.prose h1 { font-size: 32px; line-height: 1.2; letter-spacing: -0.025em; margin: 0 0 18px; }
.prose h2 {
  font-size: 22px;
  line-height: 1.3;
  letter-spacing: -0.015em;
  margin: 36px 0 12px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
}
.prose h3 { font-size: 17px; margin: 24px 0 8px; }
.prose h4 { font-size: 15px; margin: 18px 0 6px; }
.heading-anchor {
  margin-left: 8px;
  color: var(--text-muted);
  opacity: 0;
  font-weight: 500;
  transition: opacity 0.12s ease;
}
.prose h2:hover .heading-anchor,
.prose h3:hover .heading-anchor,
.prose h4:hover .heading-anchor { opacity: 1; }
.prose p { margin: 0 0 16px; }
.prose ul, .prose ol { margin: 0 0 16px; padding-left: 24px; }
.prose li { margin: 5px 0; }
.prose hr { border: 0; border-top: 1px solid var(--border); margin: 28px 0; }
.prose blockquote {
  margin: 18px 0;
  padding: 12px 16px;
  border-left: 3px solid var(--accent);
  background: var(--bg-subtle);
  border-radius: 0 8px 8px 0;
  color: var(--text-muted);
}
.prose blockquote p:last-child { margin-bottom: 0; }
.prose code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.88em;
  background: var(--bg-subtle);
  border: 1px solid var(--border);
  border-radius: 5px;
  padding: 1px 5px;
  white-space: nowrap;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}
.prose a code {
  color: var(--accent-strong);
  border-color: color-mix(in srgb, var(--accent) 45%, var(--border));
  transition: border-color 0.12s ease, background 0.12s ease;
}
.prose a:hover code {
  border-color: var(--accent-strong);
  background: var(--accent-soft);
}
.doc-diagram-frame {
  margin: 22px 0;
  padding: 12px;
  border-radius: 14px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  overflow-x: auto;
}
.doc-diagram-svg {
  display: block;
  width: 100%;
  min-width: 560px;
  height: auto;
  font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
}

.code-block {
  margin: 18px 0;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid var(--border);
  background: var(--code-bg);
}
.code-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 7px 12px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-subtle);
  font-size: 12px;
  color: var(--text-muted);
}
.copy-btn {
  appearance: none;
  border: 1px solid var(--border);
  background: var(--bg-elevated);
  color: var(--text-muted);
  border-radius: 6px;
  padding: 3px 9px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.copy-btn:hover { color: var(--text); border-color: var(--accent); }
.code-block pre {
  margin: 0;
  padding: 14px 16px;
  overflow-x: auto;
  font-size: 13px;
  line-height: 1.55;
}
.code-block code { background: none; border: 0; padding: 0; font-size: inherit; white-space: pre; }
.tok-kw { color: var(--tok-kw); font-weight: 600; }
.tok-str { color: var(--tok-str); }
.tok-com { color: var(--tok-com); font-style: italic; }
.tok-num { color: var(--tok-num); }
.tok-tag { color: var(--tok-tag); }
.tok-type { color: var(--tok-type); }

.table-wrap { overflow-x: auto; margin: 18px 0; }
.prose table { width: 100%; border-collapse: collapse; font-size: 14px; }
.prose th, .prose td {
  border: 1px solid var(--border);
  padding: 9px 12px;
  text-align: left;
  vertical-align: top;
}
.prose th { background: var(--bg-subtle); font-weight: 650; }

.callout {
  margin: 18px 0;
  padding: 14px 16px;
  border-radius: 10px;
  border: 1px solid var(--border);
  border-left-width: 4px;
  background: var(--note-bg);
  border-left-color: var(--note-border);
}
.callout-warning, .callout-caution {
  background: var(--warning-bg);
  border-left-color: var(--warning-border);
}
.callout-tip, .callout-important {
  background: var(--accent-soft);
  border-left-color: var(--accent);
}
.callout-title {
  font-size: 12px;
  font-weight: 750;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  margin-bottom: 6px;
}
.callout-body p:last-child { margin-bottom: 0; }

.toc {
  position: sticky;
  top: 60px;
  height: calc(100vh - 60px);
  overflow-y: auto;
  padding: 28px 18px 40px 16px;
  border-left: 1px solid var(--border);
  font-size: 13px;
}
.toc-title {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-muted);
  margin-bottom: 10px;
}
.toc ul { list-style: none; margin: 0; padding: 0; }
.toc li { margin: 5px 0; }
.toc-l3 { padding-left: 12px; }
.toc a { color: var(--text-muted); transition: color 0.12s ease; }
.toc a:hover, .toc a.active { color: var(--accent-strong); text-decoration: none; }
.toc a.active { font-weight: 650; }

.pager {
  margin-top: 44px;
  padding-top: 22px;
  border-top: 1px solid var(--border);
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.pager-link {
  display: flex;
  flex-direction: column;
  padding: 14px 16px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--bg-elevated);
}
.pager-link:hover { border-color: var(--accent); text-decoration: none; }
.pager-link.next { text-align: right; }
.pager-dir { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--text-muted); }
.pager-label { font-size: 15px; font-weight: 650; color: var(--text); }

.doc-footer {
  margin-top: 26px;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  color: var(--text-muted);
}

.search-modal {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: rgba(0, 0, 0, 0.55);
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: 10vh 16px 16px;
}
.search-modal[hidden] { display: none; }
.search-panel {
  width: min(640px, 100%);
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: var(--shadow);
  overflow: hidden;
}
.search-input-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--border);
}
.search-input-row input {
  flex: 1;
  background: transparent;
  border: 0;
  color: var(--text);
  font-size: 15px;
  outline: none;
}
.search-results {
  max-height: 55vh;
  overflow-y: auto;
  padding: 8px;
}
.search-item {
  display: block;
  padding: 10px 12px;
  border-radius: 8px;
  color: var(--text);
}
.search-item:hover { background: var(--bg-subtle); text-decoration: none; }
.search-item-title { font-weight: 650; font-size: 14px; }
.search-item-meta { font-size: 12px; color: var(--accent-strong); margin-left: 8px; }
.search-item-excerpt { font-size: 12.5px; color: var(--text-muted); margin-top: 2px; }
.search-empty { padding: 18px; text-align: center; color: var(--text-muted); font-size: 14px; }

@media (max-width: 1180px) {
  .layout { grid-template-columns: 248px minmax(0, 1fr); }
  .toc { display: none; }
}
@media (max-width: 860px) {
  .layout { grid-template-columns: minmax(0, 1fr); }
  .mobile-menu-btn { display: inline-flex; }
  .sidebar {
    display: block;
    position: fixed;
    top: 60px;
    left: 0;
    bottom: 0;
    width: 280px;
    z-index: 45;
    background: var(--bg);
    transform: translateX(-100%);
    transition: transform 0.18s ease;
  }
  .sidebar.open { transform: translateX(0); }
  .sidebar-backdrop {
    position: fixed;
    inset: 60px 0 0 0;
    z-index: 40;
    background: rgba(0, 0, 0, 0.45);
  }
  .content { padding: 22px 18px 56px; }
  .topbar-nav { display: none; }
  .home-shell { padding: 24px 16px 48px; }
  .home-hero { flex-direction: column-reverse; align-items: flex-start; padding: 26px 22px; gap: 18px; }
  .hero-emblem { width: 92px; height: 92px; }
  .hero-logo { width: 80px; height: 80px; }
  .home-showcase { grid-template-columns: 1fr; }
  .home-architecture { padding: 20px 16px; }
  .home-arch-header { flex-direction: column; align-items: flex-start; gap: 14px; }
  .home-links { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .search-trigger span { display: none; }
}
`;

function renderSiteJs(faviconDarkHref, faviconLightHref) {
  return `(() => {
  const root = document.documentElement;
  const themeBtn = document.querySelector("[data-theme-toggle]");
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const prefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;
      const current = root.dataset.theme || (prefersLight ? "light" : "dark");
      const next = current === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      const icons = document.querySelectorAll('link[rel="icon"][data-favicon]');
      if (icons.length) {
        for (let i = 1; i < icons.length; i += 1) icons[i].remove();
        icons[0].removeAttribute("media");
        icons[0].href = next === "light" ? ${JSON.stringify(faviconLightHref)} : ${JSON.stringify(faviconDarkHref)};
      }
      try { localStorage.setItem("sn-theme", next); } catch {}
    });
  }

  const menuBtn = document.querySelector("[data-menu-toggle]");
  const sidebar = document.querySelector("[data-sidebar]");
  const backdrop = document.querySelector("[data-sidebar-backdrop]");
  const setMenuOpen = (open) => {
    if (!sidebar || !backdrop || !menuBtn) return;
    sidebar.classList.toggle("open", open);
    backdrop.hidden = !open;
    menuBtn.setAttribute("aria-expanded", String(open));
  };
  menuBtn?.addEventListener("click", () => setMenuOpen(!sidebar?.classList.contains("open")));
  backdrop?.addEventListener("click", () => setMenuOpen(false));

  document.addEventListener("click", async (event) => {
    const button = event.target instanceof Element ? event.target.closest("[data-copy]") : null;
    if (!button) return;
    const code = button.closest(".code-block")?.querySelector("pre code")?.textContent ?? "";
    try {
      await navigator.clipboard.writeText(code);
      button.textContent = "Copied";
      setTimeout(() => { button.textContent = "Copy"; }, 1400);
    } catch {
      button.textContent = "Failed";
    }
  });

  const modal = document.querySelector("[data-search-modal]");
  const input = document.querySelector("[data-search-input]");
  const resultsEl = document.querySelector("[data-search-results]");
  let indexPromise;
  const loadIndex = () => {
    indexPromise ??= fetch("/search-index.json").then((r) => r.json()).catch(() => []);
    return indexPromise;
  };
  const escape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const renderResults = (items, query) => {
    if (!resultsEl) return;
    const q = query.trim().toLowerCase();
    const matches = q.length === 0
      ? items.slice(0, 8)
      : items.filter((item) =>
          item.title.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q) ||
          item.headings.toLowerCase().includes(q) ||
          item.excerpt.toLowerCase().includes(q)
        ).slice(0, 12);
    if (matches.length === 0) {
      resultsEl.innerHTML = '<div class="search-empty">No documentation pages match this search.</div>';
      return;
    }
    resultsEl.innerHTML = matches.map((item) =>
      '<a class="search-item" href="' + escape(item.href) + '">' +
        '<div><span class="search-item-title">' + escape(item.title) + '</span>' +
        '<span class="search-item-meta">' + escape(item.group) + '</span></div>' +
        '<div class="search-item-excerpt">' + escape(item.excerpt) + '</div>' +
      '</a>'
    ).join("");
  };
  const openSearch = async () => {
    if (!modal || !input) return;
    modal.hidden = false;
    input.focus();
    const items = await loadIndex();
    renderResults(items, input.value);
  };
  const closeSearch = () => {
    if (!modal) return;
    modal.hidden = true;
  };
  document.querySelector("[data-search-open]")?.addEventListener("click", openSearch);
  document.querySelector("[data-search-close]")?.addEventListener("click", closeSearch);
  modal?.addEventListener("click", (event) => {
    if (event.target === modal) closeSearch();
  });
  input?.addEventListener("input", async () => {
    const items = await loadIndex();
    renderResults(items, input.value);
  });
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (modal?.hidden) void openSearch();
      else closeSearch();
    } else if (event.key === "/" && document.activeElement?.tagName !== "INPUT" && modal?.hidden) {
      event.preventDefault();
      void openSearch();
    } else if (event.key === "Escape") {
      closeSearch();
      setMenuOpen(false);
    }
  });
  const tocLinks = Array.from(document.querySelectorAll(".toc a[href^='#']"));
  if (tocLinks.length > 0 && "IntersectionObserver" in window) {
    const byId = new Map(tocLinks.map((link) => [link.getAttribute("href").slice(1), link]));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const active = byId.get(entry.target.id);
          if (!active) continue;
          for (const link of tocLinks) link.classList.remove("active");
          active.classList.add("active");
        }
      },
      { rootMargin: "-72px 0px -70% 0px", threshold: 0 },
    );
    for (const id of byId.keys()) {
      const heading = document.getElementById(id);
      if (heading) observer.observe(heading);
    }
  }
})();
`;
}

const CLOUDFLARE_HEADERS = `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()

/assets/*
  Cache-Control: public, max-age=31536000, immutable
`;

export async function buildDocsSite(options = {}) {
  const repoRoot = options.repoRoot ?? REPO_ROOT;
  const outDir = options.outDir ?? DEFAULT_OUT_DIR;
  const origin = (options.origin ?? DEFAULT_ORIGIN).replace(/\/$/u, "");

  const discoveredDocs = await discoverMarkdownDocs(repoRoot);
  const { groups, orderedPages, docPathToSlug } =
    buildSidebarAndPages(discoveredDocs);

  await rm(outDir, { recursive: true, force: true });
  await mkdir(path.join(outDir, "assets"), { recursive: true });

  const stylesName = `styles.${assetFingerprint(STYLES_CSS)}.css`;
  const faviconDarkName = `favicon-dark.${assetFingerprint(FAVICON_DARK_SVG)}.svg`;
  const faviconLightName = `favicon-light.${assetFingerprint(FAVICON_LIGHT_SVG)}.svg`;
  const faviconDarkHref = `/assets/${faviconDarkName}`;
  const faviconLightHref = `/assets/${faviconLightName}`;
  const siteJsSource = renderSiteJs(faviconDarkHref, faviconLightHref);
  const siteJsName = `site.${assetFingerprint(siteJsSource)}.js`;
  const assets = {
    stylesName,
    stylesHref: `/assets/${stylesName}`,
    siteJsName,
    siteJsHref: `/assets/${siteJsName}`,
    faviconDarkName,
    faviconDarkHref,
    faviconLightName,
    faviconLightHref,
  };

  await Promise.all([
    writeFile(path.join(outDir, "assets", stylesName), STYLES_CSS, "utf8"),
    writeFile(path.join(outDir, "assets", siteJsName), siteJsSource, "utf8"),
    writeFile(path.join(outDir, "assets", "favicon.svg"), FAVICON_SVG, "utf8"),
    writeFile(
      path.join(outDir, "assets", faviconDarkName),
      FAVICON_DARK_SVG,
      "utf8",
    ),
    writeFile(
      path.join(outDir, "assets", faviconLightName),
      FAVICON_LIGHT_SVG,
      "utf8",
    ),
    writeFile(path.join(outDir, "_headers"), CLOUDFLARE_HEADERS, "utf8"),
    writeFile(path.join(outDir, "_redirects"), LEGACY_REDIRECTS, "utf8"),
  ]);

  const searchIndex = [];
  const sitemapUrls = [`${origin}/`];
  const unresolvedMarkdownLinks = [];

  const homeHtml = renderLayout({
    origin,
    title: "Solid Native",
    description:
      "Solid 2 for real iOS and Android apps—fine-grained signals compiled directly to native Fabric views with zero React or Fiber overhead.",
    slug: "",
    groups,
    bodyHtml: "",
    tocHeadings: [],
    assets,
    isHome: true,
  });
  await writeFile(path.join(outDir, "index.html"), homeHtml, "utf8");

  for (let index = 0; index < orderedPages.length; index += 1) {
    const page = orderedPages[index];
    const sourceFile = path.join(repoRoot, page.docPath);
    const rawMarkdown = await readFile(sourceFile, "utf8");
    const rendered = renderMarkdown(rawMarkdown, {
      sourceDocPath: page.docPath,
      docPathToSlug,
      unresolvedMarkdownLinks,
    });
    const title =
      rendered.headings.find((heading) => heading.level === 1)?.text ??
      page.label;
    const description =
      extractDescription(rawMarkdown) ||
      `${title} — Solid Native documentation.`;
    const prevPage = index > 0 ? orderedPages[index - 1] : undefined;
    const nextPage =
      index + 1 < orderedPages.length ? orderedPages[index + 1] : undefined;

    const html = renderLayout({
      origin,
      title,
      description,
      slug: page.slug,
      groups,
      bodyHtml: rendered.html,
      tocHeadings: rendered.headings,
      prevPage,
      nextPage,
      sourceDocPath: page.docPath,
      assets,
      isHome: false,
    });

    const pageDir =
      page.slug === "" ? outDir : path.join(outDir, ...page.slug.split("/"));
    await mkdir(pageDir, { recursive: true });
    await writeFile(path.join(pageDir, "index.html"), html, "utf8");

    const href = routeHrefForSlug(page.slug);
    sitemapUrls.push(`${origin}${href}`);
    searchIndex.push({
      title,
      group: page.group,
      href,
      headings: rendered.headings.map((heading) => heading.text).join(" · "),
      excerpt: description,
    });
  }

  if (unresolvedMarkdownLinks.length > 0) {
    const details = unresolvedMarkdownLinks
      .map((entry) => `${entry.sourceDocPath} -> ${entry.href}`)
      .join(", ");
    throw new Error(
      `Found unresolved internal Markdown documentation links: ${details}`,
    );
  }

  const notFoundHtml = renderLayout({
    origin,
    title: "Page Not Found",
    description: "The requested Solid Native documentation page was not found.",
    slug: "404",
    groups,
    bodyHtml: `<h1>Page not found</h1><p>This documentation route does not exist on <code>solidnative.dev</code>.</p><p><a href="/">Return to the Solid Native documentation home</a> or press <kbd>⌘K</kbd> / <kbd>/</kbd> to search.</p>`,
    tocHeadings: [],
    assets,
  });
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls.map((url) => `  <url><loc>${escapeHtml(url)}</loc></url>`).join("\n")}
</urlset>
`;
  const robotsTxt = `User-agent: *
Allow: /

Sitemap: ${origin}/sitemap.xml
`;

  await Promise.all([
    writeFile(path.join(outDir, "404.html"), notFoundHtml, "utf8"),
    writeFile(
      path.join(outDir, "search-index.json"),
      JSON.stringify(searchIndex, null, 2),
      "utf8",
    ),
    writeFile(path.join(outDir, "sitemap.xml"), sitemapXml, "utf8"),
    writeFile(path.join(outDir, "robots.txt"), robotsTxt, "utf8"),
  ]);

  return {
    outDir,
    origin,
    assets,
    pageCount: orderedPages.length,
    pages: orderedPages.map((page) => ({
      docPath: page.docPath,
      href: routeHrefForSlug(page.slug),
    })),
  };
}

function parseCliArgs(argv) {
  let outDir = DEFAULT_OUT_DIR;
  let origin = process.env.SOLID_NATIVE_DOCS_ORIGIN ?? DEFAULT_ORIGIN;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--out-dir" && argv[index + 1] !== undefined) {
      outDir = path.resolve(argv[++index]);
    } else if (arg === "--origin" && argv[index + 1] !== undefined) {
      origin = argv[++index];
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "Usage: node scripts/build-docs-site.mjs [--out-dir PATH] [--origin URL]",
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown docs build option: ${arg}`);
    }
  }
  return { outDir, origin };
}

if (
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const options = parseCliArgs(process.argv.slice(2));
  const summary = await buildDocsSite(options);
  console.log(
    `Built Solid Native docs site (${String(summary.pageCount)} pages) for ${summary.origin} -> ${summary.outDir}`,
  );
}
