const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { TAG_COLORS } = require("../../src/tags/tag.model");
const { readStyles } = require("../support/css");

const ROOT = path.join(__dirname, "..", "..");
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");
const HTML = read("src", "app", "renderer.html");
const CSS = readStyles();

const PALETTE = TAG_COLORS.filter((color) => color !== "default");

test("every palette colour has a token in both themes", () => {
  for (const color of PALETTE) {
    const hits = CSS.match(new RegExp(`--tag-${color}:`, "g")) ?? [];
    assert.equal(hits.length, 2, `--tag-${color} is defined once per theme`);
  }
});

test("the tag surfaces read the colour from one inherited token", () => {
  for (const color of PALETTE) {
    assert.match(
      CSS,
      new RegExp(`\\[data-tag-color="${color}"\\]\\s*\\{\\s*--tag-color:\\s*var\\(--tag-${color}\\);`),
      `[data-tag-color="${color}"] maps to --tag-${color}`,
    );
  }

  const tagBlock = CSS.match(/\.tag\s*\{([\s\S]*?)\}/);
  assert.ok(tagBlock, "the .tag block exists");
  assert.match(tagBlock[1], /var\(--tag-color, var\(--accent\)\)/);

  const noteTagBlock = CSS.match(/\.note-tag\s*\{([\s\S]*?)\}/);
  assert.ok(noteTagBlock, "the .note-tag block exists");
  assert.match(noteTagBlock[1], /var\(--tag-color, var\(--accent\)\)/);

  assert.match(
    CSS,
    /\.sidebar-item\[data-tag-color\][^{]*\{[^}]*var\(--tag-color\)/,
    "sidebar tags tint their label and icon",
  );
});

test("the tag settings dialog exists with a swatch grid and a close action", () => {
  assert.match(HTML, /id="tag-dialog"/);
  assert.match(HTML, /id="tag-color-grid"/);
  assert.match(HTML, /id="tag-dialog-close"/);
  assert.match(CSS, /\.tag-color-grid\s*\{/);
  assert.match(CSS, /\.tag-swatch\s*\{/);
  assert.match(CSS, /\.tag-swatch\[aria-pressed="true"\]/);
});

test("the view opens tag settings and paints the colour on chips and the sidebar", () => {
  const tagsView = read("src", "tags", "tags.view.js");
  const libraryView = read("src", "library", "library.view.js");
  const renderer = read("src", "app", "renderer.js");

  assert.match(tagsView, /openSettings/);
  assert.match(tagsView, /tagColorDataset/);
  assert.match(libraryView, /tagColorDataset/);
  assert.match(renderer, /tag-settings:/);
});
