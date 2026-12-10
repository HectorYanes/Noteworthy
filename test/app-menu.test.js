const assert = require("node:assert/strict");
const test = require("node:test");

const {
  CALLOUT_TYPES,
  FORMAT_CALLOUTS,
  FORMAT_PREFIXES,
  TABLE_TEMPLATE,
  applyFormat,
  applyLinePrefix,
  buildMenu,
  calloutBlock,
  formatAction,
  insertBlock,
  sortFromMenuId,
} = require("../src/menu/menu.model");

function group(menu, id) {
  return menu.find((entry) => entry.id === id);
}

function itemsById(groupEntry) {
  return Object.fromEntries(
    groupEntry.items.filter((item) => item.id).map((item) => [item.id, item]),
  );
}

test("the menu exposes the Inkdrop-style top-level groups in order", () => {
  const menu = buildMenu();

  assert.deepEqual(
    menu.map((entry) => entry.label),
    ["File", "Edit", "Format", "View", "Navigate", "Plugins", "Window", "Help"],
  );
});

test("file actions that need a note are disabled without a selection", () => {
  const withoutNote = itemsById(group(buildMenu({ hasNote: false }), "file"));
  const withNote = itemsById(group(buildMenu({ hasNote: true }), "file"));

  assert.equal(Boolean(withoutNote["export-markdown"].disabled), true);
  assert.equal(Boolean(withoutNote["export-pdf"].disabled), true);
  assert.equal(Boolean(withoutNote["print-note"].disabled), true);
  assert.equal(Boolean(withoutNote["duplicate-note"].disabled), true);
  assert.equal(Boolean(withNote["duplicate-note"].disabled), false);
  assert.equal(Boolean(withNote["export-markdown"].disabled), false);
  assert.equal(Boolean(withoutNote["new-note"].disabled), false);
});

test("the file menu offers folder import right after the single-file imports", () => {
  const file = group(buildMenu({}), "file");
  const ids = file.items.filter((item) => item.id).map((item) => item.id);
  const folder = itemsById(file)["import-folder"];

  assert.ok(folder, "the file menu has an import-folder entry");
  assert.deepEqual(ids.slice(0, 5), [
    "new-note",
    "duplicate-note",
    "import-markdown",
    "import-html",
    "import-folder",
  ]);
  assert.equal(folder.label, "Import Folder…");
  assert.equal(folder.shortcut, undefined, "folder import has no accelerator");
  assert.equal(folder.submenu, undefined, "folder import is not a submenu");
  assert.equal(Boolean(folder.disabled), false, "folder import works without a note");
});

test("edit and format actions are disabled without a note", () => {
  const menu = buildMenu({ hasNote: false });
  const edit = itemsById(group(menu, "edit"));
  const format = itemsById(group(menu, "format"));

  assert.equal(Boolean(edit["undo"].disabled), true);
  assert.equal(Boolean(edit["copy"].disabled), true);
  assert.equal(Boolean(format["format-bold"].disabled), true);
});

test("view marks the current editor mode, theme, and distraction state", () => {
  const view = itemsById(
    group(
      buildMenu({ editorMode: "view", themeMode: "dark", distractionFree: true }),
      "view",
    ),
  );

  assert.equal(view["mode-view"].checked, true);
  assert.equal(view["mode-edit"].checked, false);
  assert.equal(view["mode-split"].checked, false);
  assert.equal(view["distraction-free"].checked, true);
  assert.equal(view["theme"].submenu.find((item) => item.id === "theme-dark").checked, true);
  assert.equal(view["theme"].submenu.find((item) => item.id === "theme-light").checked, false);
});

test("view marks the sidebar toggle and shows its shortcut", () => {
  const open = itemsById(group(buildMenu({}), "view"));
  const hidden = itemsById(group(buildMenu({ sidebarVisible: false }), "view"));

  assert.equal(open["toggle-sidebar"].checked, true);
  assert.equal(open["toggle-sidebar"].label, "Toggle Sidebar");
  assert.equal(open["toggle-sidebar"].shortcut, "Ctrl+/");
  assert.equal(hidden["toggle-sidebar"].checked, false);
  assert.equal(
    itemsById(group(buildMenu({ isMac: true }), "view"))["toggle-sidebar"].shortcut,
    "⌘/",
  );
});

test("navigate lists all notes and every notebook with the active filter marked", () => {
  const navigate = group(
    buildMenu({
      notebooks: [
        { _id: "book:inbox", name: "Inbox" },
        { _id: "book:learn", name: "Learn" },
      ],
      filterKind: "book",
      filterValue: "book:learn",
    }),
    "navigate",
  );

  const allNotes = navigate.items.find((item) => item.id === "navigate-all");
  const learn = navigate.items.find((item) => item.id === "navigate-book:book:learn");
  const inbox = navigate.items.find((item) => item.id === "navigate-book:book:inbox");

  assert.equal(allNotes.checked, false);
  assert.equal(learn.checked, true);
  assert.equal(inbox.checked, false);
});

test("plugins render as non-actionable entries that reflect their state", () => {
  const plugins = group(
    buildMenu({
      plugins: [
        { name: "smoke", version: "0.0.1", active: true },
        { name: "broken", version: "1.0.0", active: false, error: "boom" },
      ],
    }),
    "plugins",
  );

  assert.equal(plugins.items.length, 2);
  assert.equal(plugins.items[0].checked, true);
  assert.equal(plugins.items[1].checked, false);
  assert.match(plugins.items[1].label, /broken/);
  assert.match(plugins.items[1].label, /boom/);
  assert.equal(plugins.items[0].disabled, true);

  const empty = group(buildMenu({ plugins: [] }), "plugins");
  assert.equal(empty.items[0].disabled, true);
  assert.match(empty.items[0].label, /no plugins/i);
});

test("applyFormat wraps the selection and keeps the selected text active", () => {
  assert.deepEqual(applyFormat("hello world", 6, 11, "**", "**", ""), {
    value: "hello **world**",
    selectionStart: 8,
    selectionEnd: 13,
  });

  assert.deepEqual(applyFormat("", 0, 0, "[", "](url)", "text"), {
    value: "[text](url)",
    selectionStart: 1,
    selectionEnd: 5,
  });
});

test("applyLinePrefix prefixes the current line when nothing is selected", () => {
  assert.deepEqual(applyLinePrefix("hello", 2, 2, "## "), {
    value: "## hello",
    selectionStart: 0,
    selectionEnd: 8,
  });
});

test("applyLinePrefix prefixes every line the selection touches", () => {
  assert.deepEqual(applyLinePrefix("one\ntwo", 0, 7, "- "), {
    value: "- one\n- two",
    selectionStart: 0,
    selectionEnd: 11,
  });

  assert.deepEqual(applyLinePrefix("a\nbb\nc", 3, 4, "> "), {
    value: "a\n> bb\nc",
    selectionStart: 2,
    selectionEnd: 6,
  });
});

test("applyLinePrefix toggles off when every line already carries it", () => {
  assert.deepEqual(applyLinePrefix("- one\n- two", 0, 11, "- "), {
    value: "one\ntwo",
    selectionStart: 0,
    selectionEnd: 7,
  });

  assert.deepEqual(applyLinePrefix("- one\n- two", 2, 2, "- "), {
    value: "one\n- two",
    selectionStart: 0,
    selectionEnd: 3,
  });
});

test("applyLinePrefix adds the prefix when only some lines carry it", () => {
  assert.deepEqual(applyLinePrefix("- one\ntwo", 0, 11, "- "), {
    value: "- - one\n- two",
    selectionStart: 0,
    selectionEnd: 13,
  });
});

test("applyLinePrefix clamps a selection past the end", () => {
  assert.deepEqual(applyLinePrefix("one", 99, 120, "1. "), {
    value: "1. one",
    selectionStart: 0,
    selectionEnd: 6,
  });
});

test("insertBlock starts the block on its own line and selects the placeholder", () => {
  const result = insertBlock("hello", 5, 5, TABLE_TEMPLATE, { select: "Column" });

  assert.equal(result.value, `hello\n${TABLE_TEMPLATE}`);
  assert.equal(
    result.value.slice(result.selectionStart, result.selectionEnd),
    "Column",
  );
});

test("insertBlock replaces the selected text and keeps the surrounding lines", () => {
  const result = insertBlock("a\nold\nb", 2, 5, "| x |");

  assert.equal(result.value, "a\n| x |\nb");
  assert.equal(result.selectionStart, 7);
  assert.equal(result.selectionEnd, 7);
});

test("insertBlock leaves a caret at the end when no placeholder is given", () => {
  const result = insertBlock("", 0, 0, calloutBlock("NOTE"));

  assert.equal(result.value, "> [!NOTE]\n> ");
  assert.equal(result.selectionStart, result.value.length);
  assert.equal(result.selectionEnd, result.value.length);
});

test("the table and callout templates carry the syntax the renderer reads", () => {
  assert.equal(TABLE_TEMPLATE, "| Column | Column |\n| --- | --- |\n| Cell | Cell |");
  assert.equal(calloutBlock("TIP"), "> [!TIP]\n> ");
  assert.deepEqual(CALLOUT_TYPES, ["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"]);
});

test("the format menu exposes headings, lists, blockquote, table and callouts", () => {
  const format = itemsById(group(buildMenu({ hasNote: true }), "format"));

  assert.deepEqual(
    format["format-heading"].submenu.map((item) => item.id),
    ["format-heading-1", "format-heading-2", "format-heading-3", "format-heading-4"],
  );
  assert.deepEqual(
    format["format-list"].submenu.map((item) => item.id),
    ["format-bullet-list", "format-numbered-list", "format-task-list"],
  );
  assert.equal(format["format-blockquote"].label, "Blockquote");
  assert.equal(format["format-table"].label, "Table");
  assert.deepEqual(
    format["format-callout"].submenu.map((item) => item.id),
    [
      "format-callout-note",
      "format-callout-tip",
      "format-callout-important",
      "format-callout-warning",
      "format-callout-caution",
    ],
  );
});

test("every new format entry is disabled without a note", () => {
  const format = itemsById(group(buildMenu({}), "format"));

  for (const id of [
    "format-heading",
    "format-list",
    "format-blockquote",
    "format-table",
    "format-callout",
  ]) {
    assert.equal(format[id].disabled, true, `${id} is disabled`);
    for (const child of format[id].submenu ?? []) {
      assert.equal(child.disabled, true, `${child.id} is disabled`);
    }
  }

  const enabled = itemsById(group(buildMenu({ hasNote: true }), "format"));
  assert.equal(enabled["format-table"].disabled, false);
  assert.equal(enabled["format-callout"].submenu[0].disabled, false);
});

function flatten(items) {
  return items.flatMap((item) => [item, ...flatten(item.submenu ?? [])]);
}

test("the prefix map covers headings 1-4 and the three list kinds", () => {
  assert.deepEqual(FORMAT_PREFIXES, {
    "format-heading-1": "# ",
    "format-heading-2": "## ",
    "format-heading-3": "### ",
    "format-heading-4": "#### ",
    "format-bullet-list": "- ",
    "format-numbered-list": "1. ",
    "format-task-list": "- [ ] ",
    "format-blockquote": "> ",
  });

  assert.deepEqual(Object.values(FORMAT_CALLOUTS), [
    "NOTE",
    "TIP",
    "IMPORTANT",
    "WARNING",
    "CAUTION",
  ]);
});

test("every block format entry maps to a transform and nothing is dead", () => {
  const all = flatten(group(buildMenu({ hasNote: true }), "format").items);
  const ids = all.map((item) => item.id).filter(Boolean);
  const containers = ["format-heading", "format-list", "format-callout"];
  const mapped = [
    ...Object.keys(FORMAT_PREFIXES),
    ...Object.keys(FORMAT_CALLOUTS),
    "format-table",
  ];

  for (const id of mapped) {
    assert.ok(ids.includes(id), `${id} is reachable in the menu`);
  }

  for (const id of ids) {
    if (containers.includes(id)) {
      continue;
    }
    if (["format-bold", "format-italic", "format-code", "format-link"].includes(id)) {
      continue;
    }
    assert.ok(mapped.includes(id), `${id} has a transform`);
  }
});

test("every format id resolves to the transform that inserts its syntax", () => {
  for (const [id, prefix] of Object.entries(FORMAT_PREFIXES)) {
    if (id === "format-task-list") {
      assert.deepEqual(formatAction(id), {
        kind: "prefix",
        prefix,
        pattern: /^\s*[-*+]\s\[[ xX]\]\s/,
      });
      continue;
    }
    assert.deepEqual(formatAction(id), { kind: "prefix", prefix });
  }

  for (const [id, type] of Object.entries(FORMAT_CALLOUTS)) {
    assert.deepEqual(formatAction(id), { kind: "block", block: `> [!${type}]\n> ` });
  }

  assert.deepEqual(formatAction("format-table"), {
    kind: "block",
    block: TABLE_TEMPLATE,
    select: "Column",
  });
  assert.equal(formatAction("format-bold"), null);
  assert.equal(formatAction("navigate-all"), null);
});

test("the task list format normalizes a checked item instead of doubling it", () => {
  const pattern = formatAction("format-task-list").pattern;

  assert.deepEqual(applyLinePrefix("- [x] done", 0, 0, "- [ ] ", pattern), {
    value: "- [ ] done",
    selectionStart: 0,
    selectionEnd: 10,
  });

  assert.deepEqual(applyLinePrefix("* [X] done", 0, 0, "- [ ] ", pattern), {
    value: "- [ ] done",
    selectionStart: 0,
    selectionEnd: 10,
  });

  assert.deepEqual(applyLinePrefix("- [ ] done", 0, 0, "- [ ] ", pattern), {
    value: "done",
    selectionStart: 0,
    selectionEnd: 4,
  });

  assert.deepEqual(applyLinePrefix("- [x] one\ntwo", 0, 11, "- [ ] ", pattern), {
    value: "- [ ] one\n- [ ] two",
    selectionStart: 0,
    selectionEnd: 19,
  });
});

test("a prefix with no pattern keeps the literal toggle", () => {
  assert.deepEqual(applyLinePrefix("- [ ] done", 0, 0, "- "), {
    value: "[ ] done",
    selectionStart: 0,
    selectionEnd: 8,
  });
});

test("the view menu offers the six note-list sort choices and marks the current one", () => {
  const view = itemsById(group(buildMenu({}), "view"));
  const ids = view["sort"].submenu.filter((item) => item.id).map((item) => item.id);

  assert.deepEqual(ids, [
    "sort-updated-desc",
    "sort-updated-asc",
    "sort-created-desc",
    "sort-created-asc",
    "sort-title-asc",
    "sort-title-desc",
  ]);
  assert.equal(
    view["sort"].submenu.find((item) => item.id === "sort-updated-desc").checked,
    true,
  );

  const byTitle = itemsById(group(buildMenu({ sort: { field: "title", direction: "desc" } }), "view"));
  assert.equal(byTitle["sort"].submenu.find((item) => item.id === "sort-title-desc").checked, true);
  assert.equal(byTitle["sort"].submenu.find((item) => item.id === "sort-updated-desc").checked, false);
});

test("sort menu ids resolve back to a sort and unknown ids do not", () => {
  assert.deepEqual(sortFromMenuId("sort-created-asc"), { field: "created", direction: "asc" });
  assert.deepEqual(sortFromMenuId("sort-title-desc"), { field: "title", direction: "desc" });
  assert.equal(sortFromMenuId("sort-bogus-asc"), null);
  assert.equal(sortFromMenuId("format-bold"), null);
  assert.equal(sortFromMenuId(undefined), null);
});

test("the Edit menu can copy a note link, and only with a note", () => {
  const withoutNote = itemsById(group(buildMenu(), "edit"));
  assert.equal(withoutNote["copy-note-link"].label, "Copy Note Link");
  assert.equal(withoutNote["copy-note-link"].disabled, true);

  const withNote = itemsById(group(buildMenu({ hasNote: true }), "edit"));
  assert.equal(withNote["copy-note-link"].disabled, false);
});
