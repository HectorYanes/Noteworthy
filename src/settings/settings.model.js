(function (global) {
  "use strict";

  const preferences =
    typeof module !== "undefined" && module.exports
      ? require("../shared/preferences")
      : global && global.noteworthyPreferences;

  const SETTINGS_KEYS = {
    editorFontSize: "noteworthy-editor-font-size",
    previewFontSize: "noteworthy-preview-font-size",
    lineWrapping: "noteworthy-editor-line-wrapping",
    limitWidth: "noteworthy-editor-limit-width",
    reduceMotion: "noteworthy-reduce-motion",
  };

  const LIMITS = {
    editorFontSize: { min: 11, max: 22, fallback: 13 },
    previewFontSize: { min: 12, max: 24, fallback: 14.5 },
  };

  const DEFAULTS = {
    editorFontSize: LIMITS.editorFontSize.fallback,
    previewFontSize: LIMITS.previewFontSize.fallback,
    lineWrapping: true,
    limitWidth: false,
  };

  // "system" is stored as an explicit choice so returning to it is a write, not
  // a missing key that a legacy read could resurrect.
  const REDUCE_MOTION_CHOICES = ["system", "on", "off"];

  function clampNumber(raw, { min, max, fallback }) {
    const value = Number.parseFloat(String(raw ?? "").trim());
    if (!Number.isFinite(value)) {
      return fallback;
    }
    return Math.min(max, Math.max(min, value));
  }

  function readFlag(raw, fallback) {
    if (raw === "on") {
      return true;
    }
    if (raw === "off") {
      return false;
    }
    return fallback;
  }

  function normalize(raw = {}, { systemReducedMotion = false } = {}) {
    const motion = raw.reduceMotion;
    const explicit = motion === "on" || motion === "off";
    return {
      editorFontSize: clampNumber(raw.editorFontSize, LIMITS.editorFontSize),
      previewFontSize: clampNumber(raw.previewFontSize, LIMITS.previewFontSize),
      lineWrapping: readFlag(raw.lineWrapping, DEFAULTS.lineWrapping),
      limitWidth: readFlag(raw.limitWidth, DEFAULTS.limitWidth),
      reduceMotion: explicit ? motion === "on" : Boolean(systemReducedMotion),
      reduceMotionExplicit: explicit,
    };
  }

  function readSettings(storage, options = {}) {
    const raw = {};
    for (const [field, key] of Object.entries(SETTINGS_KEYS)) {
      raw[field] = preferences ? preferences.readPreference(storage, key) : undefined;
    }
    return normalize(raw, options);
  }

  function writeSettings(storage, settings) {
    if (!preferences) {
      return false;
    }

    const values = {
      editorFontSize: settings.editorFontSize,
      previewFontSize: settings.previewFontSize,
      lineWrapping: settings.lineWrapping ? "on" : "off",
      limitWidth: settings.limitWidth ? "on" : "off",
      reduceMotion: settings.reduceMotionExplicit
        ? settings.reduceMotion
          ? "on"
          : "off"
        : "system",
    };

    let written = true;
    for (const [field, value] of Object.entries(values)) {
      written = preferences.writePreference(storage, SETTINGS_KEYS[field], value) && written;
    }
    return written;
  }

  function applySettings(root, settings) {
    const documentElement = root.documentElement ?? root;
    documentElement.dataset.lineWrapping = settings.lineWrapping ? "on" : "off";
    documentElement.dataset.limitWidth = settings.limitWidth ? "on" : "off";
    documentElement.dataset.reduceMotion = settings.reduceMotion ? "true" : "false";
    documentElement.style.setProperty("--editor-font-size", `${settings.editorFontSize}px`);
    documentElement.style.setProperty("--preview-font-size", `${settings.previewFontSize}px`);
  }

  const api = {
    DEFAULTS,
    LIMITS,
    REDUCE_MOTION_CHOICES,
    SETTINGS_KEYS,
    applySettings,
    normalize,
    readSettings,
    writeSettings,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthySettings = api;
  }
})(typeof window !== "undefined" ? window : undefined);
