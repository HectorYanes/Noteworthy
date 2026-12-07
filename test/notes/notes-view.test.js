const assert = require("node:assert/strict");
const test = require("node:test");

const { emptyListMessage } = require("../../src/notes/notes.view");

test("explains an empty list for every filter", () => {
  assert.equal(emptyListMessage({ kind: "all" }), "Nothing here yet.");
  assert.equal(emptyListMessage({ kind: "trash" }), "Trash is empty.");
  assert.equal(emptyListMessage({ kind: "template" }), "No templates yet. Create one with the + button.");
  assert.equal(emptyListMessage({ kind: "book" }), "This notebook is empty.");
  assert.equal(emptyListMessage({ kind: "status" }), "No notes have this status.");
  assert.equal(emptyListMessage({ kind: "tag" }), "No notes use this tag.");
});

test("search results win over the filter message", () => {
  assert.equal(
    emptyListMessage({ kind: "trash" }, "weekly"),
    "No notes match “weekly”.",
  );
});
