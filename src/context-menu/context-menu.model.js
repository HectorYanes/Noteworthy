(function (global) {
  "use strict";

  const CONTEXTS = [
    { id: "notebook", selector: ".notebook-row" },
    { id: "note", selector: "#notes .note" },
    { id: "tag", selector: "#tag-list .sidebar-item" },
    { id: "editor", selector: "#note-body" },
    { id: "preview", selector: "#preview" },
  ];

  const PSEUDO_BOOK_IDS = ["trash", "template"];

  const TEXT_ROLES = ["undo", "redo", "cut", "copy", "paste", "selectAll"];

  function separator() {
    return { type: "separator" };
  }

  function resolveContext(node) {
    let current = node;
    while (current) {
      for (const context of CONTEXTS) {
        if (typeof current.matches === "function" && current.matches(context.selector)) {
          return { id: context.id, element: current };
        }
      }
      current = current.parentElement;
    }
    return null;
  }

  function notebookItems({ book, isDefault = false } = {}) {
    if (!book) {
      return [];
    }
    return [
      { id: "new-sub-notebook", label: "New Sub Notebook" },
      { id: "notebook-settings", label: "Notebook Settings…" },
      separator(),
      { id: "delete-notebook", label: "Delete Notebook", enabled: !isDefault },
    ];
  }

  function moveTargets(note, notebooks) {
    return (notebooks ?? []).filter(
      (book) => book && book._id !== note.bookId && !PSEUDO_BOOK_IDS.includes(book._id),
    );
  }

  function noteItems({ note, notebooks = [], hasRevisions = false } = {}) {
    if (!note) {
      return [];
    }
    const trashed = PSEUDO_BOOK_IDS.includes(note.bookId);
    const targets = moveTargets(note, notebooks);

    return [
      {
        id: "move-note",
        label: "Move to Notebook",
        enabled: !trashed && targets.length > 0,
        submenu: targets.map((book) => ({
          id: `move-note:${book._id}`,
          label: book.name,
        })),
      },
      { id: "duplicate-note", label: "Duplicate Note", enabled: !trashed },
      { id: "pin-note", label: note.pinned ? "Unpin Note" : "Pin Note", enabled: !trashed },
      // A note that never had history has nothing to show, so the entry only
      // exists once a snapshot does.
      ...(hasRevisions ? [{ id: "show-revisions", label: "Revisions\u2026" }] : []),
      { id: "copy-note-link", label: "Copy Note Link" },
      separator(),
      { id: "trash-note", label: "Move to Trash", enabled: !trashed },
    ];
  }

  function tagItems({ tag, noteHasTag = false } = {}) {
    if (!tag) {
      return [];
    }
    return [
      { id: `filter-tag:${tag._id}`, label: "Filter by Tag" },
      { id: `tag-settings:${tag._id}`, label: "Tag Settings\u2026" },
      separator(),
      { id: `remove-tag:${tag._id}`, label: "Remove Tag", enabled: Boolean(noteHasTag) },
    ];
  }

  function textItems() {
    return [
      { role: "undo" },
      { role: "redo" },
      separator(),
      { role: "cut" },
      { role: "copy" },
      { role: "paste" },
      separator(),
      { role: "selectAll" },
    ];
  }

  function previewItems() {
    return [{ role: "copy" }, separator(), { role: "selectAll" }];
  }

  function buildMenu({ context, data = {} } = {}) {
    switch (context) {
      case "notebook":
        return { items: notebookItems(data) };
      case "note":
        return { items: noteItems(data) };
      case "tag":
        return { items: tagItems(data) };
      case "editor":
        return { items: textItems() };
      case "preview":
        return { items: previewItems() };
      default:
        return { items: [] };
    }
  }

  const api = {
    CONTEXTS,
    TEXT_ROLES,
    buildMenu,
    notebookItems,
    noteItems,
    previewItems,
    resolveContext,
    tagItems,
    textItems,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyContextMenu = api;
  }
})(typeof window !== "undefined" ? window : undefined);
