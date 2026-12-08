"use strict";

function registerPreferencesHandlers({
  ipcMain,
  preferences,
  allWindows,
  windowFromEvent,
} = {}) {
  ipcMain.handle("preferences:open", () => Boolean(preferences?.open()));

  ipcMain.handle("preferences:close", () => {
    preferences?.close();
    return true;
  });

  ipcMain.handle("preferences:changed", (event) => {
    const sender = windowFromEvent?.(event);
    for (const window of allWindows?.() ?? []) {
      if (window === sender || window.isDestroyed?.()) {
        continue;
      }
      window.webContents?.send?.("preferences:changed");
    }
    return true;
  });
}

module.exports = { registerPreferencesHandlers };
