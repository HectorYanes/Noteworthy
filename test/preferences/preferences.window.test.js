const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");

const {
  DEFAULT_BOUNDS,
  MINIMUM_BOUNDS,
  PREFERENCES_TITLE,
  createPreferencesController,
} = require("../../src/preferences/preferences.window");

function fakeBrowserWindowClass() {
  const created = [];

  class FakeBrowserWindow {
    constructor(options) {
      this.options = options;
      this.listeners = new Map();
      this.destroyed = false;
      this.shown = false;
      this.focused = false;
      this.closed = false;
      this.loaded = [];
      created.push(this);
    }

    once(type, handler) {
      this.listeners.set(type, handler);
    }

    on(type, handler) {
      this.listeners.set(type, handler);
    }

    emit(type) {
      this.listeners.get(type)?.();
    }

    isDestroyed() {
      return this.destroyed;
    }

    show() {
      this.shown = true;
    }

    focus() {
      this.focused = true;
    }

    close() {
      this.closed = true;
      this.destroyed = true;
      this.emit("closed");
    }

    loadFile(file) {
      this.loaded.push(file);
    }
  }

  return { FakeBrowserWindow, created };
}

function create() {
  const { FakeBrowserWindow, created } = fakeBrowserWindowClass();
  const controller = createPreferencesController({
    BrowserWindow: FakeBrowserWindow,
    file: "/app/preferences/preferences.html",
    icon: "/app/icon.png",
    preload: "/app/preload.js",
  });
  return { controller, created };
}

test("opens a resizable preferences window hidden until it is ready", () => {
  const { controller, created } = create();

  assert.equal(controller.isOpen(), false);
  assert.equal(controller.open(), true);
  assert.equal(created.length, 1);

  const [window] = created;
  assert.equal(window.options.title, PREFERENCES_TITLE);
  assert.equal(window.options.width, DEFAULT_BOUNDS.width);
  assert.equal(window.options.height, DEFAULT_BOUNDS.height);
  assert.equal(window.options.minWidth, MINIMUM_BOUNDS.width);
  assert.equal(window.options.minHeight, MINIMUM_BOUNDS.height);
  assert.equal(window.options.resizable, true);
  assert.equal(window.options.show, false);
  assert.equal(window.options.webPreferences.contextIsolation, true);
  assert.equal(window.options.webPreferences.nodeIntegration, false);
  assert.equal(window.options.webPreferences.preload, "/app/preload.js");
  assert.deepEqual(window.loaded, ["/app/preferences/preferences.html"]);

  assert.equal(window.shown, false);
  window.emit("ready-to-show");
  assert.equal(window.shown, true);
  assert.equal(controller.isOpen(), true);
});

test("a second open focuses the existing window instead of stacking another", () => {
  const { controller, created } = create();
  controller.open();
  controller.open();

  assert.equal(created.length, 1);
  assert.equal(created[0].focused, true);
});

test("closing forgets the window so the next open creates a fresh one", () => {
  const { controller, created } = create();
  controller.open();
  controller.close();

  assert.equal(created[0].closed, true);
  assert.equal(controller.isOpen(), false);

  controller.open();
  assert.equal(created.length, 2);
});

test("closing an unopened preferences window is harmless", () => {
  const { controller, created } = create();
  assert.doesNotThrow(() => controller.close());
  assert.equal(created.length, 0);
});

test("the default file sits next to the controller", () => {
  const { FakeBrowserWindow, created } = fakeBrowserWindowClass();
  const controller = createPreferencesController({ BrowserWindow: FakeBrowserWindow });
  controller.open();
  assert.equal(
    created[0].loaded[0],
    path.join(__dirname, "..", "..", "src", "preferences", "preferences.html"),
  );
});

test("closing the main window closes the preferences window", () => {
  const { FakeBrowserWindow, created } = fakeBrowserWindowClass();
  const mainListeners = new Map();
  const mainWindow = {
    on(type, handler) {
      mainListeners.set(type, handler);
    },
  };
  const controller = createPreferencesController({
    BrowserWindow: FakeBrowserWindow,
    mainWindow,
    file: "/app/preferences/preferences.html",
  });

  controller.open();
  assert.equal(controller.isOpen(), true);
  mainListeners.get("closed")();
  assert.equal(created[0].closed, true);
  assert.equal(controller.isOpen(), false);
});

test("closing the main window before preferences ever opened is harmless", () => {
  const { FakeBrowserWindow, created } = fakeBrowserWindowClass();
  const mainListeners = new Map();
  createPreferencesController({
    BrowserWindow: FakeBrowserWindow,
    mainWindow: { on: (type, handler) => mainListeners.set(type, handler) },
  });

  assert.doesNotThrow(() => mainListeners.get("closed")());
  assert.equal(created.length, 0);
});
