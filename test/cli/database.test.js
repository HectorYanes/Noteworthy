const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { resolveDatabasePath, openNotesDatabase } = require("../../src/cli/database");
const { openDatabase } = require("../../src/shared/db");

test("the environment variable wins over every platform default", () => {
  assert.equal(
    resolveDatabasePath({
      platform: "linux",
      env: { NOTEWORTHY_DB: "/tmp/custom.db", XDG_CONFIG_HOME: "/tmp/xdg" },
      home: "/home/user",
    }),
    path.resolve("/tmp/custom.db"),
  );
});

test("linux uses the XDG config directory and falls back to ~/.config", () => {
  assert.equal(
    resolveDatabasePath({ platform: "linux", env: { XDG_CONFIG_HOME: "/x/cfg" }, home: "/home/u" }),
    "/x/cfg/noteworthy/documents.db",
  );
  assert.equal(
    resolveDatabasePath({ platform: "linux", env: {}, home: "/home/u" }),
    "/home/u/.config/noteworthy/documents.db",
  );
});

test("macOS uses Application Support", () => {
  assert.equal(
    resolveDatabasePath({ platform: "darwin", env: {}, home: "/Users/u" }),
    "/Users/u/Library/Application Support/noteworthy/documents.db",
  );
});

test("windows uses APPDATA, with a roaming fallback", () => {
  assert.equal(
    resolveDatabasePath({ platform: "win32", env: { APPDATA: "C:\\Users\\u\\AppData\\Roaming" }, home: "C:\\Users\\u" }),
    path.join("C:\\Users\\u\\AppData\\Roaming", "noteworthy", "documents.db"),
  );
  assert.equal(
    resolveDatabasePath({ platform: "win32", env: {}, home: "C:\\Users\\u" }),
    path.join("C:\\Users\\u", "AppData", "Roaming", "noteworthy", "documents.db"),
  );
});

test("a missing database fails clearly and creates nothing", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-cli-missing-"));
  const file = path.join(dir, "nested", "documents.db");
  try {
    assert.throws(() => openNotesDatabase({ path: file }), /No Noteworthy database at .*documents\.db/);
    assert.equal(fs.existsSync(path.join(dir, "nested")), false, "no directory is created");
    assert.equal(fs.existsSync(file), false, "no database is created");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a read-only connection never writes through the schema", () => {
  const { createFixture } = require("../support/cli");
  const fixture = createFixture({ seed: false });
  try {
    const before = fs.readFileSync(fixture.file);
    const db = openNotesDatabase({ path: fixture.file });
    assert.throws(
      () => db.exec("CREATE TABLE should_not_exist (id TEXT)"),
      /read-?only|attempt to write/i,
      "a write through the connection is refused",
    );
    db.close();
    const after = fs.readFileSync(fixture.file);
    assert.deepEqual(after, before, "opening the database leaves the bytes untouched");
  } finally {
    fixture.cleanup();
  }
});

test("a read-only open of a missing path creates neither the file nor its directory", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-cli-ro-"));
  const file = path.join(dir, "nested", "documents.db");
  try {
    assert.throws(() => openDatabase(file, { readOnly: true }));
    assert.equal(fs.existsSync(path.join(dir, "nested")), false);
    assert.equal(fs.existsSync(file), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
