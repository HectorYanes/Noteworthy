(function (global) {
  "use strict";

  const THEME_MODES = ["system", "light", "dark"];

  function normalizeThemeMode(mode) {
    return THEME_MODES.includes(mode) ? mode : "system";
  }

  function resolveTheme(mode, prefersDark) {
    const normalized = normalizeThemeMode(mode);
    if (normalized === "light") {
      return "light";
    }
    if (normalized === "dark") {
      return "dark";
    }
    return prefersDark ? "dark" : "light";
  }

  // Both the main window and the preferences window resolve and stamp the
  // theme the same way; only the persistence differs.
  function applyTheme(root, mode, prefersDark) {
    const normalized = normalizeThemeMode(mode);
    const documentElement = root.documentElement ?? root;
    documentElement.dataset.theme = resolveTheme(normalized, prefersDark);
    documentElement.dataset.themeMode = normalized;
    return normalized;
  }

  const api = { THEME_MODES, applyTheme, normalizeThemeMode, resolveTheme };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyTheme = api;
  }
})(typeof window !== "undefined" ? window : undefined);
