const assert = require("node:assert/strict");
const test = require("node:test");

const { applyFormat, buildMenu } = require("../src/menu/menu.model");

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
