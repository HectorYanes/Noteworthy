const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const model = require("../../src/context-menu/context-menu.model");

const SOURCE = fs.readFileSync(
  path.join(__dirname, "..", "..", "src", "context-menu", "context-menu.view.js"),
  "utf8",
);

function fakeNode({ matches = [], parentElement = null, dataset = {} } = {}) {
  return {
    dataset,
    parentElement,
    matches(selector) {
      return matches.includes(selector);
    },
  };
}

function createScope() {
  const listeners = new Map();
  const window = {
    document: {
      addEventListener(type, handler) {
        listeners.set(type, handler);
      },
    },
    noteworthyContextMenu: model,
  };
  const context = vm.createContext({ window, document: window.document });
  vm.runInContext(SOURCE, context);
  return { listeners, view: window.noteworthyContextMenuView };
}

function setup({ state = {}, chosen = null, revisions = [] } = {}) {
  const scope = createScope();
  const calls = { show: [], run: [], revisions: [] };
  const errors = [];

  const view = scope.view.mount({
    store: { get: () => state },
    api: {
      listRevisions(noteId) {
        calls.revisions.push(noteId);
        return Promise.resolve(revisions);
      },
      showContextMenu(payload) {
        calls.show.push(payload);
        return Promise.resolve(chosen);
      },
    },
    actions: {
      runContextMenuAction(id, data) {
        calls.run.push({ id, data });
        return Promise.resolve();
      },
    },
    reportError(error) {
      errors.push(error);
    },
  });

  return { ...scope, calls, errors, view };
}

function eventFor(target) {
  let prevented = false;
  return {
    target,
    get prevented() {
      return prevented;
    },
    preventDefault() {
      prevented = true;
    },
  };
}

const NOTE = { _id: "note:1", bookId: "book:inbox", pinned: false, tags: ["tag:1"] };
const STATE = {
  allNotes: [NOTE],
  notebooks: [
    { _id: "book:inbox", name: "Inbox" },
    { _id: "book:learn", name: "Learn" },
  ],
  tags: [{ _id: "tag:1", name: "work" }],
  selectedNote: NOTE,
};

test("opens the note menu for a right-clicked note and runs the chosen action", async () => {
  const { calls, view } = setup({ state: STATE, chosen: "pin-note" });
  const button = fakeNode({ matches: ["#notes .note"], dataset: { noteId: "note:1" } });
  const event = eventFor(fakeNode({ parentElement: button }));

  await view.open(event);

  assert.equal(event.prevented, true);
  assert.equal(calls.show.length, 1);
  const labels = calls.show[0].items.filter((item) => item.id).map((item) => item.id);
  assert.deepEqual(labels, ["move-note", "duplicate-note", "pin-note", "copy-note-link", "trash-note"]);

  assert.equal(calls.run.length, 1);
  assert.equal(calls.run[0].id, "pin-note");
  assert.equal(calls.run[0].data.note, NOTE);
});

test("asks the bridge for the note history and offers Revisions when it exists", async () => {
  const { calls, view } = setup({
    state: STATE,
    chosen: "show-revisions",
    revisions: [{ id: "revision:1", createdAt: 1_000 }],
  });
  const button = fakeNode({ matches: ["#notes .note"], dataset: { noteId: "note:1" } });

  await view.open(eventFor(fakeNode({ parentElement: button })));

  assert.deepEqual(calls.revisions, ["note:1"]);
  const shown = calls.show[0].items.filter((item) => item.id).map((item) => item.id);
  assert.ok(shown.includes("show-revisions"));
  assert.equal(calls.run[0].id, "show-revisions");
  assert.equal(calls.run[0].data.note, NOTE);
});

test("leaves Revisions out when the note has no history", async () => {
  const { calls, view } = setup({ state: STATE, chosen: null, revisions: [] });
  const button = fakeNode({ matches: ["#notes .note"], dataset: { noteId: "note:1" } });

  await view.open(eventFor(fakeNode({ parentElement: button })));

  const shown = calls.show[0].items.filter((item) => item.id).map((item) => item.id);
  assert.equal(shown.includes("show-revisions"), false);
});

test("passes the tag and whether the open note carries it", async () => {
  const { calls, view } = setup({ state: STATE, chosen: "remove-tag:tag:1" });
  const tagItem = fakeNode({ matches: ["#tag-list .sidebar-item"], dataset: { tagId: "tag:1" } });

  await view.open(eventFor(tagItem));

  assert.equal(calls.run[0].id, "remove-tag:tag:1");
  assert.equal(calls.run[0].data.tag.name, "work");
  assert.equal(calls.run[0].data.noteHasTag, true);
});

test("marks the inbox as the default notebook so delete stays disabled", async () => {
  const { calls, view } = setup({ state: STATE, chosen: null });
  const row = fakeNode({ matches: [".notebook-row"], dataset: { bookId: "book:inbox" } });

  await view.open(eventFor(row));

  const deleteItem = calls.show[0].items.find((item) => item.id === "delete-notebook");
  assert.equal(deleteItem.enabled, false);
  assert.equal(calls.run.length, 0);
});

test("leaves unrelated right-clicks alone", async () => {
  const { calls, view } = setup({ state: STATE });
  const event = eventFor(fakeNode({ matches: [".sidebar-header"] }));

  await view.open(event);

  assert.equal(event.prevented, false);
  assert.equal(calls.show.length, 0);
  assert.equal(calls.run.length, 0);
});

test("a dismissed menu runs nothing", async () => {
  const { calls, view } = setup({ state: STATE, chosen: null });
  const body = fakeNode({ matches: ["#note-body"] });

  await view.open(eventFor(body));

  assert.equal(calls.show.length, 1);
  assert.equal(calls.run.length, 0);
});

test("mounts a document-level contextmenu listener", () => {
  const { listeners } = setup({ state: STATE });
  assert.equal(typeof listeners.get("contextmenu"), "function");
});
