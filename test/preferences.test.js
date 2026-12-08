const assert = require("node:assert/strict");
const test = require("node:test");

const { readPreference, writePreference } = require("../src/shared/preferences");

function storage(initial = {}, { fail = false } = {}) {
  const entries = new Map(Object.entries(initial));
  return {
    getItem(key) {
      if (fail) {
        throw new Error("storage blocked");
      }
      return entries.has(key) ? entries.get(key) : null;
    },
    setItem(key, value) {
      if (fail) {
        throw new Error("storage blocked");
      }
      entries.set(key, value);
    },
    entries: () => Object.fromEntries(entries),
  };
}

test("reads the current preference when present", () => {
  const store = storage({ "noteworthy-theme": "dark", "myinkdrop-theme": "light" });
  assert.equal(readPreference(store, "noteworthy-theme", "myinkdrop-theme"), "dark");
  assert.equal(store.entries()["myinkdrop-theme"], "light");
});

test("migrates a legacy preference to the current key", () => {
  const store = storage({ "myinkdrop-theme": "dark" });
  assert.equal(readPreference(store, "noteworthy-theme", "myinkdrop-theme"), "dark");
  assert.equal(store.entries()["noteworthy-theme"], "dark");
});

test("returns undefined when neither key exists", () => {
  assert.equal(readPreference(storage(), "noteworthy-theme", "myinkdrop-theme"), undefined);
});

test("survives unavailable storage", () => {
  assert.equal(readPreference(storage({}, { fail: true }), "a", "b"), undefined);
  assert.equal(readPreference(undefined, "a", "b"), undefined);
});

test("writes a preference as text and reports failure instead of throwing", () => {
  const store = storage();
  assert.equal(writePreference(store, "noteworthy-editor-font-size", 13), true);
  assert.equal(store.entries()["noteworthy-editor-font-size"], "13");
  assert.equal(writePreference(storage({}, { fail: true }), "a", "b"), false);
  assert.equal(writePreference(undefined, "a", "b"), false);
});
