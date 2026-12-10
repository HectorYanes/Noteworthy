const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const SOURCE = fs.readFileSync(
  path.join(__dirname, "..", "..", "src", "notes", "revisions.view.js"),
  "utf8",
);

function rowFrom(tag, options = {}) {
  const node = {
    tag,
    className: options.className,
    textContent: options.text,
    dataset: { ...(options.dataset ?? {}) },
    children: [],
    append(...kids) {
      this.children.push(...kids);
    },
    addEventListener(type, handler) {
      this.listeners = { ...(this.listeners ?? {}), [type]: handler };
    },
  };
  return node;
}

function setup({ revisions = [] } = {}) {
  const handlers = {};
  const elements = {
    revisionsDialog: {
      open: false,
      showModal() {
        this.open = true;
      },
      close() {
        this.open = false;
      },
    },
    revisionsTitle: { textContent: "" },
    revisionsList: {
      children: [],
      replaceChildren(...rows) {
        this.children = rows;
      },
    },
    revisionsMeta: { textContent: "" },
    revisionsPreview: { textContent: "" },
    revisionsRestore: {
      disabled: true,
      addEventListener(_type, handler) {
        handlers.restore = handler;
      },
    },
    revisionsClose: {
      addEventListener(_type, handler) {
        handlers.close = handler;
      },
    },
  };

  const calls = { listed: [], fetched: [], restored: [] };
  const window = {
    noteworthyDom: { element: rowFrom },
  };
  const context = vm.createContext({ window });
  vm.runInContext(SOURCE, context);

  const view = window.noteworthyRevisionsView.mount({
    elements,
    api: {
      listRevisions(noteId) {
        calls.listed.push(noteId);
        return Promise.resolve(revisions);
      },
      getRevision(id) {
        calls.fetched.push(id);
        const found = revisions.find((revision) => revision.id === id);
        return Promise.resolve({ ...found, body: `body of ${id}` });
      },
    },
    actions: {
      restoreRevision(id) {
        calls.restored.push(id);
        return Promise.resolve({ _id: "note:1" });
      },
    },
    reportError(error) {
      throw error;
    },
  });

  return { calls, elements, handlers, view };
}

const NOTE = { _id: "note:1", title: "Plan" };
const HISTORY = [
  { id: "revision:2", createdAt: 2_000, title: "Plan", excerpt: "newer" },
  { id: "revision:1", createdAt: 1_000, title: "Plan", excerpt: "older" },
];

test("opens the dialog on the newest snapshot and lists them newest first", async () => {
  const { calls, elements, handlers, view } = setup({ revisions: HISTORY });

  const opened = await view.open(NOTE);

  assert.equal(opened, true);
  assert.equal(elements.revisionsDialog.open, true);
  assert.match(elements.revisionsTitle.textContent, /Plan/);
  assert.equal(elements.revisionsList.children.length, 2);
  assert.deepEqual(calls.listed, ["note:1"]);
  assert.deepEqual(calls.fetched, ["revision:2"]);
  assert.equal(elements.revisionsMeta.textContent.startsWith("Plan"), true);
  assert.equal(elements.revisionsPreview.textContent, "body of revision:2");
  assert.equal(elements.revisionsRestore.disabled, false);
  assert.equal(typeof handlers.restore, "function");
});

test("a note without history opens nothing", async () => {
  const { elements, view } = setup({ revisions: [] });

  const opened = await view.open(NOTE);

  assert.equal(opened, false);
  assert.equal(elements.revisionsDialog.open, false);
  assert.equal(elements.revisionsRestore.disabled, true);
});

test("picking a row previews that snapshot", async () => {
  const { calls, elements, view } = setup({ revisions: HISTORY });
  await view.open(NOTE);

  await view.show("revision:1");

  assert.deepEqual(calls.fetched, ["revision:2", "revision:1"]);
  assert.equal(elements.revisionsPreview.textContent, "body of revision:1");
  assert.equal(elements.revisionsList.children[0].dataset.selected, "false");
  assert.equal(elements.revisionsList.children[1].dataset.selected, "true");
});

test("Restore asks for the selected snapshot and closes the dialog", async () => {
  const { calls, elements, handlers, view } = setup({ revisions: HISTORY });
  await view.open(NOTE);

  await handlers.restore();

  assert.deepEqual(calls.restored, ["revision:2"]);
  assert.equal(elements.revisionsDialog.open, false);
});
