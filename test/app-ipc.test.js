const assert = require("node:assert/strict");
const test = require("node:test");

const { registerAppHandlers } = require("../src/app/app.ipc");

function fakeIpcMain() {
  const handlers = new Map();
  return {
    handlers,
    handle(channel, handler) {
      handlers.set(channel, handler);
    },
  };
}

function fakeWindow() {
  return {
    minimized: false,
    reloaded: false,
    closed: false,
    webContents: {
      devtools: false,
      toggleDevTools() {
        this.devtools = true;
      },
    },
    minimize() {
      this.minimized = true;
    },
    reload() {
      this.reloaded = true;
    },
    close() {
      this.closed = true;
    },
  };
}

test("registers app info", () => {
  const ipcMain = fakeIpcMain();
  registerAppHandlers({
    ipcMain,
    appVersion: "1.2.3",
    windowFromEvent: () => fakeWindow(),
  });

  assert.deepEqual(ipcMain.handlers.get("app:info")(), {
    name: "Noteworthy",
    version: "1.2.3",
  });
});

test("window commands reach the sender window and reject unknown commands", () => {
  const ipcMain = fakeIpcMain();
  const window = fakeWindow();
  registerAppHandlers({
    ipcMain,
    appVersion: "1.2.3",
    windowFromEvent: () => window,
  });
  const run = ipcMain.handlers.get("app:window-command");

  assert.equal(run({}, "minimize"), true);
  assert.equal(run({}, "reload"), true);
  assert.equal(run({}, "toggle-devtools"), true);
  assert.equal(run({}, "close"), true);
  assert.equal(run({}, "launch-missiles"), false);

  assert.equal(window.minimized, true);
  assert.equal(window.reloaded, true);
  assert.equal(window.webContents.devtools, true);
  assert.equal(window.closed, true);
});

test("a missing window makes window commands a no-op", () => {
  const ipcMain = fakeIpcMain();
  registerAppHandlers({
    ipcMain,
    appVersion: "1.2.3",
    windowFromEvent: () => undefined,
  });

  assert.equal(ipcMain.handlers.get("app:window-command")({}, "minimize"), false);
});

test("shows a context menu for the sender window and returns the chosen action", async () => {
  const ipcMain = fakeIpcMain();
  const window = fakeWindow();
  const shown = [];
  registerAppHandlers({
    ipcMain,
    windowFromEvent: () => window,
    contextMenu: {
      show(payload) {
        shown.push(payload);
        return Promise.resolve("duplicate-note");
      },
    },
  });

  const items = [{ id: "duplicate-note", label: "Duplicate Note" }];
  const chosen = await ipcMain.handlers.get("app:context-menu")({}, { items });

  assert.equal(chosen, "duplicate-note");
  assert.equal(shown.length, 1);
  assert.equal(shown[0].window, window);
  assert.deepEqual(shown[0].items, items);
});

test("a context menu without a window or an adapter resolves null", async () => {
  const noWindow = fakeIpcMain();
  registerAppHandlers({
    ipcMain: noWindow,
    windowFromEvent: () => undefined,
    contextMenu: { show: () => Promise.resolve("never") },
  });
  assert.equal(
    await noWindow.handlers.get("app:context-menu")({}, { items: [{ id: "a", label: "A" }] }),
    null,
  );

  const noAdapter = fakeIpcMain();
  registerAppHandlers({ ipcMain: noAdapter, windowFromEvent: () => fakeWindow() });
  assert.equal(await noAdapter.handlers.get("app:context-menu")({}, { items: [] }), null);
});

test("copy text writes the clipboard through the injected adapter", async () => {
  const ipcMain = fakeIpcMain();
  const copied = [];
  registerAppHandlers({ ipcMain, clipboard: { writeText: (text) => copied.push(text) } });

  const result = await ipcMain.handlers.get("app:copy-text")({}, "noteworthy://note/note:x");

  assert.equal(result, true);
  assert.deepEqual(copied, ["noteworthy://note/note:x"]);
});

test("copy text without a clipboard reports failure instead of throwing", async () => {
  const ipcMain = fakeIpcMain();
  registerAppHandlers({ ipcMain });

  assert.equal(await ipcMain.handlers.get("app:copy-text")({}, "anything"), false);
});

test("copy text refuses a payload that is not a non-empty string", async () => {
  const ipcMain = fakeIpcMain();
  const copied = [];
  registerAppHandlers({ ipcMain, clipboard: { writeText: (text) => copied.push(text) } });
  const copy = ipcMain.handlers.get("app:copy-text");

  for (const payload of [undefined, null, "", 42, {}]) {
    assert.equal(await copy({}, payload), false, `refused: ${String(payload)}`);
  }
  assert.deepEqual(copied, []);
});
