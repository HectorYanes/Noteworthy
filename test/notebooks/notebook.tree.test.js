const assert = require("node:assert/strict");
const test = require("node:test");

const { buildNotebookTree, descendantIds } = require("../../src/notebooks/notebook.tree");

function book(id, name, parentBookId) {
  return { _id: id, name, parentBookId };
}

test("orders notebooks depth-first with their depth", () => {
  const rows = buildNotebookTree([
    book("book:a", "A"),
    book("book:b", "B"),
    book("book:a1", "A1", "book:a"),
    book("book:a2", "A2", "book:a"),
    book("book:a1x", "A1X", "book:a1"),
  ]);

  assert.deepEqual(
    rows.map((row) => [row.notebook.name, row.depth]),
    [
      ["A", 0],
      ["A1", 1],
      ["A1X", 2],
      ["A2", 1],
      ["B", 0],
    ],
  );
});

test("treats a missing parent as a root", () => {
  const rows = buildNotebookTree([book("book:orphan", "Orphan", "book:missing")]);

  assert.deepEqual(rows.map((row) => [row.notebook.name, row.depth]), [["Orphan", 0]]);
});

test("terminates on a parent cycle and still lists every notebook once", () => {
  const rows = buildNotebookTree([
    book("book:a", "A", "book:b"),
    book("book:b", "B", "book:a"),
  ]);

  assert.deepEqual(
    rows.map((row) => row.notebook._id).sort(),
    ["book:a", "book:b"],
  );
});

test("lists descendants of a notebook", () => {
  const notebooks = [
    book("book:a", "A"),
    book("book:a1", "A1", "book:a"),
    book("book:a1x", "A1X", "book:a1"),
    book("book:b", "B"),
  ];

  assert.deepEqual(descendantIds(notebooks, "book:a").sort(), ["book:a1", "book:a1x"]);
  assert.deepEqual(descendantIds(notebooks, "book:b"), []);
});
