(function (global) {
  "use strict";

  function mount(context) {
    const { store, api, actions, reportError } = context;
    const model = global.noteworthyContextMenu;

    async function dataFor(resolved) {
      const state = store.get();
      const node = resolved.element;
      const dataset = node?.dataset ?? {};

      if (resolved.id === "notebook") {
        const book = state.notebooks.find((item) => item._id === dataset.bookId);
        return { book, isDefault: book?._id === "book:inbox" };
      }

      if (resolved.id === "note") {
        const note = state.allNotes.find((item) => item._id === dataset.noteId);
        // Ask the main process only for the note being right-clicked, and only
        // when the bridge offers the channel.
        const hasRevisions =
          note && typeof api.listRevisions === "function"
            ? (await api.listRevisions(note._id)).length > 0
            : false;
        return { note, notebooks: state.notebooks, hasRevisions };
      }

      if (resolved.id === "tag") {
        const tag = state.tags.find((item) => item._id === dataset.tagId);
        const selected = state.selectedNote;
        const noteHasTag = Boolean(
          tag && selected && (selected.tags ?? []).includes(tag._id),
        );
        return { tag, noteHasTag };
      }

      return {};
    }

    async function open(event) {
      if (typeof api.showContextMenu !== "function") {
        return;
      }
      const resolved = model.resolveContext(event.target);
      if (!resolved) {
        return;
      }

      const data = await dataFor(resolved);
      const { items } = model.buildMenu({ context: resolved.id, data });
      if (items.length === 0) {
        return;
      }

      event.preventDefault();
      const chosen = await api.showContextMenu({ items });
      if (!chosen) {
        return;
      }
      await actions.runContextMenuAction(chosen, data);
    }

    global.document.addEventListener("contextmenu", (event) => {
      open(event).catch(reportError);
    });

    return { open };
  }

  const api = { mount };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyContextMenuView = api;
  }
})(typeof window !== "undefined" ? window : undefined);
