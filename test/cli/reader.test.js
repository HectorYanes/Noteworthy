const assert = require("node:assert/strict");
const test = require("node:test");

const { NotesReader } = require("../../src/notes/notes.reader");
const { openStore } = require("../../src/cli/database");
const { createFixture } = require("../support/cli");

/**
 * Run `assertions` against a reader over a fresh fixture, opened through the
 * CLI's own read-only open so the tests share production's lifecycle.
 */
function withReader(assertions) {
  const fixture = createFixture();
  const store = openStore({ path: fixture.file });
  try {
    assertions(new NotesReader({ store }));
  } finally {
    store.close();
    fixture.cleanup();
  }
}

test("list defaults to pinned first, then most recently updated", () => {
  withReader((reader) => {
    const ids = reader.list().map((note) => note._id);
    assert.deepEqual(ids, ["note:c", "note:a", "note:b"]);
  });
});

test("list filters by notebook, status and tag", () => {
  withReader((reader) => {
    assert.deepEqual(reader.list({ bookId: "book:work" }).map((n) => n._id), ["note:c", "note:b"]);
    assert.deepEqual(reader.list({ status: "active" }).map((n) => n._id), ["note:b"]);
    assert.deepEqual(reader.list({ tagId: "tag:one" }).map((n) => n._id), ["note:a"]);
  });
});

test("search matches title and body, ignoring case and pseudo notebooks", () => {
  withReader((reader) => {
    assert.deepEqual(reader.search("HELLO").map((n) => n._id), ["note:a"]);
    assert.deepEqual(reader.search("gamma").map((n) => n._id), ["note:c"]);
    assert.deepEqual(reader.search("nothing at all"), []);
  });
});

test("a notebook or tag resolves by id or by name", () => {
  withReader((reader) => {
    assert.equal(reader.bookId("book:work"), "book:work");
    assert.equal(reader.bookId("Work"), "book:work");
    assert.equal(reader.bookId("work"), "book:work");
    assert.equal(reader.bookId("nope"), null);
    assert.equal(reader.tagId("alpha"), "tag:one");
    assert.equal(reader.tagId("tag:one"), "tag:one");
    assert.equal(reader.tagId("nope"), null);
  });
});

test("reading an unknown note yields nothing", () => {
  withReader((reader) => {
    assert.equal(reader.get("note:missing"), undefined);
    assert.equal(reader.get("note:a").title, "Alpha note");
  });
});
