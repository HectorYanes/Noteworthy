(function (global) {
  "use strict";

  const MODE_STORAGE_KEY = "noteworthy-editor-mode";
  const TRASH_BOOK_ID = "trash";
  const TEMPLATE_BOOK_ID = "template";

  function mount(context) {
    const { elements, store, actions, reportError } = context;
    const editorMode = global.noteworthyEditorMode;
    const appMenu = global.noteworthyAppMenu;
    const helpers = global.noteworthyNotes;
    const templates = global.noteworthyTemplates;
    let lastField;

    function applyMode(mode, { persist = true } = {}) {
      const normalized = editorMode.normalizeMode(mode);
      store.set({ editorMode: normalized });
      elements.splitView.dataset.mode = normalized;

      for (const button of elements.modeButtons) {
        button.setAttribute("aria-pressed", String(button.dataset.mode === normalized));
      }

      if (persist) {
        try {
          localStorage.setItem(MODE_STORAGE_KEY, normalized);
        } catch {}
      }

      return normalized;
    }

    function populate(note) {
      elements.editorEmpty.hidden = true;
      elements.editorPanel.hidden = false;
      elements.noteTitle.value = note.title;
      elements.noteBody.value = note.body;
      elements.statusSelect.value = note.status;
      setPin(note.pinned);
      renderMeta(note);
    }

    function clear() {
      elements.editorPanel.hidden = true;
      elements.editorEmpty.hidden = false;
      elements.noteTitle.value = "";
      elements.noteBody.value = "";
    }

    function read() {
      return { title: elements.noteTitle.value, body: elements.noteBody.value };
    }

    function setPin(pinned) {
      elements.pinToggle.setAttribute("aria-pressed", String(Boolean(pinned)));
      elements.pinToggle.textContent = pinned ? "Pinned" : "Pin";
    }

    function renderMeta(note) {
      const state = store.get();
      renderNotebookPicker(note, state);
      elements.noteCreated.textContent = helpers.formatDateTime(note.createdAt);
      elements.noteUpdated.textContent = helpers.formatDateTime(note.updatedAt);
      elements.statusSelect.dataset.status = note.status;
      renderTrash(note, state);
      renderTemplates(note, state);
    }

    function renderNotebookPicker(note, state) {
      const pseudo = note.bookId === TRASH_BOOK_ID || note.bookId === TEMPLATE_BOOK_ID;
      const options = state.notebooks.map((item) => ({
        value: item._id,
        label: item.name,
      }));

      if (pseudo && !options.some((item) => item.value === note.bookId)) {
        options.unshift({
          value: note.bookId,
          label: note.bookId === TRASH_BOOK_ID ? "Trash" : "Templates",
        });
      }

      const signature = options.map((item) => `${item.value}:${item.label}`).join("|");
      if (elements.noteBook.dataset.signature !== signature) {
        elements.noteBook.replaceChildren(
          ...options.map((item) => {
            const option = document.createElement("option");
            option.value = item.value;
            option.textContent = item.label;
            return option;
          }),
        );
        elements.noteBook.dataset.signature = signature;
      }

      elements.noteBook.value = note.bookId ?? "";
      elements.noteBook.disabled = pseudo;
      elements.noteBook.title = pseudo
        ? "Move this note out of Trash or Templates with the Restore or Apply controls"
        : "Move to another notebook";
    }

    function renderTrash(note, state) {
      const trashed = note.bookId === "trash";
      elements.deleteNote.textContent = trashed ? "Delete Permanently" : "Move to Trash";
      elements.restoreNote.hidden = !trashed;
      elements.restoreBook.hidden = !trashed;
      if (!trashed) {
        return;
      }
      const signature = state.notebooks
        .map((item) => `${item._id}:${item.name}`)
        .join("|");
      if (elements.restoreBook.dataset.signature !== signature) {
        elements.restoreBook.replaceChildren(
          ...state.notebooks.map((item) => {
            const option = document.createElement("option");
            option.value = item._id;
            option.textContent = item.name;
            return option;
          }),
        );
        elements.restoreBook.dataset.signature = signature;
      }
      if (!elements.restoreBook.value) {
        elements.restoreBook.value = state.notebooks[0]?._id ?? "book:inbox";
      }
    }

    function renderTemplates(note, state) {
      const templateNotes = state.allNotes.filter((item) => item.bookId === "template");
      const isTemplate = note.bookId === "template";
      elements.newFromTemplate.hidden = !isTemplate;

      const canApply =
        !isTemplate &&
        note.bookId !== "trash" &&
        String(note.body ?? "") === "" &&
        templateNotes.length > 0;
      elements.templateSelect.hidden = !canApply;
      elements.applyTemplate.hidden = !canApply;
      if (!canApply) {
        return;
      }

      const ordered = templates.orderTemplates(
        templateNotes,
        templates.readRecent(localStorage),
      );
      const ids = ordered.map((item) => item._id).join(",");
      if (elements.templateSelect.dataset.ids !== ids) {
        elements.templateSelect.replaceChildren(
          ...ordered.map((item) => {
            const option = document.createElement("option");
            option.value = item._id;
            option.textContent = item.title || "Untitled";
            return option;
          }),
        );
        elements.templateSelect.dataset.ids = ids;
      }
    }

    function focusTemplatePicker() {
      if (elements.templateSelect.hidden) {
        return false;
      }
      elements.templateSelect.focus();
      return true;
    }

    function field() {
      return lastField ?? elements.noteBody;
    }

    function exec(command) {
      const target = field();
      target.focus();
      document.execCommand(command);
    }

    function selectAll() {
      const target = field();
      target.focus();
      target.select();
    }

    function formatSelection(prefix, suffix, placeholder) {
      const target = elements.noteBody;
      target.focus();
      const result = appMenu.applyFormat(
        target.value,
        target.selectionStart,
        target.selectionEnd,
        prefix,
        suffix,
        placeholder,
      );
      commit(result);
    }

    function commit(result) {
      const target = elements.noteBody;
      target.value = result.value;
      target.setSelectionRange(result.selectionStart, result.selectionEnd);
      target.dispatchEvent(new Event("input"));
    }

    // Block formats cannot wrap a selection, so they rewrite whole lines.
    function formatLines(prefix, pattern) {
      const target = elements.noteBody;
      target.focus();
      commit(
        appMenu.applyLinePrefix(
          target.value,
          target.selectionStart,
          target.selectionEnd,
          prefix,
          pattern,
        ),
      );
    }

    function insertTemplate(block, select) {
      const target = elements.noteBody;
      target.focus();
      commit(
        appMenu.insertBlock(
          target.value,
          target.selectionStart,
          target.selectionEnd,
          block,
          { select },
        ),
      );
    }

    for (const button of elements.modeButtons) {
      button.addEventListener("click", () => {
        applyMode(button.dataset.mode);
      });
    }
    elements.pinToggle.addEventListener("click", () => {
      actions.togglePin().catch(reportError);
    });
    elements.statusSelect.addEventListener("change", () => {
      actions.changeStatus().catch(reportError);
    });
    elements.noteBook.addEventListener("change", () => {
      actions.moveNoteToBook(elements.noteBook.value).catch(reportError);
    });
    elements.deleteNote.addEventListener("click", () => {
      actions.deleteNote().catch(reportError);
    });
    elements.restoreNote.addEventListener("click", () => {
      actions.restoreNote().catch(reportError);
    });
    elements.applyTemplate.addEventListener("click", () => {
      actions.applyTemplate().catch(reportError);
    });
    elements.newFromTemplate.addEventListener("click", () => {
      const state = store.get();
      if (state.selectedNote) {
        actions.createNoteFromTemplate(state.selectedNote._id).catch(reportError);
      }
    });
    elements.noteTitle.addEventListener("input", () => {
      actions.scheduleSave();
    });
    elements.noteBody.addEventListener("input", () => {
      actions.onBodyInput();
    });
    for (const target of [elements.noteTitle, elements.noteBody]) {
      target.addEventListener("focus", () => {
        lastField = target;
      });
    }

    return {
      applyMode,
      clear,
      exec,
      field,
      focusTemplatePicker,
      formatLines,
      formatSelection,
      insertTemplate,
      populate,
      read,
      renderMeta,
      selectAll,
      setPin,
    };
  }

  const api = { MODE_STORAGE_KEY, mount };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyEditorView = api;
  }
})(typeof window !== "undefined" ? window : undefined);
