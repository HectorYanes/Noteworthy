const assert = require("node:assert/strict");
const test = require("node:test");

const { orderTemplates, readRecent, rememberRecent } = require("../../src/templates/recent");

function createStorage(initial) {
  const values = new Map();
  if (initial !== undefined) {
    values.set("noteworthy-recent-templates", initial);
  }
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    read(key) {
      return values.get(key);
    },
  };
}

test("records recently used templates newest first and without duplicates", () => {
  const storage = createStorage();
  rememberRecent(storage, "note:template:a");
  rememberRecent(storage, "note:template:b");
  rememberRecent(storage, "note:template:a");

  assert.deepEqual(readRecent(storage), ["note:template:a", "note:template:b"]);
});

test("caps the recent list at five entries", () => {
  const storage = createStorage();
  for (const id of ["a", "b", "c", "d", "e", "f"]) {
    rememberRecent(storage, `note:template:${id}`);
  }
  assert.deepEqual(readRecent(storage), [
    "note:template:f",
    "note:template:e",
    "note:template:d",
    "note:template:c",
    "note:template:b",
  ]);
});

test("ignores corrupt storage content", () => {
  const storage = createStorage("not json");
  assert.deepEqual(readRecent(storage), []);
  assert.deepEqual(readRecent(undefined), []);
});

test("orders recent templates first, then by title", () => {
  const templates = [
    { _id: "note:template:b", title: "Bravo" },
    { _id: "note:template:a", title: "Alpha" },
    { _id: "note:template:c", title: "Charlie" },
  ];

  assert.deepEqual(
    orderTemplates(templates, ["note:template:c", "note:template:a"]).map((item) => item._id),
    ["note:template:c", "note:template:a", "note:template:b"],
  );
});
