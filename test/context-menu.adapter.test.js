const assert = require("node:assert/strict");
const test = require("node:test");

const {
  MAX_ITEMS,
  buildTemplate,
  createContextMenuAdapter,
  sanitizeItems,
} = require("../src/app/context-menu.adapter");

function fakeMenu(capture) {
  return {
    buildFromTemplate(template) {
      capture.template = template;
      return {
        popup(options) {
          capture.popup = options;
        },
      };
    },
  };
}

test("keeps separators, known roles, and labelled actions", () => {
  const clean = sanitizeItems([
    { role: "copy" },
    { type: "separator" },
    { id: "duplicate-note", label: "Duplicate Note" },
  ]);

  assert.deepEqual(clean, [
    { role: "copy" },
    { type: "separator" },
    { id: "duplicate-note", label: "Duplicate Note" },
  ]);
});

test("drops unknown roles, empty labels, and junk entries", () => {
  const clean = sanitizeItems([
    { role: "launch-missiles" },
    { id: "x" },
    { id: "", label: "No id" },
    { label: "No id" },
    null,
    "nope",
  ]);

  assert.deepEqual(clean, []);
  assert.deepEqual(sanitizeItems(undefined), []);
  assert.deepEqual(sanitizeItems({ items: [] }), []);
});

test("truncates oversized menus and labels", () => {
  const many = Array.from({ length: MAX_ITEMS + 10 }, (_, index) => ({
    id: `item-${index}`,
    label: `Item ${index}`,
  }));
  assert.equal(sanitizeItems(many).length, MAX_ITEMS);

  const long = sanitizeItems([{ id: "id", label: "x".repeat(200) }]);
  assert.equal(long[0].label.length, 80);
});

test("sanitises nested submenus and disables empty ones", () => {
  const clean = sanitizeItems([
    {
      id: "move-note",
      label: "Move to Notebook",
      submenu: [{ id: "move-note:book:learn", label: "Learn" }],
    },
    { id: "dead-submenu", label: "Dead", submenu: [{ role: "nope" }] },
  ]);

  assert.deepEqual(clean[0].submenu, [{ id: "move-note:book:learn", label: "Learn" }]);
  assert.equal(clean[1].enabled, false);
  assert.equal(clean[1].submenu, undefined);
});

test("keeps an explicit disabled action disabled", () => {
  const clean = sanitizeItems([{ id: "delete-notebook", label: "Delete", enabled: false }]);
  assert.equal(clean[0].enabled, false);
});

test("builds an Electron template that reports the chosen id", () => {
  const chosen = [];
  const template = buildTemplate(
    [
      { role: "copy" },
      { type: "separator" },
      {
        id: "move-note",
        label: "Move to Notebook",
        submenu: [{ id: "move-note:book:learn", label: "Learn" }],
      },
    ],
    (id) => chosen.push(id),
  );

  assert.deepEqual(template[0], { role: "copy" });
  assert.deepEqual(template[1], { type: "separator" });
  assert.equal(template[2].label, "Move to Notebook");
  assert.equal(template[2].enabled, true);
  assert.equal(template[2].submenu[0].label, "Learn");

  template[2].submenu[0].click();
  assert.deepEqual(chosen, ["move-note:book:learn"]);
});

test("resolves the chosen action once the menu closes", async () => {
  const capture = {};
  const adapter = createContextMenuAdapter({ Menu: fakeMenu(capture) });
  const window = { id: 1 };

  const pending = adapter.show({
    window,
    items: [
      { id: "duplicate-note", label: "Duplicate Note" },
      { id: "trash-note", label: "Move to Trash" },
    ],
  });

  assert.equal(capture.popup.window, window);
  capture.template[1].click();
  capture.popup.callback();

  assert.equal(await pending, "trash-note");
});

test("dismissing the menu resolves null", async () => {
  const capture = {};
  const adapter = createContextMenuAdapter({ Menu: fakeMenu(capture) });

  const pending = adapter.show({ window: {}, items: [{ id: "pin-note", label: "Pin Note" }] });
  capture.popup.callback();

  assert.equal(await pending, null);
});

test("refuses to pop without a window, items, or a menu implementation", async () => {
  const capture = {};
  const adapter = createContextMenuAdapter({ Menu: fakeMenu(capture) });

  assert.equal(await adapter.show({ items: [{ id: "a", label: "A" }] }), null);
  assert.equal(await adapter.show({ window: {} }), null);
  assert.equal(await adapter.show({ window: {}, items: [{ role: "bogus" }] }), null);
  assert.equal(capture.template, undefined);

  const bare = createContextMenuAdapter({});
  assert.equal(await bare.show({ window: {}, items: [{ id: "a", label: "A" }] }), null);
});
