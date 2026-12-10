(function (global) {
  "use strict";

  function separator() {
    return { type: "separator" };
  }

  function shortcutLabel(isMac, key) {
    if (isMac) {
      return key === "shift+d" ? "⇧⌘D" : `⌘${key.toUpperCase()}`;
    }
    return key === "shift+d" ? "Ctrl+Shift+D" : `Ctrl+${key.toUpperCase()}`;
  }

  // The six choices the reference offers: created, updated and title, each in
  // both directions. Pinned notes stay on top whatever the choice is.
  const SORT_CHOICES = [
    { field: "updated", direction: "desc", label: "Updated (Newest First)" },
    { field: "updated", direction: "asc", label: "Updated (Oldest First)" },
    { field: "created", direction: "desc", label: "Created (Newest First)" },
    { field: "created", direction: "asc", label: "Created (Oldest First)" },
    { field: "title", direction: "asc", label: "Title (A\u2013Z)" },
    { field: "title", direction: "desc", label: "Title (Z\u2013A)" },
  ];

  function sortFromMenuId(id) {
    const match = /^sort-(updated|created|title)-(asc|desc)$/.exec(String(id ?? ""));
    return match ? { field: match[1], direction: match[2] } : null;
  }

  function buildMenu({
    isMac = false,
    editorMode = "split",
    themeMode = "system",
    sidebarVisible = true,
    distractionFree = false,
    hasNote = false,
    filterKind = "all",
    filterValue = undefined,
    sort = { field: "updated", direction: "desc" },
    notebooks = [],
    plugins = [],
  } = {}) {
    const noNote = !hasNote;

    const file = [
      { id: "new-note", label: "New Note" },
      { id: "duplicate-note", label: "Duplicate Note", disabled: noNote },
      separator(),
      { id: "import-markdown", label: "Import Markdown…" },
      { id: "import-html", label: "Import HTML…" },
      { id: "import-folder", label: "Import Folder…" },
      separator(),
      { id: "export-markdown", label: "Export Markdown…", disabled: noNote },
      { id: "export-html", label: "Export HTML…", disabled: noNote },
      { id: "export-pdf", label: "Export PDF…", disabled: noNote },
      { id: "print-note", label: "Print…", disabled: noNote },
    ];

    const edit = [
      { id: "undo", label: "Undo", disabled: noNote },
      { id: "redo", label: "Redo", disabled: noNote },
      separator(),
      { id: "cut", label: "Cut", disabled: noNote },
      { id: "copy", label: "Copy", disabled: noNote },
      { id: "select-all", label: "Select All", disabled: noNote },
      separator(),
      { id: "copy-note-link", label: "Copy Note Link", disabled: noNote },
    ];

    const format = [
      { id: "format-bold", label: "Bold", disabled: noNote },
      { id: "format-italic", label: "Italic", disabled: noNote },
      { id: "format-code", label: "Inline Code", disabled: noNote },
      { id: "format-link", label: "Link", disabled: noNote },
      separator(),
      {
        id: "format-heading",
        label: "Heading",
        disabled: noNote,
        submenu: [1, 2, 3, 4].map((level) => ({
          id: `format-heading-${level}`,
          label: `Heading ${level}`,
          disabled: noNote,
        })),
      },
      {
        id: "format-list",
        label: "List",
        disabled: noNote,
        submenu: [
          { id: "format-bullet-list", label: "Bulleted List", disabled: noNote },
          { id: "format-numbered-list", label: "Numbered List", disabled: noNote },
          { id: "format-task-list", label: "Task List", disabled: noNote },
        ],
      },
      { id: "format-blockquote", label: "Blockquote", disabled: noNote },
      { id: "format-table", label: "Table", disabled: noNote },
      {
        id: "format-callout",
        label: "Callout",
        disabled: noNote,
        submenu: CALLOUT_TYPES.map((type) => ({
          id: `format-callout-${type.toLowerCase()}`,
          label: type[0] + type.slice(1).toLowerCase(),
          disabled: noNote,
        })),
      },
    ];

    const view = [
      { id: "mode-edit", label: "Editor", checked: editorMode === "edit" },
      { id: "mode-split", label: "Split", checked: editorMode === "split" },
      { id: "mode-view", label: "Preview", checked: editorMode === "view" },
      separator(),
      {
        id: "toggle-mode",
        label: "Toggle Editor/Preview",
        shortcut: shortcutLabel(isMac, "e"),
      },
      separator(),
      {
        id: "distraction-free",
        label: "Distraction Free",
        checked: distractionFree,
        shortcut: shortcutLabel(isMac, "shift+d"),
      },
      {
        id: "toggle-sidebar",
        label: "Toggle Sidebar",
        checked: sidebarVisible,
        shortcut: shortcutLabel(isMac, "/"),
      },
      separator(),
      {
        id: "sort",
        label: "Sort Notes",
        submenu: SORT_CHOICES.map((choice) => ({
          id: `sort-${choice.field}-${choice.direction}`,
          label: choice.label,
          checked: sort.field === choice.field && sort.direction === choice.direction,
        })),
      },
      separator(),
      {
        id: "theme",
        label: "Theme",
        submenu: [
          { id: "theme-system", label: "System", checked: themeMode === "system" },
          { id: "theme-light", label: "Light", checked: themeMode === "light" },
          { id: "theme-dark", label: "Dark", checked: themeMode === "dark" },
        ],
      },
      separator(),
      { id: "preferences", label: "Preferences…" },
    ];

    const navigate = [
      {
        id: "palette-notes",
        label: "Toggle Palette",
        shortcut: shortcutLabel(isMac, "k"),
      },
      { id: "palette-commands", label: "Run Command…" },
      { id: "palette-notebooks", label: "Go to Notebook…" },
      { id: "palette-tags", label: "Search Tags…" },
      separator(),
      { id: "navigate-all", label: "All Notes", checked: filterKind === "all" },
    ];
    if (notebooks.length > 0) {
      navigate.push(separator());
      for (const notebook of notebooks) {
        navigate.push({
          id: `navigate-book:${notebook._id}`,
          label: notebook.name,
          checked: filterKind === "book" && filterValue === notebook._id,
        });
      }
    }

    const pluginItems =
      plugins.length === 0
        ? [{ id: "plugins-empty", label: "No plugins loaded", disabled: true }]
        : plugins.map((plugin) => ({
            id: `plugin:${plugin.name}`,
            label: plugin.error
              ? `${plugin.name} — ${plugin.error}`
              : `${plugin.name} ${plugin.version}`,
            checked: Boolean(plugin.active),
            disabled: true,
          }));

    const windowItems = [
      { id: "window-minimize", label: "Minimize" },
      { id: "window-toggle-devtools", label: "Toggle Developer Tools" },
      { id: "window-reload", label: "Reload" },
      separator(),
      { id: "window-close", label: "Close Window" },
    ];

    const help = [
      { id: "help-shortcuts", label: "Keyboard Shortcuts" },
      { id: "help-about", label: "About Noteworthy" },
    ];

    return [
      { id: "file", label: "File", items: file },
      { id: "edit", label: "Edit", items: edit },
      { id: "format", label: "Format", items: format },
      { id: "view", label: "View", items: view },
      { id: "navigate", label: "Navigate", items: navigate },
      { id: "plugins", label: "Plugins", items: pluginItems },
      { id: "window", label: "Window", items: windowItems },
      { id: "help", label: "Help", items: help },
    ];
  }

  function applyFormat(value, start, end, prefix, suffix = prefix, placeholder = "") {
    const text = String(value ?? "");
    const from = Math.max(0, Math.min(Number(start) || 0, text.length));
    const to = Math.max(from, Math.min(Number(end) || from, text.length));
    const selected = text.slice(from, to) || placeholder;
    const nextValue = text.slice(0, from) + prefix + selected + suffix + text.slice(to);

    return {
      value: nextValue,
      selectionStart: from + prefix.length,
      selectionEnd: from + prefix.length + selected.length,
    };
  }

  // Block-level formatting cannot wrap a selection the way applyFormat does: a
  // heading or a bullet is a line prefix. Applying the same prefix twice
  // restores the original text, so the menu entry behaves as a toggle. A
  // `pattern` names equivalents of the prefix that are not the literal string
  // (a checked task item still is one), and those normalize to `prefix`.
  function applyLinePrefix(value, start, end, prefix, pattern) {
    const text = String(value ?? "");
    const from = Math.max(0, Math.min(Number(start) || 0, text.length));
    const to = Math.max(from, Math.min(Number(end) || from, text.length));
    const lineStart = text.lastIndexOf("\n", from - 1) + 1;
    const newline = text.indexOf("\n", to);
    const lineEnd = newline === -1 ? text.length : newline;

    const marker = pattern instanceof RegExp ? pattern : null;
    const lines = text.slice(lineStart, lineEnd).split("\n");
    const allPrefixed = lines.every((line) => line.startsWith(prefix));
    const next = lines
      .map((line) => {
        if (allPrefixed) {
          return line.slice(prefix.length);
        }
        return marker ? prefix + line.replace(marker, "") : prefix + line;
      })
      .join("\n");

    return {
      value: text.slice(0, lineStart) + next + text.slice(lineEnd),
      selectionStart: lineStart,
      selectionEnd: lineStart + next.length,
    };
  }

  // Templates occupy whole lines, so the inserted block gets its own line
  // without eating the text around the caret.
  function insertBlock(value, start, end, block, { select } = {}) {
    const text = String(value ?? "");
    const from = Math.max(0, Math.min(Number(start) || 0, text.length));
    const to = Math.max(from, Math.min(Number(end) || from, text.length));

    const before = text.slice(0, from);
    const after = text.slice(to);
    const leading = before.length > 0 && !before.endsWith("\n") ? "\n" : "";
    const trailing = after.length > 0 && !after.startsWith("\n") ? "\n" : "";
    const blockStart = before.length + leading.length;
    const offset = select ? block.indexOf(select) : -1;

    return {
      value: before + leading + block + trailing + after,
      selectionStart: offset >= 0 ? blockStart + offset : blockStart + block.length,
      selectionEnd: offset >= 0 ? blockStart + offset + select.length : blockStart + block.length,
    };
  }

  const TABLE_TEMPLATE = "| Column | Column |\n| --- | --- |\n| Cell | Cell |";
  const CALLOUT_TYPES = ["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"];

  // Menu id to line prefix. The renderer dispatches on these keys, so a new
  // block format only has to land here and in the menu array below.
  const FORMAT_PREFIXES = {
    "format-heading-1": "# ",
    "format-heading-2": "## ",
    "format-heading-3": "### ",
    "format-heading-4": "#### ",
    "format-bullet-list": "- ",
    "format-numbered-list": "1. ",
    "format-task-list": "- [ ] ",
    "format-blockquote": "> ",
  };

  const FORMAT_CALLOUTS = Object.fromEntries(
    CALLOUT_TYPES.map((type) => [`format-callout-${type.toLowerCase()}`, type]),
  );

  // Prefixes whose existing form the line can already carry in another shape.
  const FORMAT_PATTERNS = {
    "format-task-list": /^\s*[-*+]\s\[[ xX]\]\s/,
  };

  function calloutBlock(type) {
    return `> [!${type}]\n> `;
  }

  // The renderer dispatches format ids through this map so the menu array and
  // the text transforms can never drift apart.
  function formatAction(id) {
    if (Object.hasOwn(FORMAT_PREFIXES, id)) {
      const pattern = FORMAT_PATTERNS[id];
      return pattern
        ? { kind: "prefix", prefix: FORMAT_PREFIXES[id], pattern }
        : { kind: "prefix", prefix: FORMAT_PREFIXES[id] };
    }
    if (Object.hasOwn(FORMAT_CALLOUTS, id)) {
      return { kind: "block", block: calloutBlock(FORMAT_CALLOUTS[id]) };
    }
    if (id === "format-table") {
      return { kind: "block", block: TABLE_TEMPLATE, select: "Column" };
    }
    return null;
  }

  const api = {
    CALLOUT_TYPES,
    FORMAT_CALLOUTS,
    FORMAT_PREFIXES,
    SORT_CHOICES,
    TABLE_TEMPLATE,
    applyFormat,
    applyLinePrefix,
    buildMenu,
    calloutBlock,
    formatAction,
    insertBlock,
    sortFromMenuId,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyAppMenu = api;
  }
})(typeof window !== "undefined" ? window : undefined);
