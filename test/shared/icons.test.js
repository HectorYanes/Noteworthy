const assert = require("node:assert/strict");
const test = require("node:test");

const icons = require("../../src/shared/icons");

const REQUIRED = [
  "gear",
  "hash",
  "notebook",
  "panelLeft",
  "pin",
  "plus",
  "stack",
  "template",
  "trash",
];

test("ships every icon the navigation depends on", () => {
  for (const name of REQUIRED) {
    assert.ok(icons.ICONS[name], `${name} is defined`);
  }
});

test("every icon draws at least one shape inside the 16 unit grid", () => {
  for (const [name, spec] of Object.entries(icons.ICONS)) {
    const shapes = (spec.paths ?? []).length + (spec.circles ?? []).length;
    assert.ok(shapes > 0, `${name} has at least one shape`);

    for (const d of spec.paths ?? []) {
      assert.match(d, /^M/, `${name} path starts with a move command`);
    }

    for (const circle of spec.circles ?? []) {
      assert.ok(circle.cx >= 0 && circle.cx <= 16, `${name} circle stays in bounds`);
      assert.ok(circle.cy >= 0 && circle.cy <= 16, `${name} circle stays in bounds`);
      assert.ok(circle.r > 0, `${name} circle has a radius`);
    }
  }
});

test("icon names are unique and stable", () => {
  assert.deepEqual(icons.names, [...new Set(icons.names)]);
  assert.deepEqual(icons.names.sort(), Object.keys(icons.ICONS).sort());
});
