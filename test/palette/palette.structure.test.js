const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.join(__dirname, "..", "..");
const html = fs.readFileSync(path.join(ROOT, "src", "app", "renderer.html"), "utf8");
const css = fs.readFileSync(path.join(ROOT, "src", "app", "styles.css"), "utf8");

function tagWithId(id) {
  const match = html.match(new RegExp(`<[a-z]+[^>]*\\bid="${id}"[^>]*>`));
  assert.ok(match, `renderer.html declares #${id}`);
  return match[0];
}

test("the palette surface is a labelled modal dialog", () => {
  const dialog = tagWithId("palette-dialog");
  assert.match(dialog, /^<dialog\b/);
  assert.match(dialog, /aria-labelledby="palette-title"/);
  assert.match(tagWithId("palette-title"), /<span\b/);
});

test("the palette input is a combobox wired to the listbox and status region", () => {
  const input = tagWithId("palette-input");
  assert.match(input, /role="combobox"/);
  assert.match(input, /aria-expanded="true"/);
  assert.match(input, /aria-controls="palette-results"/);
  assert.match(input, /aria-autocomplete="list"/);
  assert.match(input, /aria-labelledby="palette-title"/);

  const list = tagWithId("palette-results");
  assert.match(list, /role="listbox"/);
  assert.match(list, /aria-labelledby="palette-title"/);

  assert.match(tagWithId("palette-status"), /role="status"/);
});

test("the palette scripts load before the renderer entry point", () => {
  const sources = Array.from(html.matchAll(/<script\s+src="([^"]+)"/g), (match) => match[1]);
  const model = sources.indexOf("../palette/palette.model.js");
  const view = sources.indexOf("../palette/palette.view.js");
  assert.ok(model >= 0, "palette.model.js is loaded");
  assert.ok(view >= 0, "palette.view.js is loaded");
  assert.ok(model < view, "the model loads before the view");
  assert.ok(view < sources.indexOf("./renderer.js"), "views load before renderer.js");
});

test("the status region is hidden visually but exposed to assistive tech", () => {
  assert.match(css, /\.sr-only\s*\{/);
  assert.match(css, /\.palette\s*\{/);
  assert.match(css, /\.palette-results\s*\{/);
});
