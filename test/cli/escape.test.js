const test = require("node:test");
const assert = require("node:assert/strict");
const { withFixture } = require("../support/cli");
const { DocumentStore } = require("../../src/shared/document-store");

const ALL = Array.from({ length: 32 }, (_, i) => String.fromCharCode(i)).join("") + "\x7f";
const ALL_ESCAPED =
  Array.from({ length: 32 }, (_, i) => `\\x${i.toString(16).padStart(2, "0")}`).join("") + "\\x7f";

function seed(fixture, title, body) {
  const store = new DocumentStore({ path: fixture.file });
  store.put({ _id: "note:c0", title, body, bookId: "book:inbox", status: "none", tags: [], pinned: false, createdAt: 5_000, updatedAt: 5_000 });
  store.db.close();
}

test("S1: list and search escape all 32 C0 controls and DEL, separators stay tabs", () => {
  withFixture(({ fixture, invoke }) => {
    seed(fixture, ALL, "x");
    for (const argv of [["list"], ["search", "x"]]) {
      const result = invoke(argv);
      assert.equal(result.code, 0, result.stderr);
      const row = result.stdout.split("\n").find((entry) => entry.startsWith("note:c0\t"));
      assert.equal(row.split("\t").length, 3, `${argv[0]} keeps two field separators`);
      assert.equal(row.split("\t")[2], ALL_ESCAPED);
      // No raw C0/DEL inside the title field; structural tabs/newlines belong to the format.
      assert.doesNotMatch(row.split("\t")[2], /[\x00-\x1f\x7f]/);
    }
  });
});

test("S1: read keeps only newline and tab", () => {
  withFixture(({ fixture, invoke }) => {
    seed(fixture, "t", ALL);
    const result = invoke(["read", "note:c0"]);
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stdout, ALL_ESCAPED.replace("\\x09", "\t").replace("\\x0a", "\n") + "\n");
  });
});

test("S1: --json carries the original characters and no \\xNN", () => {
  withFixture(({ fixture, invoke }) => {
    seed(fixture, ALL, ALL);
    for (const argv of [["list", "--json"], ["search", "\x01", "--json"]]) {
      const result = invoke(argv);
      assert.equal(result.code, 0, result.stderr);
      assert.doesNotMatch(result.stdout, /\\x[0-9a-f]{2}/);
      const record = JSON.parse(result.stdout).find((note) => note._id === "note:c0");
      assert.equal(record.title, ALL);
    }
    const read = invoke(["read", "note:c0", "--json"]);
    assert.doesNotMatch(read.stdout, /\\x[0-9a-f]{2}/);
    assert.equal(JSON.parse(read.stdout).body, ALL);
  });
});
