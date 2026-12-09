const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const test = require("node:test");

const { readStyles } = require("../support/css");

// sha256 of the single src/app/styles.css this split replaced: 27813 bytes.
const ORIGINAL_SHA256 = "5c4b2efd9cce8db2f4f2e60b508b8200f0acc0221a6e1643934a52ff7f29b14f";

test("the concatenated split is byte-identical to the pre-split styles.css", () => {
  const css = readStyles();
  assert.equal(Buffer.byteLength(css, "utf8"), 27813);
  assert.equal(crypto.createHash("sha256").update(css).digest("hex"), ORIGINAL_SHA256);
});
