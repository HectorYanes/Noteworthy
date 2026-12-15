const assert = require("node:assert/strict");
const test = require("node:test");

const { invoke, withFixture } = require("../support/cli");

const ALLOWED_STATUSES = /one of none, active, onHold, completed, dropped/;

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

test("list rejects an undocumented status instead of returning an empty list", () => {
  withFixture(({ invoke: call }) => {
    const result = call(["list", "--status", "bogus"]);
    assert.equal(result.code, 2, result.stdout);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr.trimEnd().split("\n").length, 1, result.stderr);
    assert.match(result.stderr, /No status named bogus/);
    assert.match(result.stderr, ALLOWED_STATUSES);
  });
});

test("list rejects a status with the wrong case", () => {
  withFixture(({ invoke: call }) => {
    const result = call(["list", "--status", "ACTIVE"]);
    assert.equal(result.code, 2, result.stdout);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr.trimEnd().split("\n").length, 1, result.stderr);
    assert.match(result.stderr, /No status named ACTIVE/);
    assert.match(result.stderr, ALLOWED_STATUSES);
  });
});

test("list rejects an empty status instead of dropping the filter", () => {
  withFixture(({ invoke: call }) => {
    const result = call(["list", "--status", ""]);
    assert.equal(result.code, 2, result.stdout);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr.trimEnd().split("\n").length, 1, result.stderr);
    assert.match(result.stderr, ALLOWED_STATUSES);
  });
});

test("an undocumented status is a usage error even when no database exists", () => {
  const result = invoke(["list", "--status", "bogus"], {
    env: { NOTEWORTHY_DB: "/tmp/noteworthy-missing-cli-test/documents.db" },
  });
  assert.equal(result.code, 2, result.stderr);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /No status named bogus/);
});

test("list keeps requiring a value after --status", () => {
  withFixture(({ invoke: call }) => {
    const result = call(["list", "--status"]);
    assert.equal(result.code, 2, result.stdout);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /--status needs a value/);
  });
});
