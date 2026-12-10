const assert = require("node:assert/strict");
const test = require("node:test");

const {
  CONTEXTS,
  buildMenu,
  notebookItems,
  noteItems,
  previewItems,
  resolveContext,
  tagItems,
  textItems,
} = require("../../src/context-menu/context-menu.model");

function fakeNode({ matches = [], parentElement = null } = {}) {
  return {
    matches(selector) {
      return matches.includes(selector);
    },
    parentElement,
  };
}

function ids(items) {
  return items.filter((item) => item.id).map((item) => item.id);
}

test("resolves the closest registered context from a nested node", () => {
  const noteButton = fakeNode({ matches: ["#notes .note"] });
  const label = fakeNode({ parentElement: noteButton });

  const resolved = resolveContext(label);
  assert.equal(resolved.id, "note");
  assert.equal(resolved.element, noteButton);

  assert.equal(resolveContext(fakeNode({ matches: [".notebook-row"] })).id, "notebook");
  assert.equal(resolveContext(fakeNode({ matches: ["#note-body"] })).id, "editor");
  assert.equal(resolveContext(fakeNode({ matches: ["#preview"] })).id, "preview");
  assert.equal(resolveContext(fakeNode()), null);
});

test("returns null outside every registered context", () => {
  assert.equal(resolveContext(fakeNode()), null);
  assert.equal(resolveContext(undefined), null);
  assert.equal(
    resolveContext(fakeNode({ matches: [".sidebar-header"], parentElement: fakeNode() })),
    null,
  );
});

test("every registered context declares a selector", () => {
  assert.ok(CONTEXTS.length > 0);
  for (const context of CONTEXTS) {
    assert.equal(typeof context.id, "string");
    assert.match(context.selector, /\S/);
  }
});

test("builds notebook actions and disables delete on the inbox", () => {
  const book = { _id: "book:learn", name: "Learn" };
  const items = notebookItems({ book });

  assert.deepEqual(ids(items), ["new-sub-notebook", "notebook-settings", "delete-notebook"]);
  assert.equal(items.find((item) => item.id === "delete-notebook").enabled, true);
  assert.equal(items.some((item) => item.type === "separator"), true);

  const inbox = notebookItems({ book: { _id: "book:inbox", name: "Inbox" }, isDefault: true });
  assert.equal(inbox.find((item) => item.id === "delete-notebook").enabled, false);

  assert.deepEqual(notebookItems(), []);
});

test("builds note actions with a move submenu that skips the current notebook", () => {
  const note = { _id: "note:1", bookId: "book:inbox", pinned: false };
  const items = noteItems({
    note,
    notebooks: [
      { _id: "book:inbox", name: "Inbox" },
      { _id: "book:learn", name: "Learn" },
      { _id: "trash", name: "Trash" },
    ],
  });

  assert.deepEqual(ids(items), ["move-note", "duplicate-note", "pin-note", "copy-note-link", "trash-note"]);
  const move = items.find((item) => item.id === "move-note");
  assert.equal(move.enabled, true);
  assert.deepEqual(move.submenu, [{ id: "move-note:book:learn", label: "Learn" }]);
  assert.equal(items.find((item) => item.id === "pin-note").label, "Pin Note");
});

test("labels the pin action from the current state", () => {
  const items = noteItems({ note: { _id: "note:1", bookId: "book:inbox", pinned: true } });
  assert.equal(items.find((item) => item.id === "pin-note").label, "Unpin Note");
});

test("offers Revisions only for a note that has history", () => {
  const note = { _id: "note:1", bookId: "book:inbox", pinned: false };

  const without = noteItems({ note });
  assert.equal(without.some((item) => item.id === "show-revisions"), false);

  const withHistory = noteItems({ note, hasRevisions: true });
  assert.deepEqual(ids(withHistory), [
    "move-note",
    "duplicate-note",
    "pin-note",
    "show-revisions",
    "copy-note-link",
    "trash-note",
  ]);
  assert.equal(
    withHistory.find((item) => item.id === "show-revisions").label,
    "Revisions\u2026",
  );
});

test("disables note actions that need a live note", () => {
  const items = noteItems({
    note: { _id: "note:1", bookId: "trash", pinned: false },
    notebooks: [{ _id: "book:inbox", name: "Inbox" }],
  });

  for (const id of ["move-note", "duplicate-note", "pin-note", "trash-note"]) {
    assert.equal(items.find((item) => item.id === id).enabled, false, `${id} is disabled`);
  }

  assert.notEqual(
    items.find((item) => item.id === "copy-note-link").enabled,
    false,
    "a trashed note can still be linked",
  );

  const orphan = noteItems({
    note: { _id: "note:2", bookId: "book:inbox" },
    notebooks: [],
  });
  assert.equal(orphan.find((item) => item.id === "move-note").enabled, false);
  assert.deepEqual(orphan.find((item) => item.id === "move-note").submenu, []);
});

test("builds tag actions and gates removal on the open note", () => {
  const tag = { _id: "tag:1", name: "work" };
  const items = tagItems({ tag, noteHasTag: false });

  assert.deepEqual(ids(items), [
    "filter-tag:tag:1",
    "tag-settings:tag:1",
    "remove-tag:tag:1",
  ]);
  assert.equal(items.find((item) => item.id === "filter-tag:tag:1").enabled, undefined);
  assert.equal(items.find((item) => item.id === "tag-settings:tag:1").label, "Tag Settings\u2026");
  assert.equal(items.find((item) => item.id === "tag-settings:tag:1").enabled, undefined);
  assert.equal(items.find((item) => item.id === "remove-tag:tag:1").enabled, false);

  const removable = tagItems({ tag, noteHasTag: true });
  assert.equal(removable.find((item) => item.id === "remove-tag:tag:1").enabled, true);
  assert.deepEqual(tagItems(), []);
});

test("text and preview menus use Electron roles", () => {
  assert.deepEqual(
    textItems().filter((item) => item.role).map((item) => item.role),
    ["undo", "redo", "cut", "copy", "paste", "selectAll"],
  );
  assert.deepEqual(
    previewItems().filter((item) => item.role).map((item) => item.role),
    ["copy", "selectAll"],
  );
  assert.equal(textItems().some((item) => item.id), false);
});

test("builds the menu for each context and nothing for unknown targets", () => {
  const note = { _id: "note:1", bookId: "book:inbox" };

  assert.equal(buildMenu({ context: "note", data: { note } }).items.length, 6);
  assert.equal(buildMenu({ context: "editor" }).items.length, 8);
  assert.equal(buildMenu({ context: "preview" }).items.length, 3);
  assert.deepEqual(buildMenu({ context: "nowhere" }), { items: [] });
  assert.deepEqual(buildMenu(), { items: [] });
});
