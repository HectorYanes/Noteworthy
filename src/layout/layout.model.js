(function (global) {
  "use strict";

  const LAYOUTS = {
    full: "full",
    slim: "slim",
    distractionFree: "distraction-free",
  };

  const PANELS = {
    sidebar: { min: 170, max: 500, fallback: 248, cssVar: "--sidebar-width" },
    noteList: { min: 220, max: 500, fallback: 320, cssVar: "--note-list-width" },
  };

  const STORAGE_KEYS = {
    sidebarWidth: "noteworthy-sidebar-width",
    noteListWidth: "noteworthy-note-list-width",
    sidebarVisible: "noteworthy-sidebar-visible",
    distractionFree: "noteworthy-distraction-free",
  };

  const STEP = 16;

  function clampWidth(raw, panelName) {
    const panel = PANELS[panelName];
    if (!panel) {
      return undefined;
    }
    const value = Number.parseFloat(String(raw ?? "").trim());
    if (!Number.isFinite(value)) {
      return panel.fallback;
    }
    return Math.min(panel.max, Math.max(panel.min, Math.round(value)));
  }

  function layoutName({ sidebarVisible = true, distractionFree = false } = {}) {
    if (distractionFree) {
      return LAYOUTS.distractionFree;
    }
    return sidebarVisible ? LAYOUTS.full : LAYOUTS.slim;
  }

  function toggleSidebar(state = {}) {
    const visible = state.sidebarVisible !== false;
    return { sidebarVisible: !visible, distractionFree: false };
  }

  function toggleDistractionFree(state = {}) {
    return {
      sidebarVisible: state.sidebarVisible !== false,
      distractionFree: !state.distractionFree,
    };
  }

  function resizeWidth(width, delta, panelName) {
    const panel = PANELS[panelName];
    if (!panel) {
      return undefined;
    }
    return clampWidth(clampWidth(width, panelName) + Number(delta || 0), panelName);
  }

  function readValue(storage, key) {
    try {
      return storage?.getItem(key) ?? undefined;
    } catch {
      return undefined;
    }
  }

  function readFlag(storage, key, fallback) {
    const raw = readValue(storage, key);
    if (raw === "true") {
      return true;
    }
    if (raw === "false") {
      return false;
    }
    return fallback;
  }

  function writeValue(storage, key, value) {
    try {
      storage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  function readLayout(storage) {
    return {
      sidebarVisible: readFlag(storage, STORAGE_KEYS.sidebarVisible, true),
      distractionFree: readFlag(storage, STORAGE_KEYS.distractionFree, false),
      widths: {
        sidebar: clampWidth(readValue(storage, STORAGE_KEYS.sidebarWidth), "sidebar"),
        noteList: clampWidth(readValue(storage, STORAGE_KEYS.noteListWidth), "noteList"),
      },
    };
  }

  function writeLayout(storage, state = {}) {
    if (!storage) {
      return false;
    }
    const visible = writeValue(
      storage,
      STORAGE_KEYS.sidebarVisible,
      state.sidebarVisible === false ? "false" : "true",
    );
    const distraction = writeValue(
      storage,
      STORAGE_KEYS.distractionFree,
      state.distractionFree ? "true" : "false",
    );
    return visible && distraction;
  }

  function writeWidth(storage, panelName, width) {
    if (!storage || !PANELS[panelName]) {
      return false;
    }
    const key =
      panelName === "sidebar" ? STORAGE_KEYS.sidebarWidth : STORAGE_KEYS.noteListWidth;
    return writeValue(storage, key, String(clampWidth(width, panelName)));
  }

  function applyLayout(appElement, { layout, widths } = {}) {
    if (!appElement) {
      return;
    }
    const resolved = layout ?? LAYOUTS.full;
    if (appElement.dataset) {
      appElement.dataset.layout = resolved;
    } else if (typeof appElement.setAttribute === "function") {
      appElement.setAttribute("data-layout", resolved);
    }

    const style = appElement.style;
    if (!style || typeof style.setProperty !== "function") {
      return;
    }
    style.setProperty(PANELS.sidebar.cssVar, `${clampWidth(widths?.sidebar, "sidebar")}px`);
    style.setProperty(PANELS.noteList.cssVar, `${clampWidth(widths?.noteList, "noteList")}px`);
  }

  const api = {
    LAYOUTS,
    PANELS,
    STEP,
    STORAGE_KEYS,
    applyLayout,
    clampWidth,
    layoutName,
    readLayout,
    resizeWidth,
    toggleDistractionFree,
    toggleSidebar,
    writeLayout,
    writeWidth,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyLayoutModel = api;
  }
})(typeof window !== "undefined" ? window : undefined);
