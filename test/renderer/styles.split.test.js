const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { STYLE_FILES } = require("../support/css");

const ROOT = path.join(__dirname, "..", "..");
const STYLES_DIR = path.join(ROOT, "src", "app", "styles");

// The split was proven lossless once, against the original styles.css. That
// check cannot survive the first new rule, so what stays is the invariant it
// protected: every stylesheet in the directory is linked, and nothing is
// orphaned or loaded twice.
test("every stylesheet in src/app/styles is listed exactly once", () => {
  const onDisk = fs
    .readdirSync(STYLES_DIR)
    .filter((name) => name.endsWith(".css"))
    .map((name) => `src/app/styles/${name}`)
    .sort();

  assert.deepEqual([...STYLE_FILES].sort(), onDisk);
  assert.equal(new Set(STYLE_FILES).size, STYLE_FILES.length, "no stylesheet is listed twice");
});
