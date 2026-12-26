const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.join(__dirname, "..", "..");

const views = {
  editor: require("../../src/editor/editor.view"),
  library: require("../../src/library/library.view"),
  menu: require("../../src/menu/menu.view"),
  notes: require("../../src/notes/notes.view"),
  palette: require("../../src/palette/palette.view"),
  plugins: require("../../src/plugins/plugins.view"),
  preview: require("../../src/preview/preview.view"),
  revisions: require("../../src/notes/revisions.view"),
  tags: require("../../src/tags/tags.view"),
  transfer: require("../../src/transfer/transfer.view"),
};

const apis = {
  notes: require("../../src/notes/notes.api"),
  notebooks: require("../../src/notebooks/notebooks.api"),
  tags: require("../../src/tags/tags.api"),
  templates: require("../../src/templates/templates.api"),
  transfer: require("../../src/transfer/transfer.api"),
};

test("every renderer feature view exposes a mount contract", () => {
  for (const [name, view] of Object.entries(views)) {
    assert.equal(typeof view.mount, "function", `${name} exposes mount`);
  }
});

test("the library view owns the status filter labels", () => {
  assert.deepEqual(
    views.library.STATUS_ITEMS.map((item) => item.value),
    ["active", "onHold", "completed", "dropped"],
  );
});

test("renderer feature apis expose bridge-backed functions", () => {
  for (const [name, api] of Object.entries(apis)) {
    const functions = Object.values(api).filter((value) => typeof value === "function");
    assert.ok(functions.length > 0, `${name} exposes at least one function`);
  }
});

test("format menu ids dispatch through the shared transform map", () => {
  const renderer = fs.readFileSync(path.join(ROOT, "src", "app", "renderer.js"), "utf8");
  const editor = fs.readFileSync(path.join(ROOT, "src", "editor", "editor.view.js"), "utf8");

  assert.match(renderer, /appMenu\.formatAction\(/);
  assert.match(renderer, /views\.editor\.formatLines\(/);
  assert.match(renderer, /views\.editor\.insertTemplate\(/);

  assert.match(editor, /appMenu\.applyLinePrefix\(/);
  assert.match(editor, /appMenu\.insertBlock\(/);
});

test("the note list sorts through the shared comparator and remembers the choice", () => {
  const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");

  assert.match(read("src", "notes", "notes.view.js"), /noteComparator\(state\.sort\)/);
  assert.match(read("src", "menu", "menu.view.js"), /sort: state\.sort/);
  assert.match(read("src", "app", "renderer.js"), /sortFromMenuId\(/);
  assert.match(read("src", "app", "renderer.js"), /readSort\(localStorage\)/);
  assert.match(read("src", "app", "renderer.js"), /writeSort\(localStorage/);
});

test("folder import calls the bridge with the selected notebook and reports the S6 summary", () => {
  const renderer = fs.readFileSync(path.join(ROOT, "src", "app", "renderer.js"), "utf8");

  assert.match(renderer, /case "import-folder":/);
  assert.match(renderer, /transferApi\.importFolder\(\{ bookId \}\)/);
  assert.ok(
    renderer.includes('`Imported ${notes.length} note${notes.length === 1 ? "" : "s"}`'),
    "the success status starts with the S6 wording",
  );
  assert.ok(
    renderer.includes('` into ${notebooks.length} notebook${notebooks.length === 1 ? "" : "s"}`'),
    "the success status counts the notebooks",
  );
  assert.ok(
    renderer.includes("(${skipped.length} skipped)"),
    "skipped entries are appended in parentheses",
  );
});

test("the single-file import paths keep their bridge calls and status messages", () => {
  const renderer = fs.readFileSync(path.join(ROOT, "src", "app", "renderer.js"), "utf8");

  assert.match(renderer, /case "import-markdown":\s*\n\s*return importNotes\("markdown"\);/);
  assert.match(renderer, /case "import-html":\s*\n\s*return importNotes\("html"\);/);
  assert.match(renderer, /transferApi\.importMarkdown\(\{ bookId \}\)/);
  assert.match(renderer, /transferApi\.importHtml\(\{ bookId \}\)/);
  assert.ok(renderer.includes('setStatus("Import canceled", "info")'));
  assert.ok(renderer.includes('`Imported ${notes.length} note${notes.length === 1 ? "" : "s"}`'));
});

test("library view exposes notebook workspace detail affordance and breadcrumb", () => {
  const library = fs.readFileSync(path.join(ROOT, "src", "library", "library.view.js"), "utf8");

  assert.match(library, /notebook-detail/);
  assert.match(library, /Detail \\u203a/);
  assert.match(library, /Open notebook details:/);
  assert.match(library, /workspace-breadcrumb/);
  assert.match(library, /Back to library/);
  assert.match(library, /openNotebookWorkspace/);
  assert.match(library, /closeNotebookWorkspace/);
});

test("workspace renders scoped counts and derived tags for the active notebook", () => {
  const library = fs.readFileSync(path.join(ROOT, "src", "library", "library.view.js"), "utf8");

  assert.match(library, /notesInBookScope/);
  assert.match(library, /countByStatus\(scoped\)/);
  assert.match(library, /countByTag\(scoped\)/);
  assert.match(library, /usedTagIds/);
  assert.match(library, /workspaceTags/);
});

test("workspace drills down into a child notebook from its own detail affordance", () => {
  const library = fs.readFileSync(path.join(ROOT, "src", "library", "library.view.js"), "utf8");

  assert.match(library, /const children = state\.notebooks\.filter\(\(book\) => book\.parentBookId === rootId\)/);
  assert.match(library, /children\.map\(\(book\) => notebookRow/);
  assert.match(library, /actions\.openNotebookWorkspace\(book\._id\)/);
});

test("renderer wires notebook workspace state and escape exit", () => {
  const renderer = fs.readFileSync(path.join(ROOT, "src", "app", "renderer.js"), "utf8");

  assert.match(renderer, /notebookWorkspaceId: undefined/);
  assert.match(renderer, /async function openNotebookWorkspace/);
  assert.match(renderer, /async function closeNotebookWorkspace/);
  assert.match(renderer, /notebookScopeIds/);
  assert.match(renderer, /Escape/);
  assert.match(renderer, /closeNotebookWorkspace\(\)\.catch\(reportError\)/);
});

test("notes view filters by workspace scope including descendant notebooks", () => {
  const notes = fs.readFileSync(path.join(ROOT, "src", "notes", "notes.view.js"), "utf8");

  assert.match(notes, /notebookWorkspaceId/);
  assert.match(notes, /scopeBookIds/);
  assert.match(notes, /notebookScopeIds/);
});
