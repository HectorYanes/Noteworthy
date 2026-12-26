(function (global) {
  "use strict";

  function emptyListMessage(filter, query) {
    const trimmed = String(query ?? "").trim();
    if (trimmed) {
      return `No notes match \u201c${trimmed}\u201d.`;
    }
    switch (filter?.kind) {
      case "trash":
        return "Trash is empty.";
      case "template":
        return "No templates yet. Create one with the + button.";
      case "book":
        return "This notebook is empty.";
      case "status":
        return "No notes have this status.";
      case "tag":
        return "No notes use this tag.";
      default:
        return "Nothing here yet.";
    }
  }

  function listAnnouncement(filter, query, count) {
    const total = Number(count) || 0;
    if (total > 0) {
      return `${total} note${total === 1 ? "" : "s"}`;
    }
    return emptyListMessage(filter, query);
  }

  function mount(context) {
    const { elements, store, actions, reportError } = context;
    const { element } = global.noteworthyDom;
    const icons = global.noteworthyIcons;
    const helpers = global.noteworthyNotes;

    function statusItems() {
      return global.noteworthyLibraryView.STATUS_ITEMS;
    }

    function visibleNotes() {
      const state = store.get();
      const workspaceId = state.notebookWorkspaceId;
      const isPseudo = state.filter.kind === "trash" || state.filter.kind === "template";
      let scopeBookIds;
      let bookId;
      if (workspaceId && !isPseudo) {
        scopeBookIds =
          state.filter.kind === "book"
            ? actions.notebookScopeIds(state.filter.value)
            : actions.notebookScopeIds(workspaceId);
      } else {
        bookId = helpers.bookIdForFilter(state.filter);
      }
      return helpers
        .filterNotes(state.allNotes, {
          query: state.query,
          bookId,
          status: state.filter.kind === "status" ? state.filter.value : undefined,
          tagId: state.filter.kind === "tag" ? state.filter.value : undefined,
          scopeBookIds,
        })
        .sort(helpers.noteComparator(state.sort));
    }

    function filterLabel() {
      const state = store.get();
      if (state.filter.kind === "book") {
        const book = state.notebooks.find((item) => item._id === state.filter.value);
        return book ? book.name : "Notebook";
      }
      if (state.filter.kind === "trash") {
        return "Trash";
      }
      if (state.filter.kind === "template") {
        return "Note Templates";
      }
      if (state.filter.kind === "status") {
        const status = statusItems().find((item) => item.value === state.filter.value);
        return status ? status.label : "Status";
      }
      if (state.filter.kind === "tag") {
        const tag = state.tags.find((item) => item._id === state.filter.value);
        return tag ? `#${tag.name}` : "Tag";
      }
      return "All Notes";
    }

    function render() {
      const state = store.get();
      const notes = visibleNotes();
      elements.notebookTitle.textContent = filterLabel();
      const announcement = listAnnouncement(state.filter, state.query, notes.length);
      if (elements.listStatus.textContent !== announcement) {
        elements.listStatus.textContent = announcement;
      }
      elements.noteCount.textContent = String(notes.length);
      elements.emptyTrash.hidden = !(state.filter.kind === "trash" && notes.length > 0);

      if (notes.length === 0) {
        const empty = document.createElement("li");
        empty.className = "note-list-empty";
        empty.textContent = emptyListMessage(state.filter, state.query);
        elements.notes.replaceChildren(empty);
        return;
      }

      elements.notes.replaceChildren(
        ...notes.map((note) => {
          const item = document.createElement("li");
          const active = note._id === state.selectedNote?._id;
          const button = element("button", {
            className: active ? "note active" : "note",
            type: "button",
            attrs: helpers.selectionAttributes(active),
          });
          button.append(
            element("span", { className: "note-title", text: note.title || "Untitled" }),
          );

          const preview = helpers.excerpt(note.body, 90);
          if (preview) {
            button.append(element("span", { className: "note-excerpt", text: preview }));
          }

          const meta = element("span", { className: "note-meta" });
          meta.append(
            element("span", {
              className: "note-time",
              text: helpers.relativeTime(note.updatedAt),
            }),
          );

          const firstTag = (note.tags ?? [])
            .map((tagId) => state.tags.find((tag) => tag._id === tagId))
            .find(Boolean);
          if (firstTag) {
            meta.append(
              element("span", {
                className: "note-tag",
                text: firstTag.name,
                dataset: global.noteworthyTagColors.tagColorDataset(firstTag.color),
              }),
            );
          }

          if (note.pinned) {
            const pin = element("span", {
              className: "note-pin",
              title: "Pinned",
              attrs: { role: "img", "aria-label": "Pinned" },
            });
            pin.append(icons.icon("pin"));
            meta.append(pin);
          }

          button.append(meta);
          button.dataset.noteId = note._id;
          button.addEventListener("click", () => {
            actions.openNote(note._id).catch(reportError);
          });
          item.append(button);
          return item;
        }),
      );
    }

    /**
     * Bring the selected note's row into view after it was chosen from outside
     * the list, such as a note link.
     * @returns {boolean}
     */
    function revealSelected() {
      const row = elements.notes.querySelector(".note.active");
      if (!row || typeof row.scrollIntoView !== "function") {
        return false;
      }
      row.scrollIntoView({ block: "nearest" });
      return true;
    }

    elements.noteSearch.addEventListener("input", () => {
      store.set({ query: elements.noteSearch.value });
      render();
    });
    elements.newNote.replaceChildren(icons.icon("plus"));
    elements.newNote.addEventListener("click", () => {
      actions.createNote().catch(reportError);
    });
    elements.emptyTrash.addEventListener("click", () => {
      actions.emptyTrash().catch(reportError);
    });

    return { render, revealSelected };
  }

  const api = { emptyListMessage, listAnnouncement, mount };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyNotesView = api;
  }
})(typeof window !== "undefined" ? window : undefined);
