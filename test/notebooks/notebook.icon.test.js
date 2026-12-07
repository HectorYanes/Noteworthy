const assert = require("node:assert/strict");
const test = require("node:test");

const icons = require("../../src/notebooks/notebook.icon");

test("recognises only allow-listed inline icons", () => {
  assert.equal(icons.isNotebookIcon(icons.iconDocument("star")), true);
  assert.equal(icons.isNotebookIcon({ type: "inline", svg: "<svg onload=\"x()\"></svg>" }), false);
  assert.equal(icons.isNotebookIcon({ type: "emoji", svg: icons.NOTEBOOK_ICONS.star }), false);
  assert.equal(icons.isNotebookIcon(null), false);
  assert.equal(icons.isNotebookIcon(undefined), false);
});

test("falls back to the default glyph for unknown or missing icons", () => {
  assert.equal(icons.iconFor(undefined), icons.NOTEBOOK_ICONS.notebook);
  assert.equal(
    icons.iconFor({ type: "inline", svg: "<script>alert(1)</script>" }),
    icons.NOTEBOOK_ICONS.notebook,
  );
  assert.equal(icons.iconFor(icons.iconDocument("leaf")), icons.NOTEBOOK_ICONS.leaf);
});

test("maps a stored icon back to its picker name", () => {
  for (const name of icons.NOTEBOOK_ICON_NAMES) {
    assert.equal(icons.iconNameFor(icons.iconDocument(name)), name);
  }
  assert.equal(icons.iconNameFor(undefined), "notebook");
  assert.equal(icons.iconNameFor({ type: "inline", svg: "not-a-real-icon" }), "notebook");
});
