const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { readStyles } = require("../support/css");

const HTML = fs.readFileSync(path.join(__dirname, "..", "..", "src", "app", "renderer.html"), "utf8");
const CSS = readStyles();

function element(id) {
  const match = HTML.match(new RegExp(`<div[^>]*id="${id}"[\\s\\S]*?>`, "i"));
  assert.ok(match, `${id} exists`);
  return match[0];
}

// Only a rule whose selector starts its line counts, so a layout override such
// as `html[data-layout="distraction-free"] .note-list` cannot stand in for the
// base panel rule.
function ruleBlock(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const block = CSS.match(new RegExp(`^${escaped}\\s*\\{([\\s\\S]*?)\\}`, "m"));
  assert.ok(block, `${selector} has a rule block`);
  return block[1];
}

test("the layout model boots before the stylesheet and the first paint", () => {
  const model = HTML.indexOf("../layout/layout.model.js");
  const boot = HTML.indexOf("../layout/layout.boot.js");
  const stylesheet = HTML.indexOf("./styles/tokens.css");
  const renderer = HTML.indexOf("./renderer.js");
  const view = HTML.indexOf("../layout/layout.view.js");

  assert.ok(model > 0, "layout model is loaded");
  assert.ok(boot > model, "layout boot follows the model");
  assert.ok(boot < stylesheet, "layout boot runs before the stylesheet");
  assert.ok(view > 0 && view < renderer, "layout view loads before the renderer entry");
});

test("both panels expose a focusable vertical separator", () => {
  for (const [id, min, max] of [
    ["sidebar-resizer", "170", "500"],
    ["note-list-resizer", "220", "500"],
  ]) {
    const markup = element(id);
    assert.match(markup, /class="panel-resizer"/, `${id} uses the resizer class`);
    assert.match(markup, /role="separator"/, `${id} is a separator`);
    assert.match(markup, /aria-orientation="vertical"/, `${id} is vertical`);
    assert.match(markup, /tabindex="0"/, `${id} is focusable`);
    assert.match(markup, new RegExp(`aria-valuemin="${min}"`), `${id} declares its minimum`);
    assert.match(markup, new RegExp(`aria-valuemax="${max}"`), `${id} declares its maximum`);
    assert.match(markup, /aria-valuenow="\d+"/, `${id} declares its current width`);
  }
});

test("the app grid reads the panel width variables", () => {
  const block = CSS.match(/\.app\s*\{([\s\S]*?)\}/);
  assert.ok(block, ".app exists");
  assert.match(block[1], /var\(--sidebar-width/, "sidebar width variable drives the grid");
  assert.match(block[1], /var\(--note-list-width/, "note list width variable drives the grid");
});

test("the app grid bounds its single row to the viewport", () => {
  assert.match(
    ruleBlock(".app"),
    /grid-template-rows:\s*minmax\(\s*0\s*,\s*1fr\s*\)/,
    "the implicit row cannot grow past the window height",
  );
});

test("both flex panels can shrink below their content", () => {
  for (const selector of [".sidebar", ".note-list"]) {
    assert.match(ruleBlock(selector), /min-height:\s*0\b/, `${selector} may shrink below its content`);
  }
});

test("#notes takes the remaining height in the note list", () => {
  const block = ruleBlock("#notes");
  assert.match(block, /flex:\s*1\b/, "#notes grows into the space the header leaves");
  assert.match(block, /min-height:\s*0\b/, "#notes may shrink below its content and scroll");
});

test("the three layouts replace the old distraction class", () => {
  assert.match(CSS, /html\[data-layout="slim"\] \.app/, "slim layout hides the sidebar");
  assert.match(CSS, /html\[data-layout="distraction-free"\] \.app/, "distraction-free collapses to the editor");
  assert.match(
    CSS,
    /html\[data-layout="distraction-free"\] \.note-list/,
    "distraction-free hides the note list",
  );
  assert.doesNotMatch(CSS, /\.app\.distraction\b/, "the old distraction class is gone");
});

test("resizer styling keeps the drag affordance and the focus ring", () => {
  const block = CSS.match(/\.panel-resizer\s*\{([\s\S]*?)\}/);
  assert.ok(block, ".panel-resizer exists");
  assert.match(block[1], /cursor: col-resize/, "the handle shows a column cursor");
  assert.match(block[1], /position: absolute/, "the handle overlays the panel edge");
  assert.match(CSS, /\.panel-resizer:focus-visible/, "the handle keeps a visible focus state");
  assert.match(CSS, /html\.resizing/, "dragging suppresses text selection");
});

test("the note-list header exposes a panel toggle before the notebook title", () => {
  const title = HTML.match(/<div class="note-list-title">([\s\S]*?)<div class="note-list-actions">/);
  assert.ok(title, "note-list title row exists");
  const block = title[1];
  const toggleIndex = block.indexOf('id="panel-toggle"');
  const nameIndex = block.indexOf('id="notebook-title"');
  assert.ok(toggleIndex >= 0, "panel toggle exists in the title row");
  assert.ok(toggleIndex < nameIndex, "panel toggle sits before the notebook title");

  const toggle = block.match(/<button[^>]*id="panel-toggle"[\s\S]*?<\/button>/);
  assert.ok(toggle, "panel toggle is a button");
  assert.match(toggle[0], /aria-label="Toggle notebooks panel"/);
  assert.match(toggle[0], /aria-pressed="(true|false)"/);
  assert.match(toggle[0], /class="[^"]*\bicon-button\b[^"]*\bpanel-toggle\b/);
});

test("the renderer wires the preferences button and both panel toggle buttons", () => {
  const renderer = fs.readFileSync(
    path.join(__dirname, "..", "..", "src", "app", "renderer.js"),
    "utf8",
  );
  assert.match(renderer, /function syncPanelToggle/);
  assert.match(renderer, /views\.layout\.toggleSidebar\(\);\n\s*syncPanelToggle\(\);/);
  assert.match(renderer, /function syncPanelToggle[\s\S]*?elements\.panelToggle\?\.setAttribute\("aria-pressed"/);
  assert.match(renderer, /function syncPanelToggle[\s\S]*?elements\.panelToggleEditor\?\.setAttribute\("aria-pressed"/);
  assert.match(renderer, /elements\.panelToggle\?\.addEventListener\("click"[\s\S]*toggleSidebar\(\)/);
  assert.match(renderer, /elements\.panelToggleEditor\?\.addEventListener\("click"[\s\S]*toggleSidebar\(\)/);
  assert.match(
    renderer,
    /elements\.preferencesButton\?\.addEventListener\("click"[\s\S]*api\.openPreferences\(\)/,
  );
});

test("the panel toggle shows an active border when the notebooks panel is visible", () => {
  assert.match(CSS, /\.panel-toggle\[aria-pressed="true"\]/);
  assert.match(CSS, /\.panel-toggle\[aria-pressed="true"\]\s*\{[\s\S]*?border-color/);
});

test("the editor exposes a distraction-free-only panel toggle outside the editor panel", () => {
  const main = HTML.match(/<main class="editor">([\s\S]*?)<\/main>/);
  assert.ok(main, "editor main exists");
  const mainBlock = main[1];

  const toggle = mainBlock.match(/<button[^>]*id="panel-toggle-editor"[\s\S]*?<\/button>/);
  assert.ok(toggle, "editor panel toggle exists in markup");
  assert.match(toggle[0], /aria-label="Toggle notebooks panel"/);
  assert.match(toggle[0], /aria-pressed="(true|false)"/);
  assert.match(toggle[0], /title="Toggle notebooks panel"/);
  assert.match(toggle[0], /class="[^"]*\bicon-button\b[^"]*\bpanel-toggle\b[^"]*\bpanel-toggle-editor\b/);

  const panelStart = mainBlock.indexOf('<section id="editor-panel"');
  const toggleIndex = mainBlock.indexOf('id="panel-toggle-editor"');
  assert.ok(panelStart >= 0, "editor panel exists");
  assert.ok(toggleIndex >= 0 && toggleIndex < panelStart, "editor panel toggle sits before the editor panel");

  const panel = mainBlock.match(/<section[^>]*id="editor-panel"[\s\S]*?<\/section>/);
  assert.ok(panel, "editor panel markup exists");
  assert.doesNotMatch(panel[0], /id="panel-toggle-editor"/, "editor panel toggle is not inside the editor panel");
});

test("the editor panel toggle fallback is hidden by default and visible only in distraction-free", () => {
  const base = ruleBlock(".panel-toggle-editor");
  assert.match(base, /display:\s*none\b/, "editor panel toggle is hidden by default");

  const distractionOnly = CSS.match(
    /html\[data-layout="distraction-free"\]\s+\.panel-toggle-editor\s*\{([\s\S]*?)\}/,
  );
  assert.ok(distractionOnly, "distraction-free rule for editor panel toggle exists");
  assert.match(distractionOnly[1], /display:\s*(inline-grid|grid)\b/, "editor panel toggle is shown in distraction-free");
});

test("notebook detail pill swaps with the count on hover and stays focus-visible", () => {
  assert.match(CSS, /\.notebook-detail\s*\{[\s\S]*?display:\s*none/);
  assert.match(CSS, /\.notebook-row:hover\s+\.notebook-detail[\s\S]*?display:\s*inline-flex/);
  assert.match(CSS, /\.notebook-row:focus-within\s+\.notebook-detail/);
  assert.match(CSS, /\.notebook-row:hover\s+\.notebook-item\s+\.sidebar-count[\s\S]*?display:\s*none/);
  assert.match(CSS, /\.notebook-row:focus-within\s+\.notebook-item\s+\.sidebar-count/);
  assert.match(CSS, /\.notebook-detail:focus-visible/);
});

test("workspace breadcrumb and view containers have layout styles", () => {
  assert.match(CSS, /\.workspace-breadcrumb\s*\{/);
  assert.match(CSS, /\.workspace-breadcrumb-link\s*\{/);
  assert.match(CSS, /\.library-view,\s*\.workspace-view\s*\{[\s\S]*?display:\s*flex/);
});
