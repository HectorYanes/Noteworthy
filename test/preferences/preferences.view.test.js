const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const PAGE_SOURCE = fs.readFileSync(
  path.join(__dirname, "..", "..", "src", "preferences", "preferences.view.js"),
  "utf8",
);

function fakeElement() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    fire(type) {
      listeners.get(type)?.({ type });
    },
  };
}

function createScope() {
  const calls = [];
  const documentListeners = new Map();
  const elements = new Map();
  const bySelector = new Map();

  const element = (key) => {
    if (!elements.has(key)) {
      elements.set(key, fakeElement());
    }
    return elements.get(key);
  };

  const document = {
    documentElement: { dataset: { themeMode: "dark" } },
    querySelector: () => fakeElement(),
    querySelectorAll: (selector) => bySelector.get(selector) ?? [],
    getElementById: (id) => element(id),
    addEventListener(type, handler) {
      documentListeners.set(type, handler);
    },
  };

  const scope = {
    console,
    document,
    localStorage: {
      values: new Map(),
      getItem(key) {
        return this.values.has(key) ? this.values.get(key) : null;
      },
      setItem(key, value) {
        this.values.set(key, value);
      },
    },
    matchMedia: () => ({ matches: false }),
    noteworthySettings: { readSettings() {}, writeSettings() {}, applySettings() {} },
    noteworthyTheme: {
      normalizeThemeMode: (mode) => (["system", "light", "dark"].includes(mode) ? mode : "system"),
      applyTheme: (root, mode) => {
        calls.push(["applyTheme", mode]);
        root.documentElement.dataset.themeMode = mode;
        return mode;
      },
    },
    noteworthyPreferences: {
      writePreference: (storage, key, value) => calls.push(["writePreference", key, value]),
    },
    noteworthySettingsView: {
      mount: () => ({
        open: () => calls.push(["view.open"]),
        showSection: (name) => calls.push(["view.showSection", name]),
      }),
    },
    noteworthy: {
      notifyPreferencesChanged: () => calls.push(["notify"]),
      closePreferences: () => calls.push(["close"]),
    },
  };
  scope.window = scope;

  bySelector.set(".preferences-section", [
    { dataset: { section: "general" } },
    { dataset: { section: "editing" } },
  ]);
  bySelector.set(".preferences-pane", [{ dataset: { section: "general" } }]);
  bySelector.set('input[name="settings-theme"]', [
    { value: "system" },
    { value: "light" },
    { value: "dark" },
  ]);

  return { calls, documentListeners, elements, scope };
}

function runPage() {
  const harness = createScope();
  vm.createContext(harness.scope);
  vm.runInContext(PAGE_SOURCE, harness.scope, { filename: "preferences.view.js" });
  return harness;
}

test("the page fills the form and focuses the first section on load", () => {
  const { calls } = runPage();
  assert.deepEqual(calls, [["view.open"]]);
});

test("a change notifies the main window after the view handled it", () => {
  const { calls, documentListeners } = runPage();
  documentListeners.get("change")();
  assert.deepEqual(calls.at(-1), ["notify"]);
});

test("restore defaults notifies too", () => {
  const { calls, elements } = runPage();
  elements.get("settings-reset").fire("click");
  assert.deepEqual(calls.at(-1), ["notify"]);
});

test("close asks the main process to close the window", () => {
  const { calls, elements } = runPage();
  elements.get("settings-close").fire("click");
  assert.deepEqual(calls.at(-1), ["close"]);
});
