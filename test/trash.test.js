const assert = require("node:assert/strict");
const test = require("node:test");

const { createWiredService } = require("./support/service");

function createService() {
  let clock = 1_000;
  const { store, service, notebooksService } = createWiredService({ now: () => clock });
  notebooksService.ensureDefaultNotebook();
  return {
    store,
    service,
    tick(value) {
      clock = value;
    },
  };
}

test("moves a note to trash without deleting it", () => {
  const { service, tick } = createService();
  const note = service.createNote({ bookId: "book:inbox", title: "Draft", body: "# Keep" });
  tick(2_000);

  const [trashed] = service.trashNotes([note._id]);

  assert.equal(trashed.bookId, "trash");
  assert.equal(trashed.title, "Draft");
  assert.equal(trashed.body, "# Keep");
  assert.equal(trashed.updatedAt, 2_000);
  assert.equal(service.getNote(note._id).bookId, "trash");
});

test("deletes permanently a note that is already in trash", () => {
  const { service } = createService();
  const note = service.createNote({ bookId: "book:inbox", title: "Draft" });
  service.trashNotes([note._id]);

  const result = service.trashNotes([note._id]);

  assert.deepEqual(result, []);
  assert.throws(() => service.getNote(note._id), /Note not found/);
});

test("empty trash removes only trashed notes", () => {
  const { service } = createService();
  const kept = service.createNote({ bookId: "book:inbox", title: "Keep" });
  const first = service.createNote({ bookId: "book:inbox", title: "One" });
  const second = service.createNote({ bookId: "book:work", title: "Two" });
  service.trashNotes([first._id, second._id]);

  assert.equal(service.emptyTrash(), 2);
  assert.equal(service.getNote(kept._id).title, "Keep");
  assert.deepEqual(service.listNotes({ bookId: "trash" }), []);
  assert.throws(() => service.getNote(first._id), /Note not found/);
});

test("restores trashed notes into a notebook", () => {
  const { service, tick } = createService();
  const note = service.createNote({ bookId: "book:inbox", title: "Draft" });
  service.trashNotes([note._id]);
  tick(3_000);

  const [restored] = service.moveNotesToBook([note._id], "book:work");

  assert.equal(restored.bookId, "book:work");
  assert.equal(restored.updatedAt, 3_000);
  assert.equal(service.getNote(note._id).bookId, "book:work");
});

test("rejects trashing a note that does not exist", () => {
  const { service } = createService();
  assert.throws(() => service.trashNotes(["note:missing"]), /Note not found/);
});
