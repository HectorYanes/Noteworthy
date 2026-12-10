const assert = require("node:assert/strict");
const test = require("node:test");

const { DocumentStore } = require("../src/shared/document-store");
const { NotesRepository } = require("../src/notes/notes.repository");
const { NotesService } = require("../src/notes/notes.service");
const { NoteRevisionsRepository } = require("../src/notes/note-revisions.repository");
const { NoteRevisionsService } = require("../src/notes/note-revisions.service");

const MINUTE = 60 * 1000;

function buildScene({ start = 1_000_000 } = {}) {
  let clock = start;
  const store = new DocumentStore();
  const notes = new NotesRepository({ store });
  const revisions = new NoteRevisionsRepository({ store });
  const revisionsService = new NoteRevisionsService({ revisions, now: () => clock });
  const notesService = new NotesService({
    notes,
    revisions: revisionsService,
    now: () => clock,
  });

  return {
    store,
    notes,
    revisions,
    revisionsService,
    notesService,
    tick(ms) {
      clock += ms;
    },
  };
}

test("an existing database gains the revisions table and keeps its notes", () => {
  const scene = buildScene();
  const saved = scene.notesService.createNote({ title: "Kept", body: "body" });

  const table = scene.store.db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get("note_revisions");
  assert.ok(table, "the revisions table exists after opening the database");
  assert.equal(scene.notesService.getNote(saved._id).title, "Kept");
  scene.store.close();
});

test("a pristine note leaves no snapshot", () => {
  const scene = buildScene();
  const created = scene.notesService.createNote({});

  scene.notesService.saveNote({ ...created, body: "typed" });

  assert.deepEqual(scene.revisionsService.list(created._id), []);
  scene.store.close();
});

test("saving changed content snapshots the version it replaces", () => {
  const scene = buildScene();
  const created = scene.notesService.createNote({ title: "First", body: "one", tags: [] });

  scene.tick(MINUTE);
  const saved = scene.notesService.saveNote({ ...created, title: "Second", body: "two" });

  const history = scene.revisionsService.list(created._id);
  assert.equal(history.length, 1);
  assert.equal(history[0].title, "First");
  assert.equal(history[0].excerpt, "one");
  assert.equal(scene.revisionsService.get(history[0].id).body, "one");
  assert.equal(scene.revisionsService.get(history[0].id).noteId, created._id);
  assert.equal(saved.title, "Second");
  scene.store.close();
});

test("writing the same content again records nothing", () => {
  const scene = buildScene();
  let note = scene.notesService.createNote({ title: "First", body: "one" });

  scene.tick(MINUTE);
  note = scene.notesService.saveNote({ ...note, title: "Second", body: "two" });
  scene.tick(MINUTE);
  note = scene.notesService.saveNote({ ...note, title: "Third", body: "two" });
  scene.tick(MINUTE);
  const rewritten = scene.notesService.saveNote({ ...note, title: "Third", body: "two" });

  assert.equal(rewritten.title, "Third");
  assert.equal(scene.revisionsService.list(note._id).length, 2);
  scene.store.close();
});

test("one snapshot per minute while the content keeps changing", () => {
  const scene = buildScene();
  let note = scene.notesService.createNote({ title: "Start", body: "a" });
  scene.tick(MINUTE);

  note = scene.notesService.saveNote({ ...note, body: "b" });
  scene.tick(30 * 1000);
  note = scene.notesService.saveNote({ ...note, body: "c" });
  scene.tick(30 * 1000 - 1);
  note = scene.notesService.saveNote({ ...note, body: "d" });
  assert.equal(scene.revisionsService.list(note._id).length, 1);

  scene.tick(1);
  scene.notesService.saveNote({ ...note, body: "e" });
  assert.equal(scene.revisionsService.list(note._id).length, 2);
  scene.store.close();
});

test("retention keeps the newest fifty snapshots", () => {
  const scene = buildScene();
  let note = scene.notesService.createNote({ title: "Start", body: "v0" });
  scene.tick(MINUTE);

  for (let index = 1; index <= 51; index += 1) {
    note = scene.notesService.saveNote({ ...note, title: "Start", body: `v${index}` });
    scene.tick(MINUTE);
  }

  const history = scene.revisionsService.list(note._id);
  assert.equal(history.length, 50);
  assert.equal(history[0].excerpt, "v50");
  assert.equal(history.at(-1).excerpt, "v1");
  assert.equal(scene.revisions.count(note._id), 50);
  scene.store.close();
});

test("restoring brings the snapshot back and leaves the replaced state in history", () => {
  const scene = buildScene();
  const created = scene.notesService.createNote({ title: "First", body: "one", tags: [] });
  scene.tick(MINUTE);
  scene.notesService.saveNote({ ...created, title: "Second", body: "two", status: "active" });

  const [firstVersion] = scene.revisionsService.list(created._id);
  scene.tick(MINUTE);
  const restored = scene.notesService.restoreRevision(firstVersion.id);

  assert.equal(restored.title, "First");
  assert.equal(restored.body, "one");
  assert.equal(restored.status, "none");

  const history = scene.revisionsService.list(created._id);
  assert.equal(history[0].title, "Second", "the replaced state is now the newest snapshot");
  assert.equal(history.length, 2);
  scene.store.close();
});

test("restoring a snapshot onto identical content records nothing new", () => {
  const scene = buildScene();
  const created = scene.notesService.createNote({ title: "First", body: "one" });
  scene.tick(MINUTE);
  scene.notesService.saveNote({ ...created, title: "Second", body: "two" });

  const [firstVersion] = scene.revisionsService.list(created._id);
  scene.notesService.restoreRevision(firstVersion.id);
  const before = scene.revisionsService.list(created._id).length;

  scene.notesService.restoreRevision(firstVersion.id);

  assert.equal(scene.revisionsService.list(created._id).length, before);
  scene.store.close();
});

test("an unknown revision cannot be restored", () => {
  const scene = buildScene();
  scene.notesService.createNote({ title: "Only", body: "body" });

  assert.throws(() => scene.notesService.restoreRevision("revision:missing"), /Revision not found/);
  scene.store.close();
});

test("a note that was never stored records no snapshot", () => {
  const scene = buildScene();
  const id = "note:00000000-0000-4000-8000-000000000001";
  const stored = scene.notesService.saveNote({
    _id: id,
    bookId: "book:inbox",
    title: "Brand new",
    doctype: "markdown",
    body: "first body",
    updatedAt: 1,
    createdAt: 1,
    timestamp: 1,
    tags: [],
    pinned: false,
    status: "none",
    share: "private",
  });
  assert.equal(stored.title, "Brand new");
  assert.deepEqual(scene.revisionsService.list(id), []);
  scene.store.close();
});

test("a previous state already stored as the newest snapshot is not stored twice", () => {
  const scene = buildScene();
  let note = scene.notesService.createNote({ title: "D", body: "d0" });
  scene.tick(MINUTE);
  note = scene.notesService.saveNote({ ...note, body: "d1" });
  scene.revisionsService.insert(note);
  scene.tick(2 * MINUTE);
  note = scene.notesService.saveNote({ ...note, body: "d2" });
  assert.deepEqual(
    scene.revisionsService.list(note._id).map((revision) => revision.excerpt),
    ["d1", "d0"],
  );
  scene.store.close();
});

test("retention removes the oldest snapshot by id", () => {
  const scene = buildScene();
  let note = scene.notesService.createNote({ title: "R", body: "v0" });
  scene.tick(MINUTE);
  note = scene.notesService.saveNote({ ...note, body: "v1" });
  const oldest = scene.revisionsService.list(note._id)[0].id;
  for (let index = 2; index <= 51; index += 1) {
    scene.tick(MINUTE);
    note = scene.notesService.saveNote({ ...note, body: `v${index}` });
  }
  const ids = scene.revisionsService.list(note._id).map((revision) => revision.id);
  assert.equal(ids.length, 50);
  assert.equal(ids.includes(oldest), false);
  assert.equal(scene.revisions.count(note._id), 50);
  scene.store.close();
});

test("a restore snapshots the replaced state inside the throttle window", () => {
  const scene = buildScene();
  let note = scene.notesService.createNote({ title: "T", body: "t0" });
  scene.tick(MINUTE);
  note = scene.notesService.saveNote({ ...note, body: "t1" });
  const target = scene.revisionsService.list(note._id)[0];
  scene.tick(1_000);
  note = scene.notesService.saveNote({ ...note, body: "t2" });
  scene.notesService.restoreRevision(target.id);
  assert.deepEqual(
    scene.revisionsService.list(note._id).map((revision) => revision.excerpt),
    ["t2", "t0"],
  );
  scene.store.close();
});

test("a note with no snapshots lists an empty history", () => {
  const scene = buildScene();
  const note = scene.notesService.createNote({ title: "None", body: "x" });
  assert.deepEqual(scene.revisionsService.list(note._id), []);
  scene.store.close();
});

test("a rejected save records no snapshot", () => {
  const scene = buildScene();
  let note = scene.notesService.createNote({ title: "V", body: "ok" });
  scene.tick(MINUTE);
  note = scene.notesService.saveNote({ ...note, body: "ok2" });
  scene.tick(MINUTE);
  const before = scene.revisionsService.list(note._id).length;
  assert.throws(
    () => scene.notesService.saveNote({ ...note, status: "bogus" }),
    /status must be one of/,
  );
  assert.equal(scene.revisionsService.list(note._id).length, before);
  scene.store.close();
});
