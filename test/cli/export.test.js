const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { run } = require("../../src/cli/main");
const { createFixture, capture, NOTE_IMAGE } = require("../support/cli");

function exportTo(fixture, argv) {
  const out = capture();
  const code = run([...argv], {
    io: out.io,
    env: { NOTEWORTHY_DB: fixture.file },
  });
  return { code, stdout: out.stdout(), stderr: out.stderr() };
}

test("export writes the markdown and decodes the images beside it", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-"));
  try {
    const result = exportTo(fixture, ["export", "noteworthy://note/note:a", "--out", target]);
    assert.equal(result.code, 0, result.stderr);

    const markdown = path.join(target, "Alpha note.md");
    assert.equal(fs.existsSync(markdown), true, "the note is written");
    const body = fs.readFileSync(markdown, "utf8");
    assert.match(body, /hello world/);
    assert.doesNotMatch(body, /noteworthy-file:/, "image references are rewritten");
    assert.match(body, /!\[tiny\]\(res\/7c1e2f30-6a0e-4d3e-9a2b-0d5c1f8e7a11\.png\)/);

    const image = path.join(target, "res", "7c1e2f30-6a0e-4d3e-9a2b-0d5c1f8e7a11.png");
    assert.equal(fs.existsSync(image), true, "the image is written");
    assert.equal(fs.readFileSync(image).toString("base64"), NOTE_IMAGE);
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("a note without images produces no res directory", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-"));
  try {
    const result = exportTo(fixture, ["export", "note:b", "--out", target]);
    assert.equal(result.code, 0, result.stderr);
    assert.equal(fs.existsSync(path.join(target, "res")), false);
    assert.match(fs.readFileSync(path.join(target, "Beta note.md"), "utf8"), /second body/);
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("export refuses to run without --out and creates nothing", () => {
  const fixture = createFixture();
  try {
    const result = exportTo(fixture, ["export", "note:a"]);
    assert.equal(result.code, 2);
    assert.match(result.stderr, /--out/);
  } finally {
    fixture.cleanup();
  }
});

test("export never writes into the database", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-"));
  try {
    const before = fs.readFileSync(fixture.file);
    exportTo(fixture, ["export", "note:a", "--out", target]);
    assert.deepEqual(fs.readFileSync(fixture.file), before);
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("a title with path separators stays inside --out", () => {
  const fixture = createFixture();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-escape-"));
  const target = path.join(root, "out");
  try {
    fixture.store.put({
      _id: "note:escape",
      title: "../../evil",
      body: "escaping",
      bookId: "book:inbox",
      status: "none",
      tags: [],
      createdAt: 1,
      updatedAt: 4_000,
    });
    const result = exportTo(fixture, ["export", "note:escape", "--out", target]);
    assert.equal(result.code, 0, result.stderr);
    assert.equal(fs.existsSync(path.join(target, "..-..-evil.md")), true, "the markdown lands inside --out");
    assert.deepEqual(fs.readdirSync(root), ["out"], "nothing is written outside --out");
  } finally {
    fixture.cleanup();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("an empty title becomes untitled.md", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-untitled-"));
  try {
    fixture.store.put({
      _id: "note:untitled",
      title: "",
      body: "no title",
      bookId: "book:inbox",
      status: "none",
      tags: [],
      createdAt: 1,
      updatedAt: 4_000,
    });
    const result = exportTo(fixture, ["export", "note:untitled", "--out", target]);
    assert.equal(result.code, 0, result.stderr);
    assert.equal(fs.readFileSync(path.join(target, "untitled.md"), "utf8"), "no title");
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test("an image referenced twice is written once", () => {
  const fixture = createFixture();
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-twice-"));
  const url = "noteworthy-file:///file:7c1e2f30-6a0e-4d3e-9a2b-0d5c1f8e7a11";
  try {
    fixture.store.put({
      _id: "note:twice",
      title: "Twice",
      body: `![first](${url})\n\n![second](${url})`,
      bookId: "book:inbox",
      status: "none",
      tags: [],
      createdAt: 1,
      updatedAt: 4_000,
    });
    const result = exportTo(fixture, ["export", "note:twice", "--out", target]);
    assert.equal(result.code, 0, result.stderr);
    assert.deepEqual(fs.readdirSync(path.join(target, "res")), [
      "7c1e2f30-6a0e-4d3e-9a2b-0d5c1f8e7a11.png",
    ]);
    assert.doesNotMatch(fs.readFileSync(path.join(target, "Twice.md"), "utf8"), /noteworthy-file:/);
  } finally {
    fixture.cleanup();
    fs.rmSync(target, { recursive: true, force: true });
  }
});
