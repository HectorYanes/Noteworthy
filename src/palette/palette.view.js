(function (global) {
  "use strict";

  function mount(context) {
    const { elements, store, actions, reportError } = context;
    const { element } = global.noteworthyDom;
    const palette = global.noteworthyPalette;
    const helpers = global.noteworthyNotes;

    const state = { index: -1, items: [], opener: undefined, source: palette.SOURCES.notes };

    function menuModel() {
      try {
        return actions.menuModel();
      } catch (error) {
        reportError(error);
        return [];
      }
    }

    function candidates(query) {
      const current = store.get();
      switch (state.source) {
        case palette.SOURCES.commands:
          return palette.filterByLabel(palette.buildCommandItems(menuModel()), query);
        case palette.SOURCES.notebooks:
          return palette.filterByLabel(palette.buildNotebookItems(current.notebooks), query);
        case palette.SOURCES.tags:
          return palette.filterByLabel(palette.buildTagItems(current.tags), query);
        default:
          return palette.buildNoteItems(
            helpers
              .searchNotes(current.allNotes, { query, tags: current.tags })
              .sort(helpers.compareNotes),
          );
      }
    }

    function announce(count) {
      if (count === 0) {
        elements.paletteStatus.textContent = palette.NO_RESULTS;
        return;
      }
      elements.paletteStatus.textContent = `${count} result${count === 1 ? "" : "s"}`;
    }

    function syncSelection() {
      const options = elements.paletteResults.children;
      for (let position = 0; position < state.items.length; position += 1) {
        const option = options[position];
        const selected = position === state.index;
        option.classList.toggle("selected", selected);
        option.setAttribute("aria-selected", selected ? "true" : "false");
      }

      const option = options[state.index];
      if (option) {
        elements.paletteInput.setAttribute("aria-activedescendant", option.id);
        if (typeof option.scrollIntoView === "function") {
          option.scrollIntoView({ block: "nearest" });
        }
      } else {
        elements.paletteInput.removeAttribute("aria-activedescendant");
      }
    }

    function itemRow(item, index) {
      const row = element("li", {
        className: index === 0 ? "palette-item selected" : "palette-item",
        attrs: {
          id: `palette-option-${index}`,
          role: "option",
          "aria-selected": index === 0 ? "true" : "false",
        },
      });
      row.append(element("span", { className: "palette-label", text: item.label }));
      if (item.detail) {
        row.append(element("span", { className: "palette-detail", text: item.detail }));
      }
      if (item.shortcut) {
        row.append(element("span", { className: "palette-shortcut", text: item.shortcut }));
      }
      row.addEventListener("mousedown", (event) => {
        event.preventDefault();
        choose(index);
      });
      return row;
    }

    function render() {
      const items = candidates(elements.paletteInput.value);
      state.items = items;
      state.index = items.length > 0 ? 0 : -1;

      if (items.length === 0) {
        elements.paletteResults.replaceChildren(
          element("li", { className: "palette-empty", text: palette.NO_RESULTS }),
        );
      } else {
        elements.paletteResults.replaceChildren(...items.map(itemRow));
      }

      syncSelection();
      announce(items.length);
    }

    function choose(index) {
      const item = state.items[index];
      if (!item) {
        return;
      }
      close();

      if (item.kind === "note") {
        actions.openNote(item.id).catch(reportError);
      } else if (item.kind === "notebook") {
        actions.selectFilter("book", item.id).catch(reportError);
      } else if (item.kind === "tag") {
        actions.selectFilter("tag", item.id).catch(reportError);
      } else if (item.kind === "command") {
        Promise.resolve()
          .then(() => actions.runMenuAction(item.id))
          .catch(reportError);
      }
    }

    function open(source) {
      const meta = palette.SOURCE_META[source];
      if (!meta) {
        return;
      }
      state.source = source;
      state.opener = document.activeElement;
      elements.paletteTitle.textContent = meta.label;
      elements.paletteInput.value = "";
      elements.paletteInput.placeholder = meta.placeholder;
      render();

      if (typeof elements.paletteDialog.showModal === "function") {
        elements.paletteDialog.showModal();
      } else {
        elements.paletteDialog.setAttribute("open", "");
      }
      elements.paletteInput.focus();
    }

    function close() {
      if (elements.paletteDialog.open) {
        elements.paletteDialog.close();
      }
      if (state.opener && typeof state.opener.focus === "function") {
        state.opener.focus();
      }
    }

    function isOpen() {
      return Boolean(elements.paletteDialog.open);
    }

    elements.paletteInput.addEventListener("input", render);

    elements.paletteDialog.addEventListener("keydown", (event) => {
      if (event.key === "Tab") {
        // The combobox keeps focus; the list is navigated through aria-activedescendant.
        event.preventDefault();
        return;
      }
      const action = palette.resolvePaletteKey(event);
      if (!action) {
        return;
      }
      event.preventDefault();

      if (action === palette.KEYS.cancel) {
        close();
        return;
      }
      if (action === palette.KEYS.submit) {
        choose(state.index);
        return;
      }
      state.index = palette.moveIndex(state.index, action, state.items.length);
      syncSelection();
    });

    elements.paletteDialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      close();
    });

    elements.paletteDialog.addEventListener("click", (event) => {
      if (event.target === elements.paletteDialog) {
        close();
      }
    });

    return { close, isOpen, open, render };
  }

  const api = { mount };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyPaletteView = api;
  }
})(typeof window !== "undefined" ? window : undefined);
