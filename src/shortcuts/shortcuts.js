(function (global) {
  "use strict";

  const ACTIONS = {
    toggleMode: "toggle-mode",
    split: "split",
    distractionFree: "distraction-free",
    toggleSidebar: "toggle-sidebar",
    chooseTemplate: "choose-template",
    palette: "toggle-palette",
  };

  function resolveShortcut(input, { isMac = false } = {}) {
    const key = String(input?.key ?? "").toLowerCase();
    if (key === "" || input?.altKey) {
      return null;
    }

    const platformModifier = isMac ? Boolean(input.metaKey) : Boolean(input.ctrlKey);
    const otherModifier = isMac ? Boolean(input.ctrlKey) : Boolean(input.metaKey);
    if (!platformModifier || otherModifier) {
      return null;
    }

    if (input.shiftKey && key === "d") {
      return ACTIONS.distractionFree;
    }
    // Some layouts reach "/" only with Shift (Spanish ISO uses Shift+7), so the
    // slash shortcut accepts either state instead of failing there.
    if (key === "/") {
      return ACTIONS.toggleSidebar;
    }
    if (input.shiftKey) {
      return null;
    }
    if (key === "e") {
      return ACTIONS.toggleMode;
    }
    if (key === "k") {
      return ACTIONS.palette;
    }
    if (key === "p") {
      return ACTIONS.split;
    }
    if (key === "t") {
      return ACTIONS.chooseTemplate;
    }
    return null;
  }

  const api = { ACTIONS, resolveShortcut };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyShortcuts = api;
  }
})(typeof window !== "undefined" ? window : undefined);
