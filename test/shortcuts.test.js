const assert = require("node:assert/strict");
const test = require("node:test");

const { ACTIONS, resolveShortcut } = require("../src/shortcuts/shortcuts");

test("uses the platform modifier for editor mode shortcuts", () => {
  assert.equal(resolveShortcut({ key: "e", metaKey: true }, { isMac: true }), ACTIONS.toggleMode);
  assert.equal(resolveShortcut({ key: "E", metaKey: true }, { isMac: true }), ACTIONS.toggleMode);
  assert.equal(resolveShortcut({ key: "p", metaKey: true }, { isMac: true }), ACTIONS.split);

  assert.equal(resolveShortcut({ key: "e", ctrlKey: true }, { isMac: false }), ACTIONS.toggleMode);
  assert.equal(resolveShortcut({ key: "p", ctrlKey: true }, { isMac: false }), ACTIONS.split);

  assert.equal(resolveShortcut({ key: "e", ctrlKey: true }, { isMac: true }), null);
  assert.equal(resolveShortcut({ key: "e", metaKey: true }, { isMac: false }), null);
});

test("requires shift for distraction-free and ignores alt", () => {
  assert.equal(
    resolveShortcut({ key: "d", ctrlKey: true, shiftKey: true }, { isMac: false }),
    ACTIONS.distractionFree,
  );
  assert.equal(
    resolveShortcut({ key: "D", metaKey: true, shiftKey: true }, { isMac: true }),
    ACTIONS.distractionFree,
  );
  assert.equal(resolveShortcut({ key: "d", ctrlKey: true }, { isMac: false }), null);
  assert.equal(resolveShortcut({ key: "e", ctrlKey: true, altKey: true }, { isMac: false }), null);
  assert.equal(
    resolveShortcut({ key: "e", ctrlKey: true, shiftKey: true }, { isMac: false }),
    null,
  );
});

test("maps the template picker to the platform modifier", () => {
  assert.equal(resolveShortcut({ key: "t", metaKey: true }, { isMac: true }), ACTIONS.chooseTemplate);
  assert.equal(
    resolveShortcut({ key: "t", ctrlKey: true }, { isMac: false }),
    ACTIONS.chooseTemplate,
  );
  assert.equal(resolveShortcut({ key: "t", ctrlKey: true }, { isMac: true }), null);
  assert.equal(resolveShortcut({ key: "t", metaKey: true }, { isMac: false }), null);
  assert.equal(
    resolveShortcut({ key: "t", ctrlKey: true, shiftKey: true }, { isMac: false }),
    null,
  );
});

test("maps the sidebar toggle to the platform modifier and slash", () => {
  assert.equal(
    resolveShortcut({ key: "/", metaKey: true }, { isMac: true }),
    ACTIONS.toggleSidebar,
  );
  assert.equal(
    resolveShortcut({ key: "/", ctrlKey: true }, { isMac: false }),
    ACTIONS.toggleSidebar,
  );
  assert.equal(resolveShortcut({ key: "/", ctrlKey: true }, { isMac: true }), null);
  assert.equal(resolveShortcut({ key: "/", metaKey: true }, { isMac: false }), null);
  assert.equal(resolveShortcut({ key: "/" }, { isMac: false }), null);
  assert.equal(resolveShortcut({ key: "/", ctrlKey: true, altKey: true }, { isMac: false }), null);
  // "/" needs Shift on some layouts, so Shift must not disable the toggle.
  assert.equal(
    resolveShortcut({ key: "/", ctrlKey: true, shiftKey: true }, { isMac: false }),
    ACTIONS.toggleSidebar,
  );
});

test("maps the palette to the platform modifier", () => {
  assert.equal(resolveShortcut({ key: "k", metaKey: true }, { isMac: true }), ACTIONS.palette);
  assert.equal(resolveShortcut({ key: "K", metaKey: true }, { isMac: true }), ACTIONS.palette);
  assert.equal(resolveShortcut({ key: "k", ctrlKey: true }, { isMac: false }), ACTIONS.palette);
  assert.equal(resolveShortcut({ key: "k", ctrlKey: true }, { isMac: true }), null);
  assert.equal(resolveShortcut({ key: "k", metaKey: true }, { isMac: false }), null);
  assert.equal(
    resolveShortcut({ key: "k", ctrlKey: true, shiftKey: true }, { isMac: false }),
    null,
  );
});

test("ignores plain keys and missing input", () => {
  assert.equal(resolveShortcut({ key: "e" }, { isMac: false }), null);
  assert.equal(resolveShortcut({ key: "p" }, { isMac: true }), null);
  assert.equal(resolveShortcut(undefined, { isMac: false }), null);
  assert.equal(resolveShortcut({}, { isMac: false }), null);
});
