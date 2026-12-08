const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const settings = require("../../src/settings/settings.model");
const preferences = require("../../src/shared/preferences");

const BOOT_SOURCE = fs.readFileSync(
  path.join(__dirname, "..", "..", "src", "settings", "settings.boot.js"),
  "utf8",
);

function runBoot({ stored = {}, systemReducedMotion = false, api = settings } = {}) {
  const dataset = {};
  const values = new Map();
  vm.runInNewContext(BOOT_SOURCE, {
    window: {
      noteworthySettings: api,
      matchMedia: () => ({ matches: systemReducedMotion }),
    },
    localStorage: { getItem: (key) => (key in stored ? stored[key] : null) },
    document: {
      documentElement: {
        dataset,
        style: { setProperty: (name, value) => values.set(name, value) },
      },
    },
  });
  return { dataset, values };
}

test("applies defaults before the first paint", () => {
  const { dataset, values } = runBoot();
  assert.equal(dataset.lineWrapping, "on");
  assert.equal(dataset.limitWidth, "off");
  assert.equal(dataset.reduceMotion, "false");
  assert.equal(values.get("--editor-font-size"), "13px");
  assert.equal(values.get("--preview-font-size"), "14.5px");
});

test("restores stored sizes and clamps them", () => {
  const { values } = runBoot({
    stored: {
      "noteworthy-editor-font-size": "18",
      "noteworthy-preview-font-size": "99",
    },
  });
  assert.equal(values.get("--editor-font-size"), "18px");
  assert.equal(values.get("--preview-font-size"), "24px");
});

test("follows the system motion preference and honours an explicit off", () => {
  assert.equal(runBoot({ systemReducedMotion: true }).dataset.reduceMotion, "true");
  assert.equal(
    runBoot({
      systemReducedMotion: true,
      stored: { "noteworthy-reduce-motion": "off" },
    }).dataset.reduceMotion,
    "false",
  );
});

test("survives a missing settings api instead of breaking the page", () => {
  assert.doesNotThrow(() => runBoot({ api: undefined }));
});
