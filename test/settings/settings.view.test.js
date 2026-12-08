const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const settings = require("../../src/settings/settings.model");

const VIEW_SOURCE = fs.readFileSync(
  path.join(__dirname, "..", "..", "src", "settings", "settings.view.js"),
  "utf8",
);

function storage(initial = {}) {
  const entries = new Map(Object.entries(initial));
  return {
    getItem: (key) => (entries.has(key) ? entries.get(key) : null),
    setItem: (key, value) => entries.set(key, value),
    entries: () => Object.fromEntries(entries),
  };
}

function fakeElement(props = {}) {
  const listeners = new Map();
  return {
    ...props,
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    focus() {
      this.focused = true;
    },
    fire(type) {
      listeners.get(type)?.({ type });
    },
  };
}

function createHarness({ stored = {}, systemReducedMotion = false } = {}) {
  const values = new Map();
  const motionListeners = [];
  const media = {
    matches: systemReducedMotion,
    addEventListener: (type, handler) => motionListeners.push(handler),
  };

  const elements = {
    settingsDialog: {
      open: false,
      showModal() {
        this.open = true;
      },
      close() {
        this.open = false;
      },
    },
    settingsEditorFontSize: fakeElement({ value: "" }),
    settingsPreviewFontSize: fakeElement({ value: "" }),
    settingsLineWrapping: fakeElement({ checked: false }),
    settingsLimitWidth: fakeElement({ checked: false }),
    settingsReduceMotion: fakeElement({ value: "system" }),
    settingsReset: fakeElement(),
    settingsClose: fakeElement(),
  };

  const localStorage = storage(stored);
  const sandbox = {
    console,
    localStorage,
    noteworthySettings: settings,
    document: {
      documentElement: {
        dataset: {},
        style: { setProperty: (name, value) => values.set(name, value) },
      },
    },
    matchMedia: () => media,
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(VIEW_SOURCE, sandbox, { filename: "settings.view.js" });

  const view = sandbox.noteworthySettingsView.mount({ elements });
  return { elements, localStorage, media, motionListeners, values, view, sandbox };
}

test("applies stored settings on mount without writing them back", () => {
  const harness = createHarness({
    stored: {
      "noteworthy-editor-font-size": "17",
      "noteworthy-editor-line-wrapping": "off",
    },
  });

  assert.equal(harness.values.get("--editor-font-size"), "17px");
  assert.equal(harness.sandbox.document.documentElement.dataset.lineWrapping, "off");
  assert.deepEqual(Object.keys(harness.localStorage.entries()).sort(), [
    "noteworthy-editor-font-size",
    "noteworthy-editor-line-wrapping",
  ]);
});

test("open fills the dialog from the current settings", () => {
  const harness = createHarness({
    stored: {
      "noteworthy-preview-font-size": "18",
      "noteworthy-reduce-motion": "off",
    },
  });
  harness.view.open();

  assert.equal(harness.elements.settingsDialog.open, true);
  assert.equal(harness.elements.settingsPreviewFontSize.value, "18");
  assert.equal(harness.elements.settingsReduceMotion.value, "off");
  assert.equal(harness.elements.settingsEditorFontSize.focused, true);
});

test("changing a size clamps it, applies it, and persists it", () => {
  const harness = createHarness();
  harness.view.open();

  harness.elements.settingsEditorFontSize.value = "99";
  harness.elements.settingsEditorFontSize.fire("change");

  assert.equal(harness.values.get("--editor-font-size"), "22px");
  assert.equal(harness.localStorage.entries()["noteworthy-editor-font-size"], "22");
  assert.equal(harness.elements.settingsEditorFontSize.value, "22");
});

test("toggles apply through dataset flags", () => {
  const harness = createHarness();
  harness.view.open();

  harness.elements.settingsLimitWidth.checked = true;
  harness.elements.settingsLimitWidth.fire("change");
  harness.elements.settingsLineWrapping.checked = false;
  harness.elements.settingsLineWrapping.fire("change");

  const dataset = harness.sandbox.document.documentElement.dataset;
  assert.equal(dataset.limitWidth, "on");
  assert.equal(dataset.lineWrapping, "off");
  assert.equal(harness.localStorage.entries()["noteworthy-editor-limit-width"], "on");
});

test("restore defaults persists the defaults and follows the system again", () => {
  const harness = createHarness({
    stored: {
      "noteworthy-editor-font-size": "20",
      "noteworthy-reduce-motion": "off",
    },
    systemReducedMotion: true,
  });
  harness.view.open();
  harness.elements.settingsReset.fire("click");

  assert.equal(harness.values.get("--editor-font-size"), "13px");
  assert.equal(harness.sandbox.document.documentElement.dataset.reduceMotion, "true");
  assert.equal(harness.localStorage.entries()["noteworthy-reduce-motion"], "system");
});

test("follows the system motion preference until an explicit choice is stored", () => {
  const harness = createHarness({ systemReducedMotion: true });
  assert.equal(harness.sandbox.document.documentElement.dataset.reduceMotion, "true");

  harness.media.matches = false;
  for (const listener of harness.motionListeners) {
    listener({ matches: false });
  }
  assert.equal(harness.sandbox.document.documentElement.dataset.reduceMotion, "false");

  harness.view.open();
  harness.elements.settingsReduceMotion.value = "off";
  harness.elements.settingsReduceMotion.fire("change");

  harness.media.matches = true;
  for (const listener of harness.motionListeners) {
    listener({ matches: true });
  }
  assert.equal(harness.sandbox.document.documentElement.dataset.reduceMotion, "false");
});

test("closes the dialog", () => {
  const harness = createHarness();
  harness.view.open();
  harness.elements.settingsClose.fire("click");
  assert.equal(harness.elements.settingsDialog.open, false);
});
