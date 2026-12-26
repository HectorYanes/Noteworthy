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
    const tree = global.noteworthyNotebookTree;
    const notebookIcon = global.noteworthyNotebookIcon;
    const tagColors = global.noteworthyTagColors;
    const dialogState = { mode: "create", id: undefined };

    function makeSidebarItem(label, count, { iconName, isActive = false } = {}) {
      const button = element("button", {
        className: isActive ? "sidebar-item active" : "sidebar-item",
        type: "button",
        attrs: helpers.selectionAttributes(isActive),
      });
      if (iconName) {
        button.append(icons.icon(iconName));
      }
      button.append(
        element("span", { className: "sidebar-label", text: label }),
        element("span", { className: "sidebar-count", text: String(count) }),
      );
      return button;
    }

    function option(value, label) {
      const node = document.createElement("option");
      node.value = value;
      node.textContent = label;
      return node;
    }

    function capitalise(value) {
      return value.charAt(0).toUpperCase() + value.slice(1);
    }

    function notebookGlyph(book) {
      const span = element("span", { className: "sidebar-icon" });
      // iconFor returns only an allow-listed constant, never raw stored markup.
      span.innerHTML = notebookIcon.iconFor(book?.icon);
      return span;
    }

    function isActiveFilter(kind, value) {
      const { filter } = store.get();
      return filter.kind === kind && filter.value === value;
    }

    function markCurrent(node, isActive) {
      if (isActive) {
        node.setAttribute("aria-current", "true");
      } else {
        node.removeAttribute("aria-current");
      }
    }

    function workspaceId() {
      return store.get().notebookWorkspaceId;
    }

    function scopeIdsFor(bookId) {
      return actions.notebookScopeIds(bookId);
    }

    function scopedNotes(bookId) {
      return helpers.notesInBookScope(store.get().allNotes, scopeIdsFor(bookId));
    }

    function notebookRow(book, depth, count) {
      const row = element("div", { className: "notebook-row" });
      row.style.setProperty("--notebook-depth", String(depth));
      row.dataset.bookId = book._id;

      const active = isActiveFilter("book", book._id);
      const button = element("button", {
        className: active ? "sidebar-item notebook-item active" : "sidebar-item notebook-item",
        type: "button",
        attrs: helpers.selectionAttributes(active),
      });
      button.append(
        notebookGlyph(book),
        element("span", { className: "sidebar-label", text: book.name }),
        element("span", { className: "sidebar-count", text: String(count) }),
      );
      button.addEventListener("click", () => {
        actions.selectFilter("book", book._id).catch(reportError);
      });

      const detail = element("button", {
        className: "notebook-detail",
        type: "button",
        text: "Detail \u203a",
        attrs: {
          "aria-label": `Open notebook details: ${book.name}`,
          title: `Open notebook details: ${book.name}`,
        },
      });
      detail.addEventListener("click", (event) => {
        event.stopPropagation();
        actions.openNotebookWorkspace(book._id).catch(reportError);
      });

      const settings = element("button", {
        className: "notebook-actions",
        type: "button",
        text: "\u22ef",
        attrs: {
          "aria-label": `Notebook settings: ${book.name}`,
          title: "Notebook settings",
        },
      });
      settings.addEventListener("click", (event) => {
        event.stopPropagation();
        openDialog(book._id);
      });

      row.append(button, detail, settings);
      return row;
    }

    function openDialog(id, defaults = {}) {
      const state = store.get();
      const book = id ? state.notebooks.find((item) => item._id === id) : undefined;

      dialogState.mode = book ? "edit" : "create";
      dialogState.id = book?._id;

      elements.notebookDialogTitle.textContent = book ? "Notebook Settings" : "New Notebook";
      elements.notebookName.value = book?.name ?? "";
      elements.notebookError.hidden = true;
      elements.notebookError.textContent = "";
      elements.notebookDelete.hidden = !book || book._id === "book:inbox";

      const excluded = book
        ? new Set([book._id, ...tree.descendantIds(state.notebooks, book._id)])
        : new Set();
      elements.notebookParent.replaceChildren(
        option("", "No parent"),
        ...state.notebooks
          .filter((item) => !excluded.has(item._id))
          .map((item) => option(item._id, item.name)),
      );
      elements.notebookParent.value = book?.parentBookId ?? defaults.parentBookId ?? "";

      elements.notebookIcon.replaceChildren(
        option("", "Default"),
        ...notebookIcon.NOTEBOOK_ICON_NAMES.map((name) => option(name, capitalise(name))),
      );
      elements.notebookIcon.value = book?.icon ? notebookIcon.iconNameFor(book.icon) : "";

      if (typeof elements.notebookDialog.showModal === "function") {
        elements.notebookDialog.showModal();
      }
      elements.notebookName.focus();
    }

    function showDialogError(error) {
      elements.notebookError.textContent = error?.message ?? String(error);
      elements.notebookError.hidden = false;
    }

    async function saveNotebook(event) {
      event.preventDefault();
      const name = elements.notebookName.value;
      const parentBookId = elements.notebookParent.value || null;
      const iconName = elements.notebookIcon.value;
      const icon = iconName ? notebookIcon.iconDocument(iconName) : null;

      try {
        if (dialogState.mode === "create") {
          await actions.createNotebook({ name, parentBookId, icon });
        } else {
          await actions.updateNotebook(dialogState.id, { name, parentBookId, icon });
        }
      } catch (error) {
        showDialogError(error);
        return;
      }
      elements.notebookDialog.close();
    }

    function confirmDelete(book) {
      const state = store.get();
      const noteCount = state.allNotes.filter((note) => note.bookId === book._id).length;
      const message =
        `Delete "${book.name}"? ${noteCount} note${noteCount === 1 ? "" : "s"} ` +
        "move to Inbox and child notebooks move up one level.";
      return typeof window.confirm !== "function" || window.confirm(message);
    }

    async function deleteNotebookById(id, onError) {
      const book = store.get().notebooks.find((item) => item._id === id);
      if (!book || book._id === "book:inbox") {
        return false;
      }
      if (!confirmDelete(book)) {
        return false;
      }

      try {
        await actions.deleteNotebook(book._id);
      } catch (error) {
        onError(error);
        return false;
      }
      return true;
    }

    async function deleteNotebook() {
      if (dialogState.mode !== "edit") {
        return;
      }
      if (await deleteNotebookById(dialogState.id, showDialogError)) {
        elements.notebookDialog.close();
      }
    }

    async function requestDelete(id) {
      return deleteNotebookById(id, reportError);
    }

    function renderLibrary() {
      const state = store.get();
      const byBook = helpers.countByBook(state.allNotes);
      const byStatus = helpers.countByStatus(state.allNotes);
      const byTag = helpers.countByTag(state.allNotes);

      elements.allNotes.classList.toggle("active", state.filter.kind === "all");
      markCurrent(elements.allNotes, state.filter.kind === "all");
      markCurrent(elements.trash, state.filter.kind === "trash");
      markCurrent(elements.templates, state.filter.kind === "template");
      elements.allNotesCount.textContent = String(
        state.allNotes.filter((note) => !helpers.isPseudoBookId(note.bookId)).length,
      );
      elements.trash.classList.toggle("active", state.filter.kind === "trash");
      elements.templates.classList.toggle("active", state.filter.kind === "template");

      elements.notebooks.replaceChildren(
        ...tree
          .buildNotebookTree(state.notebooks)
          .map((row) => notebookRow(row.notebook, row.depth, byBook[row.notebook._id] ?? 0)),
      );

      elements.statusList.replaceChildren(
        ...STATUS_ITEMS.map((status) => {
          const button = makeSidebarItem(status.label, byStatus[status.value] ?? 0, {
            isActive: isActiveFilter("status", status.value),
          });
          button.dataset.status = status.value;
          button.addEventListener("click", () => {
            actions.selectFilter("status", status.value).catch(reportError);
          });
          return button;
        }),
      );

      elements.tagList.replaceChildren(
        ...state.tags.map((tag) => {
          const button = makeSidebarItem(tag.name, byTag[tag._id] ?? 0, {
            iconName: "hash",
            isActive: isActiveFilter("tag", tag._id),
          });
          button.dataset.tagId = tag._id;
          Object.assign(button.dataset, tagColors.tagColorDataset(tag.color));
          button.addEventListener("click", () => {
            actions.selectFilter("tag", tag._id).catch(reportError);
          });
          return button;
        }),
      );
    }

    function breadcrumb(rootBook) {
      const nav = element("div", { className: "workspace-breadcrumb", attrs: { "aria-label": "Workspace breadcrumb" } });
      const back = element("button", {
        className: "workspace-breadcrumb-link",
        type: "button",
        attrs: { "aria-label": "Back to library" },
      });
      back.append(icons.icon("stack"), element("span", { className: "workspace-breadcrumb-label", text: "Library" }));
      back.addEventListener("click", () => {
        actions.closeNotebookWorkspace().catch(reportError);
      });

      const separator = element("span", { className: "workspace-breadcrumb-sep", text: "\u203a", attrs: { "aria-hidden": "true" } });
      const current = element("span", { className: "workspace-breadcrumb-current" });
      current.append(notebookGlyph(rootBook), element("span", { className: "workspace-breadcrumb-label", text: rootBook.name }));
      nav.append(back, separator, current);
      return nav;
    }

    function renderWorkspace() {
      const state = store.get();
      const rootId = workspaceId();
      const rootBook = state.notebooks.find((book) => book._id === rootId);
      if (!rootBook) {
        // Workspace target disappeared; fall back to library view.
        actions.closeNotebookWorkspace().catch(reportError);
        return;
      }

      const scope = scopeIdsFor(rootId);
      const scoped = helpers.notesInBookScope(state.allNotes, scope);
      const byStatus = helpers.countByStatus(scoped);
      const byTag = helpers.countByTag(scoped);
      const activeAll = state.filter.kind === "all";

      const allNotesButton = makeSidebarItem("All Notes", scoped.length, { iconName: "stack", isActive: activeAll });
      allNotesButton.id = "workspace-all-notes";
      allNotesButton.addEventListener("click", () => {
        actions.selectFilter("all", undefined).catch(reportError);
      });

      const children = state.notebooks.filter((book) => book.parentBookId === rootId);
      const childrenList = element("div", { className: "sidebar-list workspace-notebooks" });
      childrenList.replaceChildren(
        ...children.map((book) => notebookRow(book, 0, helpers.notesInBookScope(state.allNotes, scopeIdsFor(book._id)).length)),
      );

      const statusList = element("div", { className: "sidebar-list workspace-status-list" });
      statusList.replaceChildren(
        ...STATUS_ITEMS.map((status) => {
          const button = makeSidebarItem(status.label, byStatus[status.value] ?? 0, {
            isActive: isActiveFilter("status", status.value),
          });
          button.dataset.status = status.value;
          button.addEventListener("click", () => {
            actions.selectFilter("status", status.value).catch(reportError);
          });
          return button;
        }),
      );

      const usedTagIds = new Set();
      for (const note of scoped) {
        for (const tagId of note.tags ?? []) {
          usedTagIds.add(tagId);
        }
      }
      const workspaceTags = state.tags.filter((tag) => usedTagIds.has(tag._id));
      const tagList = element("div", { className: "sidebar-list workspace-tag-list" });
      tagList.replaceChildren(
        ...workspaceTags.map((tag) => {
          const button = makeSidebarItem(tag.name, byTag[tag._id] ?? 0, {
            iconName: "hash",
            isActive: isActiveFilter("tag", tag._id),
          });
          button.dataset.tagId = tag._id;
          Object.assign(button.dataset, tagColors.tagColorDataset(tag.color));
          button.addEventListener("click", () => {
            actions.selectFilter("tag", tag._id).catch(reportError);
          });
          return button;
        }),
      );

      const allSection = element("section", { className: "sidebar-section workspace-section" });
      allSection.append(allNotesButton);

      const notebooksSection = element("section", { className: "sidebar-section workspace-section" });
      notebooksSection.append(element("h2", { className: "sidebar-heading", text: "Notebooks" }), childrenList);

      const statusSection = element("section", { className: "sidebar-section workspace-section" });
      statusSection.append(element("h2", { className: "sidebar-heading", text: "Status" }), statusList);

      const tagsSection = element("section", { className: "sidebar-section workspace-section" });
      tagsSection.append(element("h2", { className: "sidebar-heading", text: "Tags" }), tagList);

      const view = elements.workspaceView;
      view.replaceChildren(breadcrumb(rootBook), allSection, notebooksSection, statusSection, tagsSection);
    }

    function render() {
      const active = Boolean(workspaceId());
      if (elements.workspaceView) {
        elements.workspaceView.hidden = !active;
      }
      if (elements.libraryView) {
        elements.libraryView.hidden = active;
      }
      if (active) {
        renderWorkspace();
        return;
      }
      renderLibrary();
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

    elements.newNotebook.addEventListener("click", () => openDialog());
    elements.notebookCancel.addEventListener("click", () => elements.notebookDialog.close());
    elements.notebookForm.addEventListener("submit", saveNotebook);
    elements.notebookDelete.addEventListener("click", deleteNotebook);

    return { openDialog, render, requestDelete };
  }

  const api = { STATUS_ITEMS, mount };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyLibraryView = api;
  }
})(typeof window !== "undefined" ? window : undefined);
