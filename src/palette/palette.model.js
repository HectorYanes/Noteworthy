(function (global) {
  "use strict";

  const SOURCES = {
    notes: "notes",
    commands: "commands",
    notebooks: "notebooks",
    tags: "tags",
  };

  const SOURCE_META = {
    [SOURCES.notes]: { label: "Notes", placeholder: "Search notes" },
    [SOURCES.commands]: { label: "Commands", placeholder: "Run command" },
    [SOURCES.notebooks]: { label: "Notebooks", placeholder: "Go to notebook" },
    [SOURCES.tags]: { label: "Tags", placeholder: "Search tags" },
  };

  const NO_RESULTS = "No results found";

  const KEYS = {
    cancel: "cancel",
    first: "first",
    last: "last",
    next: "next",
    prev: "prev",
    submit: "submit",
  };

  function resolvePaletteKey(input) {
    switch (input?.key) {
      case "Escape":
        return KEYS.cancel;
      case "Enter":
        // The reference maps enter plus ten modifier combinations to submit.
        return KEYS.submit;
      case "ArrowUp":
        return KEYS.prev;
      case "ArrowDown":
        return KEYS.next;
      case "Home":
        return KEYS.first;
      case "End":
        return KEYS.last;
      default:
        return undefined;
    }
  }

  function moveIndex(index, direction, length) {
    const size = Number(length) || 0;
    if (size <= 0) {
      return -1;
    }
    if (direction === KEYS.first) {
      return 0;
    }
    if (direction === KEYS.last) {
      return size - 1;
    }
    const current = Math.max(0, Math.min(Number(index) || 0, size - 1));
    if (direction === KEYS.next) {
      return Math.min(current + 1, size - 1);
    }
    if (direction === KEYS.prev) {
      return Math.max(current - 1, 0);
    }
    return current;
  }

  function filterByLabel(items, query) {
    const list = items ?? [];
    const needle = String(query ?? "").trim().toLowerCase();
    if (!needle) {
      return list;
    }
    return list.filter((item) => String(item?.label ?? "").toLowerCase().includes(needle));
  }

  function buildNoteItems(notes) {
    return (notes ?? []).map((note) => ({
      id: note._id,
      kind: "note",
      label: note.title || "Untitled",
    }));
  }

  function buildCommandItems(menu) {
    const items = [];

    function walk(entries, sectionLabel) {
      for (const entry of entries ?? []) {
        if (!entry || entry.type === "separator") {
          continue;
        }
        if (Array.isArray(entry.submenu)) {
          walk(entry.submenu, sectionLabel);
          continue;
        }
        if (entry.disabled) {
          continue;
        }
        const item = { id: entry.id, kind: "command", label: entry.label, detail: sectionLabel };
        if (entry.shortcut) {
          item.shortcut = entry.shortcut;
        }
        items.push(item);
      }
    }

    for (const section of menu ?? []) {
      walk(section.items, section.label);
    }
    return items;
  }

  function buildNotebookItems(notebooks) {
    return (notebooks ?? []).map((notebook) => ({
      id: notebook._id,
      kind: "notebook",
      label: notebook.name,
    }));
  }

  function buildTagItems(tags) {
    return (tags ?? []).map((tag) => ({
      id: tag._id,
      kind: "tag",
      label: tag.name,
    }));
  }

  const api = {
    KEYS,
    NO_RESULTS,
    SOURCES,
    SOURCE_META,
    buildCommandItems,
    buildNoteItems,
    buildNotebookItems,
    buildTagItems,
    filterByLabel,
    moveIndex,
    resolvePaletteKey,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyPalette = api;
  }
})(typeof window !== "undefined" ? window : undefined);
