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

    let current = model.readSettings(storage, { systemReducedMotion: motionQuery.matches });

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
      elements.settingsEditorFontSize.focus?.();
    }

    function close() {
      elements.settingsDialog.close?.();
    }

    function reset() {
      apply(model.normalize({}, { systemReducedMotion: motionQuery.matches }));
      fill(current);
      elements.settingsEditorFontSize.focus?.();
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
      control.addEventListener("change", commit);
    }
    elements.settingsReset.addEventListener("click", () => {
      reset();
    });
    elements.settingsClose.addEventListener("click", () => {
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

    return { apply, close, open, readForm, reset, state: () => current };
  }

  const api = { mount };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthySettingsView = api;
  }
})(typeof window !== "undefined" ? window : undefined);
