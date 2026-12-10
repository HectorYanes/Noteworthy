const assert = require("node:assert/strict");
const test = require("node:test");

const { noteUri, parseNoteUri, noteUriFromArgv } = require("../src/shared/note-link");

const ID = "note:6f1b3c1e-6a0e-4d3e-9a2b-0d5c1f8e7a11";

test("a note URI keeps the id as-is, colon included", () => {
  assert.equal(noteUri(ID), `noteworthy://note/${ID}`);
  assert.equal(noteUri("note:\u00fcmlaut"), "noteworthy://note/note:%C3%BCmlaut");
});

test("parsing accepts the shapes the contract allows", () => {
  assert.equal(parseNoteUri(`noteworthy://note/${ID}`), ID);
  assert.equal(parseNoteUri(`noteworthy://note/${ID}/`), ID);
  assert.equal(parseNoteUri("noteworthy://note/note%3Aabc"), "note:abc");
  assert.equal(parseNoteUri(`  noteworthy://note/${ID}  `), ID);
});

test("single decoding only: an encoded percent stays encoded", () => {
  assert.equal(parseNoteUri("noteworthy://note/note%253Aabc"), null);
  assert.equal(parseNoteUri("noteworthy://note/note%252Fabc"), null);
  assert.equal(parseNoteUri("noteworthy://note/note:%ZZ"), null);
});

test("anything else is null and never throws", () => {
  const hostile = [
    "",
    "   ",
    "not a uri",
    "noteworthy://note/",
    "noteworthy://note/note:",
    "noteworthy://note:8080/note:abc",
    `noteworthy://note/${ID}?x=1`,
    `noteworthy://note/${ID}#frag`,
    "https://note/note:abc",
    "noteworthy://notes/note:abc",
    "noteworthy:note:abc",
    `noteworthy://user:pw@note/${ID}`,
    `noteworthy://note@evil.example/note/${ID}`,
    `noteworthy:///note/${ID}`,
    "noteworthy://note/note:%ED%A0%80",
    "noteworthy://note/note:%0Aabc",
    null,
    undefined,
    42,
    {},
    [],
  ];
  for (const value of hostile) {
    assert.equal(parseNoteUri(value), null, `refused: ${String(value)}`);
  }
});

test("a very long link is refused quietly when it is not a note", () => {
  assert.equal(parseNoteUri("noteworthy://note/" + "a".repeat(100000)), null);
});

test("argument scanning skips the executable and flags", () => {
  const link = `noteworthy://note/${ID}`;
  assert.equal(noteUriFromArgv([]), null);
  assert.equal(noteUriFromArgv(["/usr/bin/noteworthy"]), null);
  assert.equal(noteUriFromArgv(["/usr/bin/noteworthy", "--no-sandbox", link]), link);
  assert.equal(noteUriFromArgv([link]), null);
  assert.equal(noteUriFromArgv(["/usr/bin/noteworthy", `--link=${link}`]), null);
  assert.equal(noteUriFromArgv(["/usr/bin/noteworthy", `--link=${link}`, link]), link);
  assert.equal(
    noteUriFromArgv(["/usr/bin/noteworthy", link, "noteworthy://note/note:other"]),
    link,
  );
  assert.equal(noteUriFromArgv(null), null);
});
