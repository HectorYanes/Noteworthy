const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.join(__dirname, "..", "..");
const html = fs.readFileSync(path.join(ROOT, "src", "app", "renderer.html"), "utf8");
const css = fs.readFileSync(path.join(ROOT, "src", "app", "styles.css"), "utf8");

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
