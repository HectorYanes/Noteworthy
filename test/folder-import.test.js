const assert = require("node:assert/strict");
const test = require("node:test");

const { classifyEntry, planImport } = require("../src/transfer/folder-import");

test("classifies notes, images, and other files by extension", () => {
  assert.equal(classifyEntry("note.md"), "note");
  assert.equal(classifyEntry("NOTE.MD"), "note");
  assert.equal(classifyEntry("photo.PNG"), "image");
  assert.equal(classifyEntry("scan.jpeg"), "image");
  assert.equal(classifyEntry("sound.mp3"), "skip");
  assert.equal(classifyEntry("README"), "skip");
});

test("plans the root notebook and child notebooks before their notes", () => {
  const plan = planImport({
    rootName: "Research",
    entries: ["index.md", "papers/one.md", "papers/deep/two.md"],
  });

  assert.deepEqual(plan.notebooks, [
    { name: "Research", parentName: null },
    { name: "papers", parentName: "Research" },
    { name: "deep", parentName: "papers" },
  ]);
  assert.deepEqual(plan.notes, [
    { path: "index.md", notebookName: "Research" },
    { path: "papers/deep/two.md", notebookName: "deep" },
    { path: "papers/one.md", notebookName: "papers" },
  ]);
  assert.deepEqual(plan.skipped, []);
});

test("keeps intermediate folders so the notebook tree stays connected", () => {
  const plan = planImport({ rootName: "Root", entries: ["a/b/note.md"] });

  assert.deepEqual(plan.notebooks, [
    { name: "Root", parentName: null },
    { name: "a", parentName: "Root" },
    { name: "b", parentName: "a" },
  ]);
  assert.deepEqual(plan.notes, [{ path: "a/b/note.md", notebookName: "b" }]);
});

test("ignores dotfiles and dot-directories", () => {
  const plan = planImport({
    rootName: "Root",
    entries: [".hidden.md", ".git/notes.md", "note.md"],
  });

  assert.deepEqual(plan.notes, [{ path: "note.md", notebookName: "Root" }]);
  assert.deepEqual(plan.notebooks, [{ name: "Root", parentName: null }]);
  assert.deepEqual(plan.skipped, []);
});

test("skips entries that escape the selected folder", () => {
  const plan = planImport({ rootName: "Root", entries: ["../secret.md", "a/../../b.md"] });

  assert.deepEqual(plan.skipped, [
    { path: "../secret.md", reason: "outside the selected folder" },
    { path: "a/../../b.md", reason: "outside the selected folder" },
  ]);
  assert.deepEqual(plan.notes, []);
  assert.deepEqual(plan.notebooks, []);
});

test("treats images as attachments, never as notes or skipped entries", () => {
  const plan = planImport({
    rootName: "Root",
    entries: ["note.md", "photo.png", "cover.JPG", "art/heif.heif"],
  });

  assert.deepEqual(plan.notes, [{ path: "note.md", notebookName: "Root" }]);
  assert.deepEqual(plan.skipped, []);
});

test("skips files that are not notes or images", () => {
  const plan = planImport({
    rootName: "Root",
    entries: ["note.md", "readme.txt", "song.mp3"],
  });

  assert.deepEqual(plan.skipped, [
    { path: "readme.txt", reason: "not a note or image" },
    { path: "song.mp3", reason: "not a note or image" },
  ]);
});

test("creates no notebook when the tree holds no notes", () => {
  const plan = planImport({
    rootName: "Root",
    entries: ["photo.png", "readme.txt", ".hidden.md"],
  });

  assert.deepEqual(plan.notebooks, []);
  assert.deepEqual(plan.notes, []);
  assert.deepEqual(plan.skipped, [{ path: "readme.txt", reason: "not a note or image" }]);
});
