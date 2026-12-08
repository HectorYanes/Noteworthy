const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const model = require("../../src/layout/layout.model");

const SOURCE = fs.readFileSync(
  path.join(__dirname, "..", "..", "src", "layout", "layout.view.js"),
  "utf8",
);

function fakeClassList() {
  const values = new Set();
  return {
    add(name) {
      values.add(name);
    },
    remove(name) {
      values.delete(name);
    },
    contains(name) {
      return values.has(name);
    },
  };
}

function fakeElement() {
  const listeners = new Map();
  return {
    attributes: new Map(),
    listeners,
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    fire(type, event = {}) {
      const handler = listeners.get(type);
      if (!handler) {
        return undefined;
      }
      return handler({ type, preventDefault() {}, ...event });
    },
    setAttribute(name, value) {
      this.attributes.set(name, String(value));
    },
    getAttribute(name) {
      return this.attributes.get(name);
    },
  };
}

function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
  };
}

function createScope(initial = {}) {
  const properties = new Map();
  const documentElement = {
    dataset: {},
    classList: fakeClassList(),
    style: {
      setProperty(name, value) {
        properties.set(name, value);
      },
    },
  };
  const elements = {
    sidebarResizer: fakeElement(),
    noteListResizer: fakeElement(),
  };
  const storage = fakeStorage(initial);
  const window = {
    document: { documentElement },
    localStorage: storage,
    noteworthyLayoutModel: model,
  };

  const context = vm.createContext({ window, document: window.document });
  vm.runInContext(SOURCE, context);

  return {
    documentElement,
    elements,
    properties,
    storage,
    view: window.noteworthyLayoutView,
  };
}

function mount(initial) {
  const scope = createScope(initial);
  const view = scope.view.mount({ elements: scope.elements });
  return { ...scope, view };
}

test("mount applies the stored layout and widths", () => {
  const scope = mount({
    [model.STORAGE_KEYS.sidebarVisible]: "false",
    [model.STORAGE_KEYS.sidebarWidth]: "300",
    [model.STORAGE_KEYS.noteListWidth]: "280",
  });

  assert.equal(scope.documentElement.dataset.layout, "slim");
  assert.equal(scope.properties.get("--sidebar-width"), "300px");
  assert.equal(scope.properties.get("--note-list-width"), "280px");
  assert.equal(scope.elements.sidebarResizer.getAttribute("aria-valuenow"), "300");
});

test("toggling the sidebar persists the layout and clears distraction-free", () => {
  const scope = mount({ [model.STORAGE_KEYS.distractionFree]: "true" });

  assert.equal(scope.view.state().layout, "distraction-free");
  assert.equal(scope.view.toggleSidebar(), "slim");
  assert.equal(scope.documentElement.dataset.layout, "slim");
  assert.equal(scope.storage.getItem(model.STORAGE_KEYS.sidebarVisible), "false");
  assert.equal(scope.storage.getItem(model.STORAGE_KEYS.distractionFree), "false");

  assert.equal(scope.view.toggleSidebar(), "full");
  assert.equal(scope.storage.getItem(model.STORAGE_KEYS.sidebarVisible), "true");
});

test("toggling distraction-free keeps the sidebar preference", () => {
  const scope = mount({ [model.STORAGE_KEYS.sidebarVisible]: "false" });

  assert.equal(scope.view.toggleDistractionFree(), "distraction-free");
  assert.equal(scope.storage.getItem(model.STORAGE_KEYS.distractionFree), "true");
  assert.equal(scope.storage.getItem(model.STORAGE_KEYS.sidebarVisible), "false");

  assert.equal(scope.view.toggleDistractionFree(), "slim");
  assert.equal(scope.storage.getItem(model.STORAGE_KEYS.distractionFree), "false");
});

test("dragging the sidebar handle resizes live and persists on release", () => {
  const scope = mount();
  const handle = scope.elements.sidebarResizer;

  handle.fire("pointerdown", { button: 0, clientX: 400, pointerId: 7 });
  assert.equal(scope.documentElement.classList.contains("resizing"), true);

  handle.fire("pointermove", { clientX: 430 });
  assert.equal(scope.properties.get("--sidebar-width"), "278px");
  assert.equal(scope.elements.sidebarResizer.getAttribute("aria-valuenow"), "278");
  assert.equal(scope.storage.getItem(model.STORAGE_KEYS.sidebarWidth), null);

  handle.fire("pointerup", { pointerId: 7 });
  assert.equal(scope.documentElement.classList.contains("resizing"), false);
  assert.equal(scope.storage.getItem(model.STORAGE_KEYS.sidebarWidth), "278");
});

test("dragging clamps to the panel bounds", () => {
  const scope = mount();

  scope.elements.noteListResizer.fire("pointerdown", { button: 0, clientX: 0, pointerId: 1 });
  scope.elements.noteListResizer.fire("pointermove", { clientX: -9999 });
  assert.equal(scope.properties.get("--note-list-width"), "220px");

  scope.elements.noteListResizer.fire("pointermove", { clientX: 9999 });
  assert.equal(scope.properties.get("--note-list-width"), "500px");
  scope.elements.noteListResizer.fire("pointerup", { pointerId: 1 });
});

test("keyboard resizing steps and jumps to the bounds", () => {
  const scope = mount();
  const handle = scope.elements.sidebarResizer;

  handle.fire("keydown", { key: "ArrowLeft" });
  assert.equal(handle.getAttribute("aria-valuenow"), "232");
  assert.equal(scope.storage.getItem(model.STORAGE_KEYS.sidebarWidth), "232");

  handle.fire("keydown", { key: "ArrowRight" });
  handle.fire("keydown", { key: "ArrowRight" });
  assert.equal(handle.getAttribute("aria-valuenow"), "264");

  handle.fire("keydown", { key: "Home" });
  assert.equal(handle.getAttribute("aria-valuenow"), String(model.PANELS.sidebar.min));

  handle.fire("keydown", { key: "End" });
  assert.equal(handle.getAttribute("aria-valuenow"), String(model.PANELS.sidebar.max));

  handle.fire("keydown", { key: "Enter" });
  assert.equal(handle.getAttribute("aria-valuenow"), String(model.PANELS.sidebar.max));
});
