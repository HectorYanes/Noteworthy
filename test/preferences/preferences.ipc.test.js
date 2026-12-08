const assert = require("node:assert/strict");
const test = require("node:test");

const { registerPreferencesHandlers } = require("../../src/preferences/preferences.ipc");

function fakeIpcMain() {
  const handlers = new Map();
  return {
    handlers,
    handle(channel, handler) {
      handlers.set(channel, handler);
    },
  };
}

function fakeWindow({ destroyed = false } = {}) {
  return {
    destroyed,
    sent: [],
    isDestroyed() {
      return this.destroyed;
    },
    webContents: {
      send(channel) {
        this.owner.sent.push(channel);
      },
    },
  };
}

function trackedWindow(options) {
  const window = fakeWindow(options);
  window.webContents.owner = window;
  return window;
}

test("opening and closing delegate to the preferences controller", () => {
  const ipcMain = fakeIpcMain();
  const calls = [];
  const preferences = {
    open: () => calls.push("open") && true,
    close: () => calls.push("close"),
  };
  registerPreferencesHandlers({ ipcMain, preferences });

  assert.equal(ipcMain.handlers.get("preferences:open")(), true);
  assert.equal(ipcMain.handlers.get("preferences:close")(), true);
  assert.deepEqual(calls, ["open", "close"]);
});

test("a change is broadcast to every other live window", () => {
  const ipcMain = fakeIpcMain();
  const sender = trackedWindow();
  const main = trackedWindow();
  const destroyed = trackedWindow({ destroyed: true });

  registerPreferencesHandlers({
    ipcMain,
    preferences: { open() {}, close() {} },
    allWindows: () => [sender, main, destroyed],
    windowFromEvent: () => sender,
  });

  ipcMain.handlers.get("preferences:changed")({});

  assert.deepEqual(sender.sent, []);
  assert.deepEqual(main.sent, ["preferences:changed"]);
  assert.deepEqual(destroyed.sent, []);
});

test("a change with no known sender reaches every live window", () => {
  const ipcMain = fakeIpcMain();
  const main = trackedWindow();

  registerPreferencesHandlers({
    ipcMain,
    preferences: { open() {}, close() {} },
    allWindows: () => [main],
  });

  ipcMain.handlers.get("preferences:changed")({});
  assert.deepEqual(main.sent, ["preferences:changed"]);
});
