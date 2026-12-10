"use strict";

const WINDOW_COMMANDS = new Set(["minimize", "reload", "toggle-devtools", "close"]);

function registerAppHandlers({
  ipcMain,
  appVersion = "0.0.1",
  windowFromEvent,
  contextMenu,
  clipboard,
} = {}) {
  ipcMain.handle("app:info", () => ({ name: "Noteworthy", version: appVersion }));

  ipcMain.handle("app:copy-text", (_event, text) => {
    if (!clipboard || typeof text !== "string" || text.length === 0) {
      return false;
    }
    clipboard.writeText(text);
    return true;
  });

  ipcMain.handle("app:context-menu", async (event, payload) => {
    if (!contextMenu) {
      return null;
    }
    const window = windowFromEvent?.(event);
    if (!window) {
      return null;
    }
    return contextMenu.show({ window, items: payload?.items });
  });

  ipcMain.handle("app:window-command", (event, command) => {
    if (!WINDOW_COMMANDS.has(command)) {
      return false;
    }
    const window = windowFromEvent?.(event);
    if (!window) {
      return false;
    }

    if (command === "minimize") {
      window.minimize();
    } else if (command === "reload") {
      window.reload();
    } else if (command === "toggle-devtools") {
      window.webContents.toggleDevTools();
    } else if (command === "close") {
      window.close();
    }
    return true;
  });
}

module.exports = { registerAppHandlers, WINDOW_COMMANDS };
