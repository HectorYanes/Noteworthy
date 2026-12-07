const assert = require("node:assert/strict");
const test = require("node:test");

const { FILE_SCHEME, fileIdFromUrl, fileUrl } = require("../../src/files/file-url");

const ID = "file:8f2c7a1e-4b3d-4c5a-9e6f-1a2b3c4d5e6f";

test("round-trips a stored file id through its url", () => {
  assert.equal(FILE_SCHEME, "noteworthy-file");
  assert.equal(fileUrl(ID), `noteworthy-file:///${ID}`);
  assert.equal(fileIdFromUrl(fileUrl(ID)), ID);
});

test("rejects urls that do not belong to the attachment scheme", () => {
  assert.equal(fileIdFromUrl("https://example.com/cat.png"), null);
  assert.equal(fileIdFromUrl("file:///etc/passwd"), null);
  assert.equal(fileIdFromUrl("data:image/png;base64,AAAA"), null);
  assert.equal(fileIdFromUrl("noteworthy-file:///note:8f2c7a1e-4b3d-4c5a-9e6f-1a2b3c4d5e6f"), null);
  assert.equal(fileIdFromUrl(""), null);
  assert.equal(fileIdFromUrl(undefined), null);
  assert.equal(fileIdFromUrl(null), null);
});

test("rejects malformed, uppercase, and traversal-shaped ids", () => {
  assert.equal(fileIdFromUrl("noteworthy-file:///file:not-a-uuid"), null);
  assert.equal(fileIdFromUrl("noteworthy-file:///file:8F2C7A1E-4B3D-4C5A-9E6F-1A2B3C4D5E6F"), null);
  assert.equal(fileIdFromUrl("noteworthy-file:///../../etc/passwd"), null);
  assert.equal(fileIdFromUrl("noteworthy-file:///"), null);
});
