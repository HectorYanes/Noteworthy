const assert = require("node:assert/strict");
const test = require("node:test");

const { createWiredService } = require("../support/service");

function createService() {
  let clock = 1_000;
  const { store, service, notebooksService } = createWiredService({ now: () => clock });
  return {
    store,
    service,
    notebooksService,
    tick(value) {
      clock = value;
    },
  };
}

test("seeds a default Inbox notebook once", () => {
  const { notebooksService } = createService();
  const first = notebooksService.ensureDefaultNotebook();
  const second = notebooksService.ensureDefaultNotebook();

  assert.equal(first._id, "book:inbox");
  assert.equal(first.name, "Inbox");
  assert.equal(second._rev, first._rev);
});

test("sorts notebooks by order and then by name", () => {
  const { store, notebooksService } = createService();
  const now = 1_000;
  store.put({ _id: "book:zeta", name: "Zeta", updatedAt: now, createdAt: now });
  store.put({ _id: "book:alpha", name: "Alpha", updatedAt: now, createdAt: now });
  store.put({ _id: "book:first", name: "First", order: -1, updatedAt: now, createdAt: now });

  assert.deepEqual(
    notebooksService.listNotebooks().map((book) => book.name),
    ["First", "Alpha", "Zeta"],
  );
});

test("creates a notebook with a trimmed name and the next sibling order", () => {
  const { notebooksService } = createService();
  notebooksService.ensureDefaultNotebook();

  const work = notebooksService.createNotebook({ name: "  Work  " });
  assert.equal(work.name, "Work");
  assert.equal(work.parentBookId, null);
  assert.equal(work.order, 1);

  const deep = notebooksService.createNotebook({
    name: "Deep",
    parentBookId: work._id,
  });
  assert.equal(deep.parentBookId, work._id);
  assert.equal(deep.order, 1);

  const side = notebooksService.createNotebook({ name: "Personal" });
  assert.equal(side.order, 2);
});

test("rejects empty, long, and duplicate notebook names", () => {
  const { notebooksService } = createService();
  notebooksService.ensureDefaultNotebook();

  assert.throws(
    () => notebooksService.createNotebook({ name: "   " }),
    /notebook name is required/,
  );
  assert.throws(
    () => notebooksService.createNotebook({ name: "x".repeat(65) }),
    /notebook name is too long/,
  );

  notebooksService.createNotebook({ name: "Work" });
  assert.throws(
    () => notebooksService.createNotebook({ name: "work" }),
    /Notebook name already exists: work/,
  );
});

test("renames a notebook and frees the old name", () => {
  const { notebooksService } = createService();
  notebooksService.ensureDefaultNotebook();
  const work = notebooksService.createNotebook({ name: "Work" });

  const renamed = notebooksService.updateNotebook(work._id, { name: "Office" });
  assert.equal(renamed.name, "Office");
  assert.match(renamed._rev, /^2-/);
  assert.notEqual(renamed._rev, work._rev);

  const reuse = notebooksService.createNotebook({ name: "Work" });
  assert.equal(reuse.name, "Work");
});

test("re-parents a notebook and rejects cycles", () => {
  const { notebooksService } = createService();
  notebooksService.ensureDefaultNotebook();
  const work = notebooksService.createNotebook({ name: "Work" });
  const deep = notebooksService.createNotebook({ name: "Deep", parentBookId: work._id });

  assert.throws(
    () => notebooksService.updateNotebook(work._id, { parentBookId: work._id }),
    /A notebook cannot be its own parent/,
  );
  assert.throws(
    () => notebooksService.updateNotebook(work._id, { parentBookId: deep._id }),
    /A notebook cannot be moved inside itself/,
  );
  assert.throws(
    () => notebooksService.createNotebook({ name: "Loose", parentBookId: "book:missing" }),
    /Notebook not found: book:missing/,
  );

  const moved = notebooksService.updateNotebook(deep._id, { parentBookId: null });
  assert.equal(moved.parentBookId, null);
});

test("deletes a notebook, moving notes to Inbox and re-parenting children", () => {
  const { service, notebooksService } = createService();
  notebooksService.ensureDefaultNotebook();
  const work = notebooksService.createNotebook({ name: "Work" });
  const deep = notebooksService.createNotebook({ name: "Deep", parentBookId: work._id });
  service.createNote({ bookId: work._id, title: "One" });
  service.createNote({ bookId: work._id, title: "Two" });

  const result = notebooksService.deleteNotebook(work._id);

  assert.deepEqual(result, { movedNotes: 2, movedNotebooks: 1 });
  assert.equal(notebooksService.listNotebooks().some((book) => book._id === work._id), false);
  assert.equal(notebooksService.listNotebooks().find((book) => book._id === deep._id).parentBookId, null);
  assert.deepEqual(
    service.listNotes({ bookId: "book:inbox" }).map((note) => note.title).sort(),
    ["One", "Two"],
  );
});

test("re-parents children to the deleted notebook's parent", () => {
  const { notebooksService } = createService();
  notebooksService.ensureDefaultNotebook();
  const root = notebooksService.createNotebook({ name: "Root" });
  const middle = notebooksService.createNotebook({ name: "Middle", parentBookId: root._id });
  const leaf = notebooksService.createNotebook({ name: "Leaf", parentBookId: middle._id });

  notebooksService.deleteNotebook(middle._id);

  assert.equal(notebooksService.listNotebooks().find((book) => book._id === leaf._id).parentBookId, root._id);
});

test("refuses to delete the Inbox notebook", () => {
  const { notebooksService } = createService();
  notebooksService.ensureDefaultNotebook();

  assert.throws(
    () => notebooksService.deleteNotebook("book:inbox"),
    /Cannot delete the Inbox notebook/,
  );
});

test("accepts only allow-listed notebook icons", () => {
  const { notebooksService } = createService();
  notebooksService.ensureDefaultNotebook();
  const work = notebooksService.createNotebook({ name: "Work" });
  const icons = require("../../src/notebooks/notebook.icon");

  const starred = notebooksService.updateNotebook(work._id, {
    icon: { type: "inline", svg: icons.NOTEBOOK_ICONS.star },
  });
  assert.equal(icons.isNotebookIcon(starred.icon), true);

  assert.throws(
    () =>
      notebooksService.updateNotebook(work._id, {
        icon: { type: "inline", svg: "<svg>evil</svg>" },
      }),
    /invalid notebook icon/,
  );

  const cleared = notebooksService.updateNotebook(work._id, { icon: null });
  assert.equal(cleared.icon, undefined);
});
