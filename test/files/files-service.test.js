const assert = require("node:assert/strict");
const test = require("node:test");

const { DocumentStore } = require("../../src/shared/document-store");
const { FilesRepository } = require("../../src/files/files.repository");
const { FilesService } = require("../../src/files/files.service");

const PNG = "iVBORw0KGgo=";

function createFilesService() {
  const store = new DocumentStore();
  const files = new FilesRepository({ store });
  return { store, files, service: new FilesService({ files, now: () => 1_000 }) };
}

test("stores an image as a file document and hands back its url", () => {
  const { service } = createFilesService();
  const saved = service.saveImage({ name: "cat.png", contentType: "image/png", data: PNG });

  assert.match(saved.id, /^file:[0-9a-f-]{36}$/);
  assert.equal(saved.url, `noteworthy-file:///${saved.id}`);
  assert.equal(saved.contentType, "image/png");
  assert.equal(saved.contentLength, 8, "base64 length is decoded before it is capped");

  const stored = service.readImage(saved.id);
  assert.equal(stored.contentType, "image/png");
  assert.equal(stored.data, PNG);
});

test("refuses a content type that is not an image", () => {
  const { service } = createFilesService();
  assert.throws(
    () => service.saveImage({ name: "notes.txt", contentType: "text/plain", data: PNG }),
    /image/,
  );
});

test("refuses an empty payload and an empty name", () => {
  const { service } = createFilesService();
  assert.throws(() => service.saveImage({ name: "cat.png", contentType: "image/png", data: "" }), /empty/);
  assert.throws(() => service.saveImage({ name: "", contentType: "image/png", data: PNG }), /name/);
});

test("refuses an image over the ten mebibyte cap", () => {
  const { service } = createFilesService();
  const oversize = "A".repeat(13_981_020);
  assert.throws(
    () => service.saveImage({ name: "huge.png", contentType: "image/png", data: oversize }),
    /10485760/,
  );
});

test("reads nothing for malformed, uppercase, or unknown ids", () => {
  const { service } = createFilesService();
  assert.equal(service.readImage("../../etc/passwd"), null);
  assert.equal(service.readImage("file:8F2C7A1E-4B3D-4C5A-9E6F-1A2B3C4D5E6F"), null);
  assert.equal(service.readImage("note:8f2c7a1e-4b3d-4c5a-9e6f-1a2b3c4d5e6f"), null);
  assert.equal(service.readImage(undefined), null);
  assert.equal(service.readImage("file:8f2c7a1e-4b3d-4c5a-9e6f-1a2b3c4d5e6f"), null);
});
