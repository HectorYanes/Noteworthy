const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { run } = require("../../src/cli/main");
const { DocumentStore } = require("../../src/shared/document-store");

const NOTE_IMAGE = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

/**
 * A temporary database with three notes, two notebooks, one tag and one image.
 * The caller owns cleanup.
 */
function createFixture({ seed = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "noteworthy-cli-"));
  const file = path.join(dir, "documents.db");
  const store = new DocumentStore({ path: file });

  if (seed) {
    store.put({ _id: "book:inbox", name: "Inbox", createdAt: 1 });
    store.put({ _id: "book:work", name: "Work", createdAt: 2 });
    store.put({ _id: "tag:one", name: "alpha", color: "blue", createdAt: 3 });
    store.put({
      _id: "note:a",
      title: "Alpha note",
      body: "hello world\n\n![tiny](noteworthy-file:///file:7c1e2f30-6a0e-4d3e-9a2b-0d5c1f8e7a11)",
      bookId: "book:inbox",
      status: "none",
      tags: ["tag:one"],
      pinned: false,
      createdAt: 1_000,
      updatedAt: 3_000,
    });
    store.put({
      _id: "note:b",
      title: "Beta note",
      body: "second body",
      bookId: "book:work",
      status: "active",
      tags: [],
      pinned: false,
      createdAt: 1_000,
      updatedAt: 2_000,
    });
    store.put({
      _id: "note:c",
      title: "Gamma",
      body: "nothing here",
      bookId: "book:work",
      status: "completed",
      tags: [],
      pinned: true,
      createdAt: 1_000,
      updatedAt: 1_000,
    });
    store.put({
      _id: "file:7c1e2f30-6a0e-4d3e-9a2b-0d5c1f8e7a11",
      name: "tiny.png",
      createdAt: 1,
      contentType: "image/png",
      contentLength: 68,
      publicIn: [],
      _attachments: { index: { content_type: "image/png", data: NOTE_IMAGE } },
    });
  }

  return {
    dir,
    file,
    store,
    cleanup() {
      try {
        store.db.close();
      } catch {}
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

function capture() {
  const out = [];
  const err = [];
  return {
    io: {
      stdout: { write: (chunk) => out.push(String(chunk)) },
      stderr: { write: (chunk) => err.push(String(chunk)) },
    },
    stdout: () => out.join(""),
    stderr: () => err.join(""),
  };
}

/**
 * Run the CLI in process with captured output. `options` is forwarded to
 * `run`, so a caller can inject `env`, `home` or `platform`.
 */
function invoke(argv, options = {}) {
  const out = capture();
  const code = run(argv, { io: out.io, ...options });
  return { code, stdout: out.stdout(), stderr: out.stderr() };
}

/**
 * Run `assertions` against a fresh fixture. The callback receives the fixture
 * and an `invoke` already pointed at that fixture's database.
 */
function withFixture(assertions) {
  const fixture = createFixture();
  const env = { NOTEWORTHY_DB: fixture.file };
  try {
    assertions({ fixture, invoke: (argv, options) => invoke(argv, { env, ...options }) });
  } finally {
    fixture.cleanup();
  }
}

/** Run the CLI against an existing fixture's database. */
function exportTo(fixture, argv) {
  return invoke(argv, { env: { NOTEWORTHY_DB: fixture.file } });
}

module.exports = { createFixture, exportTo, invoke, withFixture, NOTE_IMAGE };
