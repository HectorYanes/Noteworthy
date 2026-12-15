const assert = require("node:assert/strict");
const test = require("node:test");

const { invoke, withFixture } = require("../support/cli");

const LINK = "noteworthy://note/note:a";

test("no command is a usage error", () => {
  const result = invoke([]);
  assert.equal(result.code, 2);
  assert.match(result.stderr, /Usage/);
  assert.equal(result.stdout, "");
});

test("an unknown command is a usage error", () => {
  const result = invoke(["frobnicate"]);
  assert.equal(result.code, 2);
  assert.match(result.stderr, /Unknown command: frobnicate/);
});

test("--version, -v and the version command print the package version", () => {
  const { version } = require("../../package.json");
  for (const argv of [["--version"], ["-v"], ["version"]]) {
    const result = invoke(argv);
    assert.equal(result.code, 0, `${argv.join(" ")} exits clean`);
    assert.equal(result.stdout, `${version}\n`, `${argv.join(" ")} prints the version`);
    assert.equal(result.stderr, "");
  }
});

test("help lists every command and exits clean", () => {
  const result = invoke(["--help"]);
  assert.equal(result.code, 0);
  for (const command of ["read", "list", "search", "export"]) {
    assert.match(result.stdout, new RegExp(`\\b${command}\\b`));
  }
});

test("read accepts a note link and prints the body as markdown", () => {
  withFixture(({ invoke: call }) => {
    const result = call(["read", LINK]);
    assert.equal(result.code, 0);
    assert.match(result.stdout, /^hello world/);
    assert.equal(result.stderr, "");
  });
});

test("read accepts a bare note id", () => {
  withFixture(({ invoke: call }) => {
    const result = call(["read", "note:b"]);
    assert.equal(result.code, 0);
    assert.match(result.stdout, /second body/);
  });
});

test("read --json carries the record", () => {
  withFixture(({ invoke: call }) => {
    const result = call(["read", LINK, "--json"]);
    assert.equal(result.code, 0);
    const record = JSON.parse(result.stdout);
    assert.equal(record._id, "note:a");
    assert.equal(record.title, "Alpha note");
    assert.equal(record.bookId, "book:inbox");
    assert.equal(record.status, "none");
    assert.deepEqual(record.tags, ["tag:one"]);
    assert.equal(record.pinned, false);
    assert.equal(record.createdAt, 1_000);
    assert.equal(record.updatedAt, 3_000);
    assert.match(record.rev, /^\d+-/);
    assert.match(record.body, /hello world/);
  });
});

test("an unknown note exits non-zero and prints nothing on stdout", () => {
  withFixture(({ invoke: call }) => {
    const result = call(["read", "note:missing"]);
    assert.equal(result.code, 1);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /No note note:missing/);
  });
});

test("a malformed link exits non-zero without touching the database", () => {
  const result = invoke(["read", "https://example.com/note:1"]);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /Not a note link/);
});

test("a missing database exits non-zero with the path it tried", () => {
  const result = invoke(["list"], { env: { NOTEWORTHY_DB: "/tmp/does-not-exist/documents.db" } });
  assert.equal(result.code, 1);
  assert.match(result.stderr, /No Noteworthy database at/);
});

test("list prints one line per note and honours the notebook name", () => {
  withFixture(({ invoke: call }) => {
    const all = call(["list"]);
    assert.equal(all.code, 0);
    assert.equal(all.stdout.trimEnd().split("\n").length, 3);

    const work = call(["list", "--book", "Work"]);
    assert.equal(work.code, 0);
    const ids = work.stdout.trimEnd().split("\n").map((line) => line.split("\t")[0]);
    assert.deepEqual(ids, ["note:c", "note:b"]);
  });
});

test("list filters by tag name and status, and rejects an unknown notebook", () => {
  withFixture(({ invoke: call }) => {
    const tagged = call(["list", "--tag", "alpha"]);
    assert.deepEqual(
      tagged.stdout.trimEnd().split("\n").map((line) => line.split("\t")[0]),
      ["note:a"],
    );

    const active = call(["list", "--status", "active"]);
    assert.deepEqual(
      active.stdout.trimEnd().split("\n").map((line) => line.split("\t")[0]),
      ["note:b"],
    );

    // note:c holds the fixture's only `completed` status; this is the one
    // assertion that proves the seeded status is a documented, filterable one.
    const completed = call(["list", "--status", "completed"]);
    assert.deepEqual(
      completed.stdout.trimEnd().split("\n").map((line) => line.split("\t")[0]),
      ["note:c"],
    );

    const unknown = call(["list", "--book", "Ghost"]);
    assert.equal(unknown.code, 2);
    assert.match(unknown.stderr, /No notebook named Ghost/);
  });
});

test("every documented status is accepted and filters by that status", () => {
  withFixture(({ invoke: call }) => {
    const ids = (result) =>
      result.stdout
        .trimEnd()
        .split("\n")
        .filter(Boolean)
        .map((line) => line.split("\t")[0]);
    const expectations = [
      ["none", ["note:a"]],
      ["active", ["note:b"]],
      ["completed", ["note:c"]],
      ["onHold", []],
      ["dropped", []],
    ];
    for (const [status, expected] of expectations) {
      const result = call(["list", "--status", status]);
      assert.equal(result.code, 0, `--status ${status} exits clean`);
      assert.equal(result.stderr, "", `--status ${status} writes no stderr`);
      assert.deepEqual(ids(result), expected, `--status ${status} filters`);
    }
  });
});

test("list --json keeps filtering by status", () => {
  withFixture(({ invoke: call }) => {
    const result = call(["list", "--json", "--status", "active"]);
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.stderr, "");
    assert.deepEqual(
      JSON.parse(result.stdout).map((note) => note._id),
      ["note:b"],
    );
  });
});

test("list --json is an array of the compact record", () => {
  withFixture(({ invoke: call }) => {
    const result = call(["list", "--json"]);
    const records = JSON.parse(result.stdout);
    assert.equal(records.length, 3);
    assert.deepEqual(Object.keys(records[0]).sort(), ["_id", "bookId", "title", "updatedAt"]);
  });
});

test("search prints matches and reports nothing found without failing", () => {
  withFixture(({ invoke: call }) => {
    const hit = call(["search", "HELLO"]);
    assert.equal(hit.code, 0);
    assert.match(hit.stdout, /note:a/);

    const miss = call(["search", "zzz-nothing"]);
    assert.equal(miss.code, 0);
    assert.equal(miss.stdout, "");
  });
});

test("neither read nor list writes to the database", () => {
  withFixture(({ fixture, invoke: call }) => {
    const before = require("node:fs").readFileSync(fixture.file);
    call(["read", LINK]);
    call(["list", "--json"]);
    call(["search", "hello"]);
    const after = require("node:fs").readFileSync(fixture.file);
    assert.deepEqual(after, before);
  });
});

test("search --json is an array of the compact record", () => {
  withFixture(({ invoke: call }) => {
    const result = call(["search", "HELLO", "--json"]);
    assert.equal(result.code, 0);
    const records = JSON.parse(result.stdout);
    assert.equal(Array.isArray(records), true);
    assert.deepEqual(Object.keys(records[0]).sort(), ["_id", "bookId", "title", "updatedAt"]);
  });
});

test("list omits notes in the trash pseudo notebook", () => {
  withFixture(({ fixture, invoke: call }) => {
    const { DocumentStore } = require("../../src/shared/document-store");
    const store = new DocumentStore({ path: fixture.file });
    store.put({ _id: "note:trashed", title: "Gone", body: "gone", bookId: "trash", status: "none", tags: [], updatedAt: 9_000, createdAt: 1 });
    store.db.close();
    assert.equal(JSON.parse(call(["list", "--json"]).stdout).some((n) => n._id === "note:trashed"), false);
  });
});
