(function (global) {
  "use strict";

  function mount(context) {
    const { elements } = context;
    const model = global.noteworthyLayoutModel;
    const doc = global.document;
    const root = doc.documentElement;
    const storage = global.localStorage;

    const stored = model.readLayout(storage);
    const state = {
      sidebarVisible: stored.sidebarVisible,
      distractionFree: stored.distractionFree,
      widths: { ...stored.widths },
    };

    function currentWidth(panel) {
      return model.clampWidth(state.widths[panel], panel);
    }

    function updateHandle(handle, panel) {
      if (handle && typeof handle.setAttribute === "function") {
        handle.setAttribute("aria-valuenow", String(currentWidth(panel)));
      }
    }

    function apply() {
      model.applyLayout(root, {
        layout: model.layoutName(state),
        widths: state.widths,
      });
      updateHandle(elements.sidebarResizer, "sidebar");
      updateHandle(elements.noteListResizer, "noteList");
    }

    function setWidth(panel, width, { persist = false } = {}) {
      state.widths[panel] = model.clampWidth(width, panel);
      apply();
      if (persist) {
        model.writeWidth(storage, panel, state.widths[panel]);
      }
    }

    function toggleSidebar() {
      Object.assign(state, model.toggleSidebar(state));
      apply();
      model.writeLayout(storage, state);
      return model.layoutName(state);
    }

    function toggleDistractionFree() {
      Object.assign(state, model.toggleDistractionFree(state));
      apply();
      model.writeLayout(storage, state);
      return model.layoutName(state);
    }

    function bindResizer(handle, panel) {
      if (!handle || typeof handle.addEventListener !== "function") {
        return;
      }

      let drag;

      function endDrag(event, persist) {
        if (!drag) {
          return;
        }
        drag = undefined;
        root.classList.remove("resizing");
        try {
          handle.releasePointerCapture?.(event?.pointerId);
        } catch {}
        if (persist) {
          model.writeWidth(storage, panel, currentWidth(panel));
        }
      }

      handle.addEventListener("pointerdown", (event) => {
        if (event.button !== undefined && event.button !== 0) {
          return;
        }
        drag = { startX: event.clientX, startWidth: currentWidth(panel) };
        try {
          handle.setPointerCapture?.(event.pointerId);
        } catch {}
        root.classList.add("resizing");
        event.preventDefault();
      });

      handle.addEventListener("pointermove", (event) => {
        if (!drag) {
          return;
        }
        setWidth(panel, drag.startWidth + (event.clientX - drag.startX));
      });

      handle.addEventListener("pointerup", (event) => endDrag(event, true));
      handle.addEventListener("pointercancel", (event) => endDrag(event, true));

      handle.addEventListener("keydown", (event) => {
        const panelLimits = model.PANELS[panel];
        const width = currentWidth(panel);
        let next;

        if (event.key === "ArrowLeft") {
          next = width - model.STEP;
        } else if (event.key === "ArrowRight") {
          next = width + model.STEP;
        } else if (event.key === "Home") {
          next = panelLimits.min;
        } else if (event.key === "End") {
          next = panelLimits.max;
        } else {
          return;
        }

        event.preventDefault();
        setWidth(panel, next, { persist: true });
      });
    }

    bindResizer(elements.sidebarResizer, "sidebar");
    bindResizer(elements.noteListResizer, "noteList");
    apply();

    return {
      apply,
      setWidth,
      state: () => ({
        sidebarVisible: state.sidebarVisible,
        distractionFree: state.distractionFree,
        layout: model.layoutName(state),
        widths: { ...state.widths },
      }),
      toggleDistractionFree,
      toggleSidebar,
    };
  }

  const api = { mount };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyLayoutView = api;
  }
})(typeof window !== "undefined" ? window : undefined);
