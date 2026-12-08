const assert = require("node:assert/strict");
const test = require("node:test");

const { DocumentStore } = require("../../src/shared/document-store");
const { FilesRepository } = require("../../src/files/files.repository");
const { FilesService } = require("../../src/files/files.service");
const {
  FILE_SCHEME_PRIVILEGES,
  registerFileProtocol,
} = require("../../src/files/files.adapter");

const PNG = "iVBORw0KGgo=";

function createProtocol() {
  const store = new DocumentStore();
  const files = new FilesRepository({ store });
  const service = new FilesService({ files, now: () => 1_000 });
  const protocol = { handled: null, handle(scheme, handler) { this.handled = { scheme, handler }; } };
  registerFileProtocol({ protocol, files: service });
  return { protocol, service };
}

test("registers the attachment scheme with the injected protocol", () => {
  const { protocol } = createProtocol();
  assert.equal(protocol.handled.scheme, "noteworthy-file");
  assert.equal(typeof protocol.handled.handler, "function");
});

test("serves stored image bytes with their content type", async () => {
  const { protocol, service } = createProtocol();
  const saved = service.saveImage({ name: "cat.png", contentType: "image/png", data: PNG });

  const response = await protocol.handled.handler({ url: saved.url });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "image/png");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.deepEqual(bytes, Buffer.from(PNG, "base64"));
});

test("answers not found for malformed, uppercase, foreign, and unknown ids", async () => {
  const { protocol, service } = createProtocol();
  service.saveImage({ name: "cat.png", contentType: "image/png", data: PNG });
  const handler = protocol.handled.handler;

  for (const url of [
    "noteworthy-file:///../../etc/passwd",
    "noteworthy-file:///file:8F2C7A1E-4B3D-4C5A-9E6F-1A2B3C4D5E6F",
    "noteworthy-file:///note:8f2c7a1e-4b3d-4c5a-9e6f-1a2b3c4d5e6f",
    "noteworthy-file:///file:8f2c7a1e-4b3d-4c5a-9e6f-1a2b3c4d5e6f",
    "https://example.com/cat.png",
  ]) {
    const response = await handler({ url });
    assert.equal(response.status, 404, url);
  }
});

test("answers not found with the same protective headers", async () => {
  const { protocol } = createProtocol();
  const response = await protocol.handled.handler({ url: "noteworthy-file:///nope" });
  assert.equal(response.status, 404);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
});

test("registers the scheme with the privileges an image load needs", () => {
  assert.equal(FILE_SCHEME_PRIVILEGES.secure, true);
  assert.equal(FILE_SCHEME_PRIVILEGES.supportFetchAPI, true);
  assert.equal(FILE_SCHEME_PRIVILEGES.stream, true);
});

test("never marks the scheme standard, because that parse eats the file id", async () => {
  // Measured in Electron 44: with `standard`, Chromium parses
  // `noteworthy-file:///file:<uuid>` as host `file` and path `/`, so the id
  // never reaches the handler and every image renders as literal text.
  assert.notEqual(FILE_SCHEME_PRIVILEGES.standard, true);

  const { protocol, service } = createProtocol();
  const saved = service.saveImage({ name: "cat.png", contentType: "image/png", data: PNG });
  const response = await protocol.handled.handler({ url: saved.url });
  assert.equal(response.status, 200);
});
