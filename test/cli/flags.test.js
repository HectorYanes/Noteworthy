const assert = require("node:assert/strict");
const test = require("node:test");

const { withFixture } = require("../support/cli");

test("read rejects a list-only flag", () => {
  withFixture(({ invoke: call }) => {
    const result = call(["read", "note:a", "--book", "Ghost"]);
    assert.equal(result.code, 2, result.stdout);
    assert.equal(result.stdout, "");
  });
});

test("search rejects --book instead of returning unfiltered matches", () => {
  withFixture(({ invoke: call }) => {
    assert.equal(call(["search", "hello", "--book", "book:work"]).code, 2);
  });
});

test("export rejects --json", () => {
  withFixture(({ invoke: call }) => {
    assert.equal(call(["export", "note:a", "--json", "--out", "/nonexistent/never"]).code, 2);
  });
});

test("list rejects --out", () => {
  withFixture(({ invoke: call }) => {
    assert.equal(call(["list", "--out", "/nonexistent/never"]).code, 2);
  });
});

test("list rejects a positional instead of printing the whole library", () => {
  withFixture(({ invoke: call }) => {
    const result = call(["list", "note:a"]);
    assert.equal(result.code, 2, result.stdout);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /list takes no argument/);
  });
});
