const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");

const { version } = require("../../package.json");
const { createFixture } = require("../support/cli");

const BIN = path.join(__dirname, "..", "..", "bin", "noteworthy.js");

/** Run the shipped entry point as a real process, argv slicing included. */
function spawnCli(argv, env = {}) {
  return spawnSync(process.execPath, [BIN, ...argv], {
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
}

test("the entry point lists notes from the database file", () => {
  const fixture = createFixture();
  try {
    const result = spawnCli(["list"], { NOTEWORTHY_DB: fixture.file });
    assert.equal(result.status, 0, result.stderr);
    const ids = result.stdout.trimEnd().split("\n").map((line) => line.split("\t")[0]);
    assert.deepEqual(ids, ["note:c", "note:a", "note:b"]);
    assert.equal(result.stderr, "");
  } finally {
    fixture.cleanup();
  }
});

test("a usage error exits 2 with one line on stderr and nothing on stdout", () => {
  const fixture = createFixture();
  try {
    const result = spawnCli(["read"], { NOTEWORTHY_DB: fixture.file });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "read needs a note link or id\n");
  } finally {
    fixture.cleanup();
  }
});

test("a runtime failure exits 1 with the message on stderr", () => {
  const fixture = createFixture();
  try {
    const result = spawnCli(["read", "note:does-not-exist"], { NOTEWORTHY_DB: fixture.file });
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "No note note:does-not-exist\n");
  } finally {
    fixture.cleanup();
  }
});

test("--version through the entry point prints the package version", () => {
  const result = spawnCli(["--version"]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, `${version}\n`);
  assert.equal(result.stderr, "");
});
