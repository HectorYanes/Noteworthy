const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.join(__dirname, "..", "..");
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");
const HTML = read("src", "app", "renderer.html");
const PRELOAD = read("src", "app", "preload.js");
const RENDERER = read("src", "app", "renderer.js");
const NOTES_API = read("src", "notes", "notes.api.js");

test("the revisions dialog exists with a list, a preview and an inert Restore", () => {
  for (const id of [
    "revisions-dialog",
    "revisions-list",
    "revisions-meta",
    "revisions-preview",
    "revisions-close",
    "revisions-restore",
  ]) {
    assert.match(HTML, new RegExp(`id="${id}"`), `the markup declares #${id}`);
  }

  const restore = HTML.match(/<button[^>]*id="revisions-restore"[^>]*>/);
  assert.ok(restore, "#revisions-restore is a button");
  assert.match(restore[0], /\bdisabled\b/, "Restore starts disabled until a snapshot is picked");

  assert.match(HTML, /<script src="\.\.\/notes\/revisions\.view\.js"><\/script>/);
});

test("the revisions channels are bridged and dispatched", () => {
  for (const name of ["listRevisions", "getRevision", "restoreRevision"]) {
    assert.match(PRELOAD, new RegExp(`\\b${name}:`), `the preload bridge exposes ${name}`);
    assert.match(NOTES_API, new RegExp(`\\b${name}\\(`), `notes.api forwards ${name}`);
  }

  assert.match(RENDERER, /views\.revisions = window\.noteworthyRevisionsView\.mount/);
  assert.match(RENDERER, /case "show-revisions":/);
});
