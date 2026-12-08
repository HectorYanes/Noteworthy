(function (global) {
  "use strict";

  const THEME_STORAGE_KEY = "noteworthy-theme";

  function mount(context = {}) {
    const scope = context.window ?? global;
    const document = scope && scope.document;
    const model = scope && scope.noteworthySettings;
    const theme = scope && scope.noteworthyTheme;
    const preferences = scope && scope.noteworthyPreferences;
    const view = scope && scope.noteworthySettingsView;
    const api = (scope && scope.noteworthy) ?? {};

    if (!document || !model || !theme || !view) {
      return undefined;
    }

    const elements = {
      // The settings view only uses this to open and close itself; a page is
      // already open, so the container just has to exist.
      settingsDialog: document.querySelector(".preferences"),
      settingsEditorFontSize: document.getElementById("settings-editor-font-size"),
      settingsPreviewFontSize: document.getElementById("settings-preview-font-size"),
      settingsLineWrapping: document.getElementById("settings-line-wrapping"),
      settingsLimitWidth: document.getElementById("settings-limit-width"),
      settingsReduceMotion: document.getElementById("settings-reduce-motion"),
      settingsReset: document.getElementById("settings-reset"),
      settingsClose: document.getElementById("settings-close"),
      settingsSections: [...document.querySelectorAll(".preferences-section")],
      settingsPanes: [...document.querySelectorAll(".preferences-pane")],
      settingsTheme: [...document.querySelectorAll('input[name="settings-theme"]')],
    };

    const themes = {
      get: () => theme.normalizeThemeMode(document.documentElement.dataset.themeMode),
      set: (mode) => {
        const normalized = theme.applyTheme(
          document,
          mode,
          scope.matchMedia("(prefers-color-scheme: dark)").matches,
        );
        preferences?.writePreference(scope.localStorage, THEME_STORAGE_KEY, normalized);
      },
    };

    const settingsView = view.mount({ elements, themes });

    function notify() {
      if (typeof api.notifyPreferencesChanged === "function") {
        api.notifyPreferencesChanged();
      }
    }

    // The view listens on the controls, so its handler runs before this one and
    // the storage is already written when the main window is told to re-read.
    document.addEventListener("change", notify);
    elements.settingsReset.addEventListener("click", notify);
    elements.settingsClose.addEventListener("click", () => {
      if (typeof api.closePreferences === "function") {
        api.closePreferences();
      }
    });

    // A page is always open: fill the controls from storage and focus the
    // first section, the same work the dialog did in its open().
    settingsView.open();

    return { elements, notify, view: settingsView };
  }

  const api = { mount };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyPreferencesPage = api;
  }

  if (global && global.document) {
    api.mount();
  }
})(typeof window !== "undefined" ? window : undefined);
