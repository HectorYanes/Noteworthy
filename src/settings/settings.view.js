(function (global) {
  "use strict";

  function mount(context = {}) {
    const elements = context.elements ?? {};
    const model = global && global.noteworthySettings;
    const root = global && global.document;
    if (!model || !elements.settingsDialog || !root) {
      return { apply() {}, close() {}, open() {}, reset() {}, state: () => undefined };
    }

    const storage = global.localStorage;
    const motionQuery =
      typeof global.matchMedia === "function"
        ? global.matchMedia("(prefers-reduced-motion: reduce)")
        : { matches: false };

    // The theme keeps its own storage, boot, and menu entries. The dialog only
    // drives it, so there is one source of truth and no duplicated resolution.
    const themes = context.themes ?? {
      get: () => "system",
      set: () => {},
    };

    const sections = elements.settingsSections ?? [];
    const panes = elements.settingsPanes ?? [];
    const themeInputs = elements.settingsTheme ?? [];

    let current = model.readSettings(storage, { systemReducedMotion: motionQuery.matches });

    function showSection(name) {
      for (const button of sections) {
        const active = button.dataset.section === name;
        button.setAttribute?.("aria-current", active ? "true" : "false");
      }
      for (const pane of panes) {
        pane.hidden = pane.dataset.section !== name;
      }
      const active = sections.find((button) => button.dataset.section === name);
      active?.focus?.();
    }

    function fillTheme() {
      const mode = themes.get();
      for (const input of themeInputs) {
        input.checked = input.value === mode;
      }
    }

    function fill(settings) {
      elements.settingsEditorFontSize.value = String(settings.editorFontSize);
      elements.settingsPreviewFontSize.value = String(settings.previewFontSize);
      elements.settingsLineWrapping.checked = settings.lineWrapping;
      elements.settingsLimitWidth.checked = settings.limitWidth;
      elements.settingsReduceMotion.value = !settings.reduceMotionExplicit
        ? "system"
        : settings.reduceMotion
          ? "on"
          : "off";
      fillTheme();
    }

    function readForm() {
      return model.normalize(
        {
          editorFontSize: elements.settingsEditorFontSize.value,
          previewFontSize: elements.settingsPreviewFontSize.value,
          lineWrapping: elements.settingsLineWrapping.checked ? "on" : "off",
          limitWidth: elements.settingsLimitWidth.checked ? "on" : "off",
          reduceMotion: elements.settingsReduceMotion.value,
        },
        { systemReducedMotion: motionQuery.matches },
      );
    }

    function apply(settings = readForm(), { persist = true } = {}) {
      current = settings;
      model.applySettings(root, current);
      if (persist) {
        model.writeSettings(storage, current);
      }
      return current;
    }

    function open() {
      fill(current);
      if (typeof elements.settingsDialog.showModal === "function") {
        elements.settingsDialog.showModal();
      }
      // Focus only lands once the dialog is open; a control inside a closed
      // dialog is not focusable, so the section comes after showModal.
      showSection(sections[0]?.dataset.section ?? "general");
    }

    function close() {
      elements.settingsDialog.close?.();
    }

    function reset() {
      apply(model.normalize({}, { systemReducedMotion: motionQuery.matches }));
      themes.set("system");
      fill(current);
      return current;
    }

    function commit() {
      apply();
      fill(current);
    }

    for (const control of [
      elements.settingsEditorFontSize,
      elements.settingsPreviewFontSize,
      elements.settingsLineWrapping,
      elements.settingsLimitWidth,
      elements.settingsReduceMotion,
    ]) {
      control?.addEventListener("change", commit);
    }

    for (const button of sections) {
      button.addEventListener("click", () => {
        showSection(button.dataset.section);
      });
    }

    for (const input of themeInputs) {
      input.addEventListener("change", () => {
        if (input.checked) {
          themes.set(input.value);
        }
      });
    }

    elements.settingsReset?.addEventListener("click", () => {
      reset();
    });
    elements.settingsClose?.addEventListener("click", () => {
      close();
    });

    if (typeof motionQuery.addEventListener === "function") {
      motionQuery.addEventListener("change", () => {
        if (current.reduceMotionExplicit) {
          return;
        }
        current = model.readSettings(storage, { systemReducedMotion: motionQuery.matches });
        model.applySettings(root, current);
      });
    }

    apply(current, { persist: false });

    return {
      apply,
      close,
      open,
      readForm,
      reset,
      showSection,
      state: () => current,
    };
  }

  const api = { mount };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthySettingsView = api;
  }
})(typeof window !== "undefined" ? window : undefined);
