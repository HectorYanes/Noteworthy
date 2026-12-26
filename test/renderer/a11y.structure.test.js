const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { readStyles } = require("../support/css");

const ROOT = path.join(__dirname, "..", "..");
const html = fs.readFileSync(path.join(ROOT, "src", "app", "renderer.html"), "utf8");
const css = readStyles();

test("the editor exposes an accessible name beyond its placeholder", () => {
  const textarea = html.match(/<textarea[^>]*\bid="note-body"[^>]*>/);
  assert.ok(textarea, "renderer.html declares #note-body");
  assert.match(textarea[0], /aria-label="[^"]+"/);
});

test("the note list announces changes through a polite live region", () => {
  const region = html.match(/<p[^>]*\bid="list-status"[^>]*>/);
  assert.ok(region, "renderer.html declares #list-status");
  assert.match(region[0], /role="status"/);
  assert.match(region[0], /class="sr-only"/);
});

test("the live region is reachable from the renderer element map", () => {
  const renderer = fs.readFileSync(path.join(ROOT, "src", "app", "renderer.js"), "utf8");
  assert.match(renderer, /listStatus:\s*document\.getElementById\("list-status"\)/);
});

test("the visually hidden utility exists, so the live region is not visible", () => {
  assert.match(css, /\.sr-only\s*\{/);
  assert.match(css, /\.sr-only\s*\{[^}]*\bclip:\s*rect/);
});

test("workspace container and detail affordance are present in the sidebar markup", () => {
  assert.match(html, /id="workspace-view"/);
  assert.match(html, /id="library-view"/);
});

test("library view gives the detail pill an accessible name and keyboard exit path", () => {
  const library = fs.readFileSync(path.join(ROOT, "src", "library", "library.view.js"), "utf8");

  assert.match(library, /className: "notebook-detail"/);
  assert.match(library, /type: "button"/);
  assert.match(library, /Open notebook details: \$\{book\.name\}/);
  assert.match(library, /Back to library/);
});
