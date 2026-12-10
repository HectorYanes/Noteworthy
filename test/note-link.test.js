const assert = require("node:assert/strict");
const test = require("node:test");

const { noteUri, parseNoteUri, noteUriFromArgv } = require("../src/shared/note-link");

const ID = "note:6f1b3c1e-6a0e-4d3e-9a2b-0d5c1f8e7a11";

test("a note id becomes a noteworthy:// link", () => {
  assert.equal(noteUri(ID), `noteworthy://note/${ID}`);
});

test("a note link round-trips", () => {
  assert.equal(parseNoteUri(noteUri(ID)), ID);
});

test("a trailing slash and an encoded path are accepted", () => {
  assert.equal(parseNoteUri(`noteworthy://note/${ID}/`), ID);
  assert.equal(parseNoteUri(`noteworthy://note/${encodeURIComponent(ID)}`), ID);
});

test("a link that is not a note link is refused without throwing", () => {
  for (const value of [
    "",
    "   ",
    "not a url",
    "https://example.com/note/" + ID,
    "noteworthy://book/" + ID,
    "noteworthy://note/",
    "noteworthy://note/note:",
    "noteworthy://note/note:has space",
    `noteworthy://note/${ID}?x=1`,
    `noteworthy://note/${ID}#top`,
  ]) {
    assert.equal(parseNoteUri(value), null, `${JSON.stringify(value)} is not a note link`);
  }
});

test("a non-string value is refused", () => {
  assert.equal(parseNoteUri(/** @type {any} */ (undefined)), null);
  assert.equal(parseNoteUri(/** @type {any} */ (42)), null);
});

test("building a link from something that is not a note id throws", () => {
  assert.throws(() => noteUri("book:inbox"), /Not a note id/);
  assert.throws(() => noteUri(""), /Not a note id/);
});

test("the first note link among the arguments wins", () => {
  const argv = ["/usr/bin/noteworthy", "--no-sandbox", noteUri(ID), "noteworthy://note/note:x"];
  assert.equal(noteUriFromArgv(argv), noteUri(ID));
});

test("arguments without a note link yield null", () => {
  assert.equal(noteUriFromArgv(["/usr/bin/noteworthy"]), null);
  assert.equal(noteUriFromArgv(["/usr/bin/noteworthy", "--no-sandbox"]), null);
  assert.equal(noteUriFromArgv([]), null);
  assert.equal(noteUriFromArgv([noteUri(ID)]), null, "the executable itself is not scanned");
});

test("a flag that only looks like a link is skipped", () => {
  assert.equal(noteUriFromArgv(["/usr/bin/noteworthy", `--url=${noteUri(ID)}`]), null);
});
