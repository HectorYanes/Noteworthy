const assert = require("node:assert/strict");
const test = require("node:test");

const {
  SETTINGS_KEYS,
  applySettings,
  normalize,
  readSettings,
  writeSettings,
} = require("../../src/settings/settings.model");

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

const DEFAULTS = {
  editorFontSize: 13,
  previewFontSize: 14.5,
  lineWrapping: true,
  limitWidth: false,
  reduceMotion: false,
  reduceMotionExplicit: false,
};

test("falls back to defaults when nothing is stored", () => {
  assert.deepEqual(readSettings(storage()), DEFAULTS);
  assert.deepEqual(readSettings(undefined), DEFAULTS);
});

test("clamps sizes into range and rejects corrupt values", () => {
  assert.equal(readSettings(storage({ [SETTINGS_KEYS.editorFontSize]: "999" })).editorFontSize, 22);
  assert.equal(readSettings(storage({ [SETTINGS_KEYS.editorFontSize]: "1" })).editorFontSize, 11);
  assert.equal(readSettings(storage({ [SETTINGS_KEYS.editorFontSize]: "abc" })).editorFontSize, 13);
  assert.equal(readSettings(storage({ [SETTINGS_KEYS.previewFontSize]: "30" })).previewFontSize, 24);
  assert.equal(readSettings(storage({ [SETTINGS_KEYS.previewFontSize]: "8" })).previewFontSize, 12);
  assert.equal(readSettings(storage({ [SETTINGS_KEYS.previewFontSize]: "" })).previewFontSize, 14.5);
  assert.equal(readSettings(storage({ [SETTINGS_KEYS.previewFontSize]: "16.5" })).previewFontSize, 16.5);
});

test("reads a toggle only from on and off", () => {
  assert.equal(readSettings(storage({ [SETTINGS_KEYS.lineWrapping]: "off" })).lineWrapping, false);
  assert.equal(readSettings(storage({ [SETTINGS_KEYS.lineWrapping]: "on" })).lineWrapping, true);
  assert.equal(readSettings(storage({ [SETTINGS_KEYS.lineWrapping]: "maybe" })).lineWrapping, true);
  assert.equal(readSettings(storage({ [SETTINGS_KEYS.limitWidth]: "on" })).limitWidth, true);
  assert.equal(readSettings(storage({ [SETTINGS_KEYS.limitWidth]: "off" })).limitWidth, false);
});

test("follows the system motion preference until one is stored", () => {
  assert.equal(readSettings(storage(), { systemReducedMotion: true }).reduceMotion, true);
  assert.equal(readSettings(storage(), { systemReducedMotion: true }).reduceMotionExplicit, false);

  const forcedOff = readSettings(
    storage({ [SETTINGS_KEYS.reduceMotion]: "off" }),
    { systemReducedMotion: true },
  );
  assert.equal(forcedOff.reduceMotion, false);
  assert.equal(forcedOff.reduceMotionExplicit, true);

  assert.equal(
    readSettings(storage({ [SETTINGS_KEYS.reduceMotion]: "on" }), { systemReducedMotion: false })
      .reduceMotion,
    true,
  );
  assert.equal(
    readSettings(storage({ [SETTINGS_KEYS.reduceMotion]: "system" }), { systemReducedMotion: true })
      .reduceMotionExplicit,
    false,
  );
});

test("writes every setting as text and reports a refused storage", () => {
  const store = storage();
  const settings = normalize(
    { editorFontSize: "16", lineWrapping: "off", limitWidth: "on", reduceMotion: "off" },
    { systemReducedMotion: true },
  );
  assert.equal(writeSettings(store, settings), true);
  assert.deepEqual(store.entries(), {
    [SETTINGS_KEYS.editorFontSize]: "16",
    [SETTINGS_KEYS.previewFontSize]: "14.5",
    [SETTINGS_KEYS.lineWrapping]: "off",
    [SETTINGS_KEYS.limitWidth]: "on",
    [SETTINGS_KEYS.reduceMotion]: "off",
  });
  assert.equal(writeSettings(storage({}, { fail: true }), settings), false);
  assert.equal(writeSettings(undefined, settings), false);
});

test("keeps following the system after writing the system choice", () => {
  const store = storage({ [SETTINGS_KEYS.reduceMotion]: "off" });
  const settings = normalize({ reduceMotion: "system" });
  assert.equal(writeSettings(store, settings), true);
  assert.equal(store.entries()[SETTINGS_KEYS.reduceMotion], "system");
});

test("applies the settings as dataset flags and css variables", () => {
  const values = new Map();
  const root = {
    dataset: {},
    style: { setProperty: (name, value) => values.set(name, value) },
  };
  applySettings(root, {
    editorFontSize: 16,
    previewFontSize: 18,
    lineWrapping: false,
    limitWidth: true,
    reduceMotion: true,
  });

  assert.equal(root.dataset.lineWrapping, "off");
  assert.equal(root.dataset.limitWidth, "on");
  assert.equal(root.dataset.reduceMotion, "true");
  assert.equal(values.get("--editor-font-size"), "16px");
  assert.equal(values.get("--preview-font-size"), "18px");
});
