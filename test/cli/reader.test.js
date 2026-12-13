const assert = require("node:assert/strict");
const test = require("node:test");

const { NotesReader } = require("../../src/notes/notes.reader");
const { DocumentStore } = require("../../src/shared/document-store");
const { createFixture } = require("../support/cli");

function readerFor(fixture) {
  return new NotesReader({ store: new DocumentStore({ path: fixture.file, readOnly: true }) });
}

test("list defaults to pinned first, then most recently updated", () => {
  const fixture = createFixture();
  try {
    const ids = readerFor(fixture).list().map((note) => note._id);
    assert.deepEqual(ids, ["note:c", "note:a", "note:b"]);
  } finally {
    fixture.cleanup();
  }
});

test("list filters by notebook, status and tag", () => {
  const fixture = createFixture();
  try {
    const reader = readerFor(fixture);
    assert.deepEqual(reader.list({ bookId: "book:work" }).map((n) => n._id), ["note:c", "note:b"]);
    assert.deepEqual(reader.list({ status: "active" }).map((n) => n._id), ["note:b"]);
    assert.deepEqual(reader.list({ tagId: "tag:one" }).map((n) => n._id), ["note:a"]);
  } finally {
    fixture.cleanup();
  }
});

test("search matches title and body, ignoring case and pseudo notebooks", () => {
  const fixture = createFixture();
  try {
    const reader = readerFor(fixture);
    assert.deepEqual(reader.search("HELLO").map((n) => n._id), ["note:a"]);
    assert.deepEqual(reader.search("gamma").map((n) => n._id), ["note:c"]);
    assert.deepEqual(reader.search("nothing at all"), []);
  } finally {
    fixture.cleanup();
  }
});

test("a notebook or tag resolves by id or by name", () => {
  const fixture = createFixture();
  try {
    const reader = readerFor(fixture);
    assert.equal(reader.bookId("book:work"), "book:work");
    assert.equal(reader.bookId("Work"), "book:work");
    assert.equal(reader.bookId("work"), "book:work");
    assert.equal(reader.bookId("nope"), null);
    assert.equal(reader.tagId("alpha"), "tag:one");
    assert.equal(reader.tagId("tag:one"), "tag:one");
    assert.equal(reader.tagId("nope"), null);
  } finally {
    fixture.cleanup();
  }
});

test("reading an unknown note yields nothing", () => {
  const fixture = createFixture();
  try {
    const reader = readerFor(fixture);
    assert.equal(reader.get("note:missing"), undefined);
    assert.equal(reader.get("note:a").title, "Alpha note");
  } finally {
    fixture.cleanup();
  }
});
