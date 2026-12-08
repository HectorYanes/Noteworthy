const assert = require("node:assert/strict");
const test = require("node:test");

const {
  LAYOUTS,
  PANELS,
  STEP,
  STORAGE_KEYS,
  applyLayout,
  clampWidth,
  layoutName,
  readLayout,
  resizeWidth,
  toggleDistractionFree,
  toggleSidebar,
  writeLayout,
  writeWidth,
} = require("../../src/layout/layout.model");

function memoryStorage(initial = {}) {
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

function fakeApp() {
  const properties = new Map();
  return {
    properties,
    dataset: {},
    style: {
      setProperty(name, value) {
        properties.set(name, value);
      },
    },
  };
}

test("names the three layouts from sidebar and distraction flags", () => {
  assert.equal(layoutName({}), LAYOUTS.full);
  assert.equal(layoutName({ sidebarVisible: true }), "full");
  assert.equal(layoutName({ sidebarVisible: false }), "slim");
  assert.equal(layoutName({ sidebarVisible: false, distractionFree: true }), "distraction-free");
  assert.equal(layoutName({ distractionFree: true }), "distraction-free");
});

test("toggling the sidebar always clears distraction-free", () => {
  assert.deepEqual(toggleSidebar({}), { sidebarVisible: false, distractionFree: false });
  assert.deepEqual(toggleSidebar({ sidebarVisible: false }), {
    sidebarVisible: true,
    distractionFree: false,
  });
  assert.deepEqual(toggleSidebar({ sidebarVisible: true, distractionFree: true }), {
    sidebarVisible: false,
    distractionFree: false,
  });
});

test("toggling distraction-free keeps the sidebar preference", () => {
  assert.deepEqual(toggleDistractionFree({ sidebarVisible: false }), {
    sidebarVisible: false,
    distractionFree: true,
  });
  assert.deepEqual(toggleDistractionFree({ distractionFree: true }), {
    sidebarVisible: true,
    distractionFree: false,
  });
});

test("clamps panel widths to their bounds and falls back on garbage", () => {
  assert.equal(clampWidth(undefined, "sidebar"), PANELS.sidebar.fallback);
  assert.equal(clampWidth("nope", "noteList"), PANELS.noteList.fallback);
  assert.equal(clampWidth("100", "sidebar"), PANELS.sidebar.min);
  assert.equal(clampWidth(9999, "sidebar"), PANELS.sidebar.max);
  assert.equal(clampWidth("260.4", "noteList"), 260);
  assert.equal(clampWidth(300, "missing"), undefined);
});

test("resizing steps from the current width and stays in range", () => {
  assert.equal(resizeWidth(248, STEP, "sidebar"), 264);
  assert.equal(resizeWidth(248, -STEP, "sidebar"), 232);
  assert.equal(resizeWidth(PANELS.sidebar.min, -STEP, "sidebar"), PANELS.sidebar.min);
  assert.equal(resizeWidth(PANELS.noteList.max, STEP, "noteList"), PANELS.noteList.max);
  assert.equal(resizeWidth("320", 0, "noteList"), 320);
});

test("reads default layout state from an empty or broken storage", () => {
  const empty = readLayout(memoryStorage());
  assert.deepEqual(empty, {
    sidebarVisible: true,
    distractionFree: false,
    widths: { sidebar: 248, noteList: 320 },
  });

  const broken = readLayout({
    getItem() {
      throw new Error("denied");
    },
  });
  assert.deepEqual(broken.widths, { sidebar: 248, noteList: 320 });
  assert.equal(broken.sidebarVisible, true);
});

test("reads stored layout state and clamps stored widths", () => {
  const storage = memoryStorage({
    [STORAGE_KEYS.sidebarVisible]: "false",
    [STORAGE_KEYS.distractionFree]: "true",
    [STORAGE_KEYS.sidebarWidth]: "999",
    [STORAGE_KEYS.noteListWidth]: "300",
  });

  assert.deepEqual(readLayout(storage), {
    sidebarVisible: false,
    distractionFree: true,
    widths: { sidebar: PANELS.sidebar.max, noteList: 300 },
  });
});

test("writes layout flags and widths back to storage", () => {
  const storage = memoryStorage();

  assert.equal(writeLayout(storage, { sidebarVisible: false, distractionFree: true }), true);
  assert.equal(storage.getItem(STORAGE_KEYS.sidebarVisible), "false");
  assert.equal(storage.getItem(STORAGE_KEYS.distractionFree), "true");

  assert.equal(writeWidth(storage, "sidebar", 9999), true);
  assert.equal(storage.getItem(STORAGE_KEYS.sidebarWidth), String(PANELS.sidebar.max));

  assert.equal(writeWidth(storage, "missing", 100), false);
  assert.equal(writeLayout(undefined, {}), false);

  assert.deepEqual(readLayout(storage).widths, { sidebar: PANELS.sidebar.max, noteList: 320 });
});

test("a failing storage write reports false without throwing", () => {
  const storage = {
    setItem() {
      throw new Error("quota");
    },
  };
  assert.equal(writeLayout(storage, {}), false);
  assert.equal(writeWidth(storage, "sidebar", 300), false);
});

test("applies the layout name and both widths to the app element", () => {
  const app = fakeApp();

  applyLayout(app, {
    layout: LAYOUTS.slim,
    widths: { sidebar: 9999, noteList: 300 },
  });

  assert.equal(app.dataset.layout, "slim");
  assert.equal(app.properties.get("--sidebar-width"), "500px");
  assert.equal(app.properties.get("--note-list-width"), "300px");
});

test("applies fallback widths when none are provided", () => {
  const app = fakeApp();

  applyLayout(app, { layout: LAYOUTS.distractionFree });

  assert.equal(app.dataset.layout, "distraction-free");
  assert.equal(app.properties.get("--sidebar-width"), "248px");
  assert.equal(app.properties.get("--note-list-width"), "320px");

  applyLayout(undefined, {});
});
