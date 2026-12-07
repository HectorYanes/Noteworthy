const assert = require("node:assert/strict");
const test = require("node:test");

const { createWiredService } = require("./support/service");

function createService() {
  let clock = 1_000;
  const { store, service } = createWiredService({ now: () => clock });
  return {
    store,
    service,
    tick(value) {
      clock = value;
    },
  };
}

test("creates a note with the model defaults", () => {
  const { service } = createService();
  const note = service.createNote({ bookId: "book:inbox", title: "First" });

  assert.match(note._id, /^note:[0-9a-f-]{36}$/);
  assert.equal(note.doctype, "markdown");
  assert.equal(note.body, "");
  assert.deepEqual(note.tags, []);
  assert.equal(note.pinned, false);
  assert.equal(note.status, "none");
  assert.equal(note.share, "private");
  assert.equal(note.updatedAt, 1_000);
  assert.deepEqual(
    service.listNotes({ bookId: "book:inbox" }).map((item) => item._id),
    [note._id],
  );
});

test("lists notes for one notebook, pinned first and newest first", () => {
  const { service, tick } = createService();
  const older = service.createNote({ bookId: "book:inbox", title: "Older" });
  tick(2_000);
  const newer = service.createNote({ bookId: "book:inbox", title: "Newer" });
  tick(3_000);
  const other = service.createNote({ bookId: "book:work", title: "Other" });

  assert.deepEqual(
    service.listNotes({ bookId: "book:inbox" }).map((item) => item._id),
    [newer._id, older._id],
  );
  assert.deepEqual(
    service.listNotes({ bookId: "book:work" }).map((item) => item._id),
    [other._id],
  );

  tick(4_000);
  service.setPinned(older._id, true);

  assert.deepEqual(
    service.listNotes({ bookId: "book:inbox" }).map((item) => item._id),
    [older._id, newer._id],
  );
});

test("saves edits and bumps the revision", () => {
  const { service, tick } = createService();
  const note = service.createNote({ bookId: "book:inbox", title: "Draft" });
  tick(2_000);
  const saved = service.saveNote({ ...note, title: "Final", body: "# Done" });

  assert.equal(saved.title, "Final");
  assert.equal(saved.updatedAt, 2_000);
  assert.equal(saved.timestamp, 2_000);
  assert.equal(saved._rev.split("-")[0], "2");
  assert.equal(service.getNote(note._id).title, "Final");
});

test("toggles pin and status", () => {
  const { service } = createService();
  const note = service.createNote({ bookId: "book:inbox", title: "Task" });

  assert.equal(service.setPinned(note._id, true).pinned, true);
  assert.equal(service.setStatus(note._id, "completed").status, "completed");
});

test("rejects operations on a missing note", () => {
  const { service } = createService();

  assert.throws(() => service.getNote("note:missing"), /Note not found/);
  assert.throws(() => service.setPinned("note:missing", true), /Note not found/);
});

test("moves a note to another notebook and keeps its content", () => {
  const { service } = createService();
  const note = service.createNote({ bookId: "book:inbox", title: "Move me", body: "Body" });
  service.setStatus(note._id, "completed");
  service.setPinned(note._id, true);

  const [moved] = service.moveNotesToBook([note._id], "book:work");

  assert.equal(moved.bookId, "book:work");
  assert.equal(moved.title, "Move me");
  assert.equal(moved.body, "Body");
  assert.equal(moved.status, "completed");
  assert.equal(moved.pinned, true);
  assert.deepEqual(service.listNotes({ bookId: "book:work" }).map((item) => item._id), [note._id]);
  assert.deepEqual(service.listNotes({ bookId: "book:inbox" }), []);
});

test("duplicates a note with a new id, current timestamps, and a copy title", () => {
  const { service, tick } = createService();
  const original = service.createNote({
    bookId: "book:work",
    title: "Plan",
    body: "Steps",
    tags: ["tag:one"],
    status: "active",
  });
  service.setPinned(original._id, true);
  tick(2_000);

  const copy = service.duplicateNote(original._id);

  assert.notEqual(copy._id, original._id);
  assert.match(copy._id, /^note:[0-9a-f-]{36}$/);
  assert.equal(copy.title, "Plan (copy)");
  assert.equal(copy.body, "Steps");
  assert.deepEqual(copy.tags, ["tag:one"]);
  assert.equal(copy.status, "active");
  assert.equal(copy.bookId, "book:work");
  assert.equal(copy.pinned, false);
  assert.equal(copy.createdAt, 2_000);
  assert.equal(copy.updatedAt, 2_000);
  assert.match(copy._rev, /^1-/);
  assert.notEqual(copy._rev, original._rev);
  assert.equal(copy._conflicts, undefined);
  assert.equal(service.listNotes({ bookId: "book:work" }).length, 2);
});

test("gives an untitled duplicate the Untitled (copy) title", () => {
  const { service } = createService();
  const original = service.createNote({ title: "" });

  assert.equal(service.duplicateNote(original._id).title, "Untitled (copy)");
});

test("rejects duplicating a trashed note", () => {
  const { service } = createService();
  const note = service.createNote({ title: "Gone" });
  service.trashNotes([note._id]);

  assert.throws(() => service.duplicateNote(note._id), /Cannot duplicate a trashed note/);
});
