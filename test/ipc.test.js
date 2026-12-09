const assert = require("node:assert/strict");
const test = require("node:test");

const { CHANNELS, registerDocumentHandlers } = require("../src/notes/notes.ipc");
const { CHANNELS: TEMPLATE_CHANNELS, registerTemplateHandlers } = require("../src/templates/templates.ipc");
const { createWiredService } = require("./support/service");

function createBridge() {
  const handlers = new Map();
  const ipcMain = {
    handle(channel, handler) {
      handlers.set(channel, handler);
    },
  };
  const { store, service, tagsService, notebooksService, templatesService, revisionsService } =
    createWiredService({ now: () => 1_000 });
  notebooksService.ensureDefaultNotebook();
  registerDocumentHandlers({
    ipcMain,
    service,
    tagsService,
    notebooksService,
    revisionsService,
  });
  registerTemplateHandlers({ ipcMain, templatesService });

  return {
    channels: [...handlers.keys()].sort(),
    invoke(channel, ...args) {
      const handler = handlers.get(channel);
      if (!handler) {
        throw new Error(`No handler registered for ${channel}`);
      }
      return handler({}, ...args);
    },
  };
}

test("registers every document channel", () => {
  const bridge = createBridge();
  assert.deepEqual(bridge.channels, [...CHANNELS, ...TEMPLATE_CHANNELS].sort());
});

test("serves notebooks and notes over the bridge", () => {
  const bridge = createBridge();
  const inbox = bridge.invoke("documents:list-notebooks")[0];
  assert.equal(inbox._id, "book:inbox");

  const note = bridge.invoke("documents:create-note", { bookId: inbox._id, title: "Bridge" });
  assert.equal(bridge.invoke("documents:get-note", note._id).title, "Bridge");
  assert.deepEqual(
    bridge.invoke("documents:list-notes", { bookId: inbox._id }).map((item) => item._id),
    [note._id],
  );
});

test("creates, updates, and deletes notebooks over the bridge", () => {
  const bridge = createBridge();
  const work = bridge.invoke("documents:create-notebook", { name: "Work" });
  assert.equal(work.name, "Work");

  const nested = bridge.invoke("documents:create-notebook", {
    name: "Nested",
    parentBookId: work._id,
  });
  assert.equal(nested.parentBookId, work._id);

  const renamed = bridge.invoke("documents:update-notebook", {
    id: work._id,
    changes: { name: "Office" },
  });
  assert.equal(renamed.name, "Office");

  const note = bridge.invoke("documents:create-note", {
    bookId: nested._id,
    title: "Moved",
  });
  assert.deepEqual(bridge.invoke("documents:delete-notebook", { id: nested._id }), {
    movedNotes: 1,
    movedNotebooks: 0,
  });
  assert.equal(bridge.invoke("documents:get-note", note._id).bookId, "book:inbox");
});

test("duplicates a note over the bridge without touching the original", () => {
  const bridge = createBridge();
  const original = bridge.invoke("documents:create-note", {
    bookId: "book:inbox",
    title: "Original",
  });

  const copy = bridge.invoke("documents:duplicate-note", { id: original._id });

  assert.notEqual(copy._id, original._id);
  assert.equal(copy.title, "Original (copy)");
  assert.equal(copy.bookId, "book:inbox");
  assert.equal(bridge.invoke("documents:get-note", original._id).title, "Original");
});

test("saves edits, pin, and status over the bridge", () => {
  const bridge = createBridge();
  const note = bridge.invoke("documents:create-note", { title: "Task" });

  const saved = bridge.invoke("documents:save-note", { ...note, body: "# Body" });
  assert.equal(saved.body, "# Body");

  assert.equal(bridge.invoke("documents:set-pinned", { id: note._id, pinned: true }).pinned, true);
  assert.equal(
    bridge.invoke("documents:set-status", { id: note._id, status: "completed" }).status,
    "completed",
  );
});

test("lists, reads and restores revisions over the bridge", () => {
  const bridge = createBridge();
  const note = bridge.invoke("documents:create-note", { title: "Versioned", body: "one" });

  bridge.invoke("documents:save-note", { ...note, body: "two" });

  const history = bridge.invoke("documents:list-revisions", note._id);
  assert.equal(history.length, 1);
  assert.equal(history[0].excerpt, "one");
  assert.equal(history[0].createdAt, 1_000);

  const revision = bridge.invoke("documents:get-revision", history[0].id);
  assert.equal(revision.body, "one");
  assert.equal(revision.noteId, note._id);

  const restored = bridge.invoke("documents:restore-revision", history[0].id);
  assert.equal(restored.body, "one");
  assert.equal(bridge.invoke("documents:get-note", note._id).body, "one");
});

test("adds and removes tags over the bridge", () => {
  const bridge = createBridge();
  const note = bridge.invoke("documents:create-note", { title: "Tagged" });

  const tagged = bridge.invoke("documents:add-tag", { noteId: note._id, name: "work" });
  assert.equal(tagged.tags.length, 1);
  assert.equal(bridge.invoke("documents:list-tags")[0].name, "work");

  const untagged = bridge.invoke("documents:remove-tag", {
    noteId: note._id,
    tagId: tagged.tags[0],
  });
  assert.deepEqual(untagged.tags, []);
});

test("creates notes from templates and applies them over the bridge", async () => {
  const bridge = createBridge();
  const template = bridge.invoke("documents:create-note", {
    bookId: "template",
    title: "Template",
    body: ["---", "title: From Template", "tags: [work]", "---", "Hello"].join("\n"),
  });

  const created = await bridge.invoke("templates:create-note", template._id);
  assert.equal(created.title, "From Template");
  assert.equal(created.body, "Hello");
  assert.equal(created.sourceTemplateId, template._id);

  const empty = bridge.invoke("documents:create-note", { bookId: "book:inbox", title: "" });
  const applied = await bridge.invoke("templates:apply", {
    noteId: empty._id,
    templateId: template._id,
  });
  assert.equal(applied.title, "From Template");
  assert.equal(applied.body, "Hello");
});

test("trashes, restores, and empties notes over the bridge", () => {
  const bridge = createBridge();
  const note = bridge.invoke("documents:create-note", { bookId: "book:inbox", title: "Temp" });

  const [trashed] = bridge.invoke("documents:trash-notes", [note._id]);
  assert.equal(trashed.bookId, "trash");
  assert.equal(bridge.invoke("documents:get-note", note._id).bookId, "trash");

  const [restored] = bridge.invoke("documents:move-notes-to-book", {
    ids: [note._id],
    bookId: "book:inbox",
  });
  assert.equal(restored.bookId, "book:inbox");

  bridge.invoke("documents:trash-notes", [note._id]);
  assert.equal(bridge.invoke("documents:empty-trash"), 1);
  assert.throws(() => bridge.invoke("documents:get-note", note._id), /Note not found/);
});

test("serves a tag colour over the bridge", () => {
  const bridge = createBridge();
  const note = bridge.invoke("documents:create-note", { bookId: "book:inbox", title: "Tagged" });
  const tagged = bridge.invoke("documents:add-tag", { noteId: note._id, name: "work" });
  const tagId = tagged.tags[0];

  const updated = bridge.invoke("documents:set-tag-color", { tagId, color: "teal" });
  assert.equal(updated.color, "teal");
  assert.equal(bridge.invoke("documents:list-tags")[0].color, "teal");
});
