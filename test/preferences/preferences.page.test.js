const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const PAGE = fs.readFileSync(
  path.join(__dirname, "..", "..", "src", "preferences", "preferences.html"),
  "utf8",
);

test("the preferences page is a document with its own title and shell", () => {
  assert.match(PAGE, /<title>Preferences<\/title>/);
  assert.match(PAGE, /<main class="preferences" aria-labelledby="settings-title">/);
  assert.match(PAGE, /<h1 id="settings-title" class="preferences-title">Preferences<\/h1>/);
});

test("the page loads the shared model, boots, view, and its entry script", () => {
  const order = [
    "../shared/preferences.js",
    "../theme/theme.js",
    "../settings/settings.model.js",
    "../theme/theme.boot.js",
    "../settings/settings.boot.js",
    "../settings/settings.view.js",
    "./preferences.view.js",
  ].map((source) => PAGE.indexOf(source));

  for (const [index, position] of order.entries()) {
    assert.ok(position > 0, `${order.length} scripts, missing index ${index}`);
  }
  assert.deepEqual([...order].sort((a, b) => a - b), order, "scripts load in dependency order");
  assert.match(PAGE, /<link rel="stylesheet" href="..\/app\/styles\/tokens.css" \/>/);
});

test("the two-pane layout pairs every section with a pane", () => {
  const sections = [...PAGE.matchAll(/class="preferences-section" data-section="([a-z]+)"/g)].map(
    (match) => match[1],
  );
  const panes = [...PAGE.matchAll(/class="preferences-pane" data-section="([a-z]+)"/g)].map(
    (match) => match[1],
  );

  assert.deepEqual(sections, ["general", "themes", "editing", "preview"]);
  assert.deepEqual(panes, sections);
  assert.match(PAGE, /<nav class="preferences-sidebar" aria-label="Preferences sections">/);
});

test("every control sits inside a label", () => {
  const labels = PAGE.match(/<label[\s\S]*?<\/label>/g) ?? [];
  for (const id of [
    "settings-editor-font-size",
    "settings-preview-font-size",
    "settings-line-wrapping",
    "settings-limit-width",
    "settings-reduce-motion",
  ]) {
    assert.ok(labels.some((block) => block.includes(`id="${id}"`)), `${id} sits inside a label`);
  }

  const values = [...PAGE.matchAll(/<input type="radio" name="settings-theme" value="([a-z]+)"/g)].map(
    (match) => match[1],
  );
  assert.deepEqual(values, ["system", "light", "dark"]);
  for (const value of values) {
    assert.ok(
      labels.some(
        (block) => block.includes('name="settings-theme"') && block.includes(`value="${value}"`),
      ),
      `theme radio ${value} sits inside a label`,
    );
  }
});

test("the footer keeps the defaults and close actions", () => {
  assert.match(
    PAGE,
    /<footer class="preferences-footer">[\s\S]*id="settings-reset"[\s\S]*id="settings-close"/,
  );
});

test("the page is a document, not a dialog", () => {
  assert.equal(PAGE.includes("<dialog"), false);
});
