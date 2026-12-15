const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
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

/**
 * Run the entry point with one of its output pipes already closed, so its first
 * write lands on a pipe with no reader. Closing the read end in the same turn
 * as the spawn is what makes EPIPE deterministic: three small notes fit in the
 * 64 KiB pipe buffer, so `list | head -1` alone can still succeed.
 */
function spawnWithClosedStream(argv, stream, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [BIN, ...argv], {
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const output = { stdout: "", stderr: "" };
    for (const name of ["stdout", "stderr"]) {
      child[name].setEncoding("utf8");
      child[name].on("data", (chunk) => {
        output[name] += chunk;
      });
      // Closing our end can surface a read-side error here; the child's
      // behaviour is what the test asserts.
      child[name].on("error", () => {});
    }
    child.once("error", reject);
    child[stream].destroy();
    child.once("close", (status, signal) => resolve({ status, signal, ...output }));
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

test("a stdout reader that closes the pipe early exits 0 with no stack trace", async () => {
  const fixture = createFixture();
  try {
    const result = await spawnWithClosedStream(["list"], "stdout", { NOTEWORTHY_DB: fixture.file });
    assert.equal(result.status, 0, `expected success, stderr: ${result.stderr}`);
    assert.doesNotMatch(result.stderr, /\n {4}at /);
    assert.equal(result.stderr, "");
    assert.equal(result.stdout, "", "the destroyed stream produced nothing");
  } finally {
    fixture.cleanup();
  }
});

test("a closed stderr pipe keeps the usage error's exit code", async () => {
  const fixture = createFixture();
  try {
    const result = await spawnWithClosedStream(["read"], "stderr", {
      NOTEWORTHY_DB: fixture.file,
    });
    assert.equal(result.status, 2, `expected the usage error's code, stdout: ${result.stdout}`);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "", "the destroyed stream produced nothing");
  } finally {
    fixture.cleanup();
  }
});

test("a closed stdout pipe keeps the export failure on stderr", async () => {
  const fixture = createFixture();
  fixture.store.put({
    _id: "note:broken",
    title: "Broken",
    body: "![gone](noteworthy-file:///file:00000000-0000-4000-8000-000000000000)",
    bookId: "book:inbox",
    status: "none",
    tags: [],
    pinned: false,
    createdAt: 1,
    updatedAt: 1,
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-export-"));
  try {
    const r = await spawnWithClosedStream(["export", "note:broken", "--out", path.join(dir, "out")], "stdout", {
      NOTEWORTHY_DB: fixture.file,
    });
    assert.equal(r.status, 1, "a failed export does not become a success because its pipe closed");
    assert.equal(r.stdout, "", "the destroyed stream produced nothing");
    assert.equal(
      r.stderr,
      "unresolved image reference noteworthy-file:///file:00000000-0000-4000-8000-000000000000: no file record\n",
      "the real message survives and no crash trace follows it",
    );
    assert.equal(fs.existsSync(path.join(dir, "out", "Broken.md")), true, "the markdown is still written");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
    fixture.cleanup();
  }
});

test("a closed stderr pipe keeps a runtime failure's exit code", async () => {
  const fixture = createFixture();
  try {
    const r = await spawnWithClosedStream(["read", "note:does-not-exist"], "stderr", {
      NOTEWORTHY_DB: fixture.file,
    });
    assert.equal(r.status, 1, `expected the runtime failure's code, stdout: ${r.stdout}`);
    assert.equal(r.stdout, "");
  } finally {
    fixture.cleanup();
  }
});

test(
  "a stream error other than EPIPE still fails loudly",
  { skip: fs.existsSync("/dev/full") ? false : "/dev/full does not exist on this platform" },
  async () => {
    const fd = fs.openSync("/dev/full", "w");
    try {
      const result = await new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [BIN, "--version"], { stdio: ["ignore", fd, "pipe"] });
        let stderr = "";
        child.stderr.setEncoding("utf8");
        child.stderr.on("data", (chunk) => {
          stderr += chunk;
        });
        child.once("error", reject);
        child.once("close", (status, signal) => resolve({ status, signal, stderr }));
      });
      assert.equal(result.signal, null);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /ENOSPC|no space left on device/);
    } finally {
      fs.closeSync(fd);
    }
  },
);
