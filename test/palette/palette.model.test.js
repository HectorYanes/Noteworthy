const assert = require("node:assert/strict");
const test = require("node:test");

const {
  SOURCES,
  SOURCE_META,
  NO_RESULTS,
  buildCommandItems,
  buildNoteItems,
  buildNotebookItems,
  buildTagItems,
  filterByLabel,
  moveIndex,
  resolvePaletteKey,
} = require("../../src/palette/palette.model");

function note(overrides = {}) {
  return {
    _id: "note:1",
    bookId: "book:inbox",
    title: "Untitled",
    body: "",
    tags: [],
    status: "none",
    pinned: false,
    updatedAt: 1,
    ...overrides,
  };
}

test("declares the four reference sources and their placeholders", () => {
  assert.deepEqual(Object.values(SOURCES), ["notes", "commands", "notebooks", "tags"]);
  assert.equal(SOURCE_META[SOURCES.notes].placeholder, "Search notes");
  assert.equal(SOURCE_META[SOURCES.commands].placeholder, "Run command");
  assert.equal(SOURCE_META[SOURCES.notebooks].placeholder, "Go to notebook");
  assert.equal(SOURCE_META[SOURCES.tags].placeholder, "Search tags");
  assert.equal(NO_RESULTS, "No results found");
});

test("resolves the reference telescope keymap", () => {
  assert.equal(resolvePaletteKey({ key: "Escape" }), "cancel");
  assert.equal(resolvePaletteKey({ key: "ArrowUp" }), "prev");
  assert.equal(resolvePaletteKey({ key: "ArrowDown" }), "next");
  assert.equal(resolvePaletteKey({ key: "Home" }), "first");
  assert.equal(resolvePaletteKey({ key: "End" }), "last");
  assert.equal(resolvePaletteKey({ key: "a" }), undefined);

  // Every modifier combination the reference lists under .telescope-bar input submits.
  for (const modifiers of [
    {},
    { metaKey: true },
    { metaKey: true, shiftKey: true },
    { metaKey: true, altKey: true },
    { ctrlKey: true },
    { ctrlKey: true, shiftKey: true },
    { ctrlKey: true, altKey: true },
    { altKey: true },
    { altKey: true, shiftKey: true },
    { shiftKey: true },
  ]) {
    assert.equal(resolvePaletteKey({ key: "Enter", ...modifiers }), "submit");
  }
});

test("moves the selection inside the bounds of the list", () => {
  assert.equal(moveIndex(0, "next", 3), 1);
  assert.equal(moveIndex(1, "prev", 3), 0);
  assert.equal(moveIndex(0, "prev", 3), 0);
  assert.equal(moveIndex(2, "next", 3), 2);
  assert.equal(moveIndex(2, "first", 3), 0);
  assert.equal(moveIndex(0, "last", 3), 2);
  assert.equal(moveIndex(0, "next", 0), -1);
  assert.equal(moveIndex(-1, "first", 4), 0);
});

test("filters items by label without reordering them", () => {
  const items = [
    { id: "a", label: "Alpha" },
    { id: "b", label: "Beta" },
    { id: "c", label: "Alphabet" },
  ];
  assert.deepEqual(filterByLabel(items, ""), items);
  assert.deepEqual(
    filterByLabel(items, "alpha").map((item) => item.id),
    ["a", "c"],
  );
  assert.deepEqual(filterByLabel(items, "BETA").map((item) => item.id), ["b"]);
  assert.deepEqual(filterByLabel(items, "gamma"), []);
});

test("builds note items with an Untitled fallback", () => {
  const items = buildNoteItems([
    note({ _id: "note:a", title: "Groceries" }),
    note({ _id: "note:b", title: "" }),
  ]);
  assert.deepEqual(items, [
    { id: "note:a", kind: "note", label: "Groceries" },
    { id: "note:b", kind: "note", label: "Untitled" },
  ]);
});

test("flattens the menu model into runnable commands", () => {
  const menu = [
    {
      id: "file",
      label: "File",
      items: [
        { id: "new-note", label: "New Note" },
        { type: "separator" },
        { id: "duplicate-note", label: "Duplicate Note", disabled: true },
      ],
    },
    {
      id: "view",
      label: "View",
      items: [
        { id: "toggle-mode", label: "Toggle Editor/Preview", shortcut: "Ctrl+E" },
        {
          id: "theme",
          label: "Theme",
          submenu: [
            { id: "theme-dark", label: "Dark", checked: true },
            { id: "theme-light", label: "Light" },
          ],
        },
      ],
    },
  ];

  assert.deepEqual(buildCommandItems(menu), [
    { id: "new-note", kind: "command", label: "New Note", detail: "File" },
    {
      id: "toggle-mode",
      kind: "command",
      label: "Toggle Editor/Preview",
      detail: "View",
      shortcut: "Ctrl+E",
    },
    { id: "theme-dark", kind: "command", label: "Dark", detail: "View" },
    { id: "theme-light", kind: "command", label: "Light", detail: "View" },
  ]);
});

test("builds notebook and tag items from stored names", () => {
  assert.deepEqual(buildNotebookItems([{ _id: "book:work", name: "Work" }]), [
    { id: "book:work", kind: "notebook", label: "Work" },
  ]);
  assert.deepEqual(buildTagItems([{ _id: "tag:x", name: "urgent" }]), [
    { id: "tag:x", kind: "tag", label: "urgent" },
  ]);
  assert.deepEqual(buildNotebookItems(undefined), []);
  assert.deepEqual(buildTagItems(undefined), []);
});
