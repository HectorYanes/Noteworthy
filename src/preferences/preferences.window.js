"use strict";

const path = require("node:path");

const PREFERENCES_TITLE = "Preferences";
const DEFAULT_BOUNDS = { width: 840, height: 560 };
const MINIMUM_BOUNDS = { width: 620, height: 440 };

function createPreferencesController({
  BrowserWindow,
  mainWindow,
  file = path.join(__dirname, "preferences.html"),
  icon,
  preload,
} = {}) {
  let window = null;

  function isOpen() {
    return Boolean(window && !window.isDestroyed());
  }

  function open() {
    if (isOpen()) {
      window.focus();
      return true;
    }

    const created = new BrowserWindow({
      ...DEFAULT_BOUNDS,
      minWidth: MINIMUM_BOUNDS.width,
      minHeight: MINIMUM_BOUNDS.height,
      title: PREFERENCES_TITLE,
      show: false,
      resizable: true,
      icon,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        preload,
      },
    });

    window = created;
    created.once("ready-to-show", () => {
      if (!created.isDestroyed()) {
        created.show();
      }
    });
    created.on("closed", () => {
      if (window === created) {
        window = null;
      }
    });
    created.loadFile(file);
    return true;
  }

  function close() {
    if (isOpen()) {
      window.close();
    }
  }

  // A settings window without an app window is a dead end, so closing the main
  // window closes this one too.
  if (mainWindow) {
    mainWindow.on("closed", close);
  }

  return { close, isOpen, open };
}

module.exports = {
  DEFAULT_BOUNDS,
  MINIMUM_BOUNDS,
  PREFERENCES_TITLE,
  createPreferencesController,
};
