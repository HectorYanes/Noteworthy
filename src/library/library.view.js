(function (global) {
  "use strict";

  const STATUS_ITEMS = [
    { value: "active", label: "Active" },
    { value: "onHold", label: "On Hold" },
    { value: "completed", label: "Completed" },
    { value: "dropped", label: "Dropped" },
  ];

  function mount(context) {
    const { elements, store, actions, reportError } = context;
    const { element } = global.noteworthyDom;
    const icons = global.noteworthyIcons;
    const helpers = global.noteworthyNotes;

    function makeSidebarItem(label, count, iconName) {
      const button = element("button", { className: "sidebar-item", type: "button" });
      if (iconName) {
        button.append(icons.icon(iconName));
      }
      button.append(
        element("span", { className: "sidebar-label", text: label }),
        element("span", { className: "sidebar-count", text: String(count) }),
      );
      return button;
    }

    function isActiveFilter(kind, value) {
      const { filter } = store.get();
      return filter.kind === kind && filter.value === value;
    }

    function render() {
      const state = store.get();
      const byBook = helpers.countByBook(state.allNotes);
      const byStatus = helpers.countByStatus(state.allNotes);
      const byTag = helpers.countByTag(state.allNotes);

      elements.allNotes.classList.toggle("active", state.filter.kind === "all");
      elements.allNotesCount.textContent = String(
        state.allNotes.filter((note) => !helpers.isPseudoBookId(note.bookId)).length,
      );
      elements.trash.classList.toggle("active", state.filter.kind === "trash");
      elements.templates.classList.toggle("active", state.filter.kind === "template");

      elements.notebooks.replaceChildren(
        ...state.notebooks.map((book) => {
          const button = makeSidebarItem(book.name, byBook[book._id] ?? 0, "notebook");
          button.classList.toggle("active", isActiveFilter("book", book._id));
          button.addEventListener("click", () => {
            actions.selectFilter("book", book._id).catch(reportError);
          });
          return button;
        }),
      );

      elements.statusList.replaceChildren(
        ...STATUS_ITEMS.map((status) => {
          const button = makeSidebarItem(status.label, byStatus[status.value] ?? 0);
          button.dataset.status = status.value;
          button.classList.toggle("active", isActiveFilter("status", status.value));
          button.addEventListener("click", () => {
            actions.selectFilter("status", status.value).catch(reportError);
          });
          return button;
        }),
      );

      elements.tagList.replaceChildren(
        ...state.tags.map((tag) => {
          const button = makeSidebarItem(tag.name, byTag[tag._id] ?? 0, "hash");
          button.classList.toggle("active", isActiveFilter("tag", tag._id));
          button.addEventListener("click", () => {
            actions.selectFilter("tag", tag._id).catch(reportError);
          });
          return button;
        }),
      );
    }

    elements.allNotes.prepend(icons.icon("stack"));
    elements.trash.prepend(icons.icon("trash"));
    elements.templates.prepend(icons.icon("template"));

    elements.allNotes.addEventListener("click", () => {
      actions.selectFilter("all", undefined).catch(reportError);
    });
    elements.trash.addEventListener("click", () => {
      actions.selectFilter("trash", undefined).catch(reportError);
    });
    elements.templates.addEventListener("click", () => {
      actions.selectFilter("template", undefined).catch(reportError);
    });

    return { render };
  }

  const api = { STATUS_ITEMS, mount };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyLibraryView = api;
  }
})(typeof window !== "undefined" ? window : undefined);
