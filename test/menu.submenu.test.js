const assert = require("node:assert/strict");
const test = require("node:test");

const { CLOSE_DELAY_MS, createSubmenuController } = require("../src/menu/menu.submenu");

const file = { name: "file" };
const edit = { name: "edit" };

// A chain nested the way the menu model nests it: a group owns a row, and that
// row owns another submenu.
const view = { name: "view" };
const theme = { name: "theme", parent: view };
const themeDark = { name: "theme-dark", parent: theme };
const themeLight = { name: "theme-light", parent: theme };

function setup(parentOf = (entry) => entry.parent ?? null, ownsSubmenu = () => true) {
  const applied = [];
  const timers = new Map();
  const calls = { schedule: [], cancel: [] };
  let nextId = 1;

  const controller = createSubmenuController({
    apply(entry, isOpen) {
      applied.push(`${entry.name}:${isOpen}`);
    },
    parentOf,
    ownsSubmenu,
    schedule(callback, ms) {
      const id = nextId++;
      calls.schedule.push(ms);
      timers.set(id, callback);
      return id;
    },
    cancel(id) {
      calls.cancel.push(id);
      timers.delete(id);
    },
  });

  function fire() {
    const entry = timers.entries().next();
    if (entry.done) {
      return false;
    }
    const [id, callback] = entry.value;
    timers.delete(id);
    callback();
    return true;
  }

  return { applied, calls, controller, fire, timers };
}

test("the close delay is a short intent window, not a visible pause", () => {
  assert.equal(CLOSE_DELAY_MS, 150);
});

test("entering a group opens its submenu at once", () => {
  const { applied, controller, timers } = setup();

  controller.openNow(file);

  assert.deepEqual(applied, ["file:true"]);
  assert.equal(controller.current(), file);
  assert.equal(timers.size, 0, "opening schedules nothing");
});

test("entering the open group again changes nothing", () => {
  const { applied, controller } = setup();

  controller.openNow(file);
  controller.openNow(file);

  assert.deepEqual(applied, ["file:true"]);
});

test("leaving a group only schedules the close", () => {
  const { applied, calls, controller, fire, timers } = setup();

  controller.openNow(file);
  controller.closeSoon(file);

  assert.deepEqual(applied, ["file:true"], "the submenu is still open");
  assert.deepEqual(calls.schedule, [CLOSE_DELAY_MS]);
  assert.equal(timers.size, 1);

  assert.equal(fire(), true);

  assert.deepEqual(applied, ["file:true", "file:false"]);
  assert.equal(controller.current(), null);
});

test("coming back before the delay cancels the pending close", () => {
  const { applied, calls, controller, timers } = setup();

  controller.openNow(file);
  controller.closeSoon(file);
  controller.openNow(file);

  assert.deepEqual(calls.cancel, [1], "the pending timer is cancelled");
  assert.equal(timers.size, 0, "no close is left pending");
  assert.deepEqual(applied, ["file:true"], "the submenu never closed");
});

test("leaving twice while a close is pending schedules only one", () => {
  const { calls, controller } = setup();

  controller.openNow(file);
  controller.closeSoon(file);
  controller.closeSoon(file);

  assert.deepEqual(calls.schedule, [CLOSE_DELAY_MS]);
  assert.deepEqual(calls.cancel, []);
});

test("leaving a group that is not open does nothing", () => {
  const { calls, controller } = setup();

  controller.closeSoon(file);

  assert.deepEqual(calls.schedule, []);
});

test("entering another group moves the submenu instead of stacking", () => {
  const { applied, controller } = setup();

  controller.openNow(file);
  controller.openNow(edit);

  assert.deepEqual(applied, ["file:true", "file:false", "edit:true"]);
  assert.equal(controller.current(), edit);
});

test("a close that already fired leaves nothing to close", () => {
  const { applied, calls, controller, fire } = setup();

  controller.openNow(file);
  controller.closeSoon(file);
  fire();
  controller.closeSoon(file);

  assert.equal(applied.length, 2);
  assert.deepEqual(calls.schedule, [CLOSE_DELAY_MS]);
});

test("dismiss closes the open submenu immediately", () => {
  const { applied, calls, controller, timers } = setup();

  controller.openNow(file);
  controller.closeSoon(file);
  assert.equal(controller.dismiss(), true);

  assert.deepEqual(applied, ["file:true", "file:false"]);
  assert.deepEqual(calls.cancel, [1], "the pending timer is cancelled");
  assert.equal(timers.size, 0);
  assert.equal(controller.current(), null);
});

test("dismiss reports when there was nothing to close", () => {
  const { applied, controller } = setup();

  assert.equal(controller.dismiss(), false);
  assert.deepEqual(applied, []);
});

test("reset clears both the open submenu and the pending close", () => {
  const { applied, calls, controller, timers } = setup();

  controller.openNow(file);
  controller.closeSoon(file);
  controller.reset();

  assert.deepEqual(applied, ["file:true", "file:false"]);
  assert.deepEqual(calls.cancel, [1]);
  assert.equal(timers.size, 0);
  assert.equal(controller.current(), null);
  assert.equal(controller.dismiss(), false);
});

test("a nested row opens its parent first, then itself", () => {
  const { applied, controller } = setup();

  controller.openNow(themeDark);

  assert.deepEqual(
    applied,
    ["view:true", "theme:true", "theme-dark:true"],
    "the chain opens root to deepest, so each level is visible",
  );
  assert.equal(controller.current(), themeDark);
});

test("leaving a nested row keeps its parent open and closes only the row", () => {
  const { applied, controller, fire } = setup();

  controller.openNow(theme);
  controller.closeSoon(theme);
  assert.equal(fire(), true);

  assert.deepEqual(applied, ["view:true", "theme:true", "theme:false"]);
  assert.equal(controller.current(), view, "the parent submenu stays open");
});

test("leaving the parent closes the parent and everything inside it", () => {
  const { applied, controller, fire } = setup();

  controller.openNow(themeDark);
  controller.closeSoon(view);
  assert.equal(fire(), true);

  assert.deepEqual(applied, [
    "view:true",
    "theme:true",
    "theme-dark:true",
    "theme-dark:false",
    "theme:false",
    "view:false",
  ]);
  assert.equal(controller.current(), null);
});

test("a sibling leaf row closes the deeper submenu but keeps the parent open", () => {
  const { applied, controller } = setup();

  controller.openNow(themeDark);
  controller.openNow(themeLight);

  assert.deepEqual(applied, [
    "view:true",
    "theme:true",
    "theme-dark:true",
    "theme-dark:false",
    "theme-light:true",
  ]);
  assert.equal(controller.current(), themeLight);
});

test("dismiss walks the chain out one level at a time", () => {
  const { applied, controller } = setup();

  controller.openNow(themeDark);

  assert.equal(controller.dismiss(), true);
  assert.equal(controller.current(), theme, "the inner submenu closed first");
  assert.equal(applied.at(-1), "theme-dark:false");

  assert.equal(controller.dismiss(), true);
  assert.equal(controller.current(), view);
  assert.equal(applied.at(-1), "theme:false");

  assert.equal(controller.dismiss(), true);
  assert.equal(controller.current(), null);
  assert.equal(applied.at(-1), "view:false");

  assert.equal(controller.dismiss(), false, "nothing is left to close");
});

test("opening a row in another branch closes the whole previous chain", () => {
  const { applied, controller } = setup();

  controller.openNow(themeDark);
  controller.openNow(edit);

  assert.deepEqual(applied, [
    "view:true",
    "theme:true",
    "theme-dark:true",
    "theme-dark:false",
    "theme:false",
    "view:false",
    "edit:true",
  ]);
  assert.equal(controller.current(), edit);
});

test("reset clears a multi-level chain and its pending close", () => {
  const { applied, calls, controller, timers } = setup();

  controller.openNow(themeDark);
  controller.closeSoon(themeDark);
  controller.reset();

  assert.deepEqual(calls.cancel, [1]);
  assert.equal(timers.size, 0);
  assert.deepEqual(applied, [
    "view:true",
    "theme:true",
    "theme-dark:true",
    "theme-dark:false",
    "theme:false",
    "view:false",
  ]);
  assert.equal(controller.current(), null);
});

test("re-entering the same nested row cancels the close and opens nothing twice", () => {
  const { applied, calls, controller, timers } = setup();

  controller.openNow(themeDark);
  controller.closeSoon(themeDark);
  controller.openNow(themeDark);

  assert.deepEqual(calls.cancel, [1], "the pending close is cancelled");
  assert.equal(timers.size, 0);
  assert.equal(applied.length, 3, "the open chain is applied once per level");
  assert.equal(controller.current(), themeDark);
});

test("an ancestor's leave subsumes a pending deeper close", () => {
  const { applied, calls, controller, fire, timers } = setup();

  controller.openNow(themeDark);
  assert.equal(timers.size, 0, "opening schedules nothing");

  controller.closeSoon(themeDark);
  assert.equal(timers.size, 1, "the deepest leave is pending");

  controller.closeSoon(view);
  assert.equal(timers.size, 1, "leaving the ancestor leaves only one close pending");
  assert.deepEqual(calls.cancel, [1], "the deeper timer is replaced, not stacked");

  assert.equal(fire(), true);

  assert.deepEqual(
    applied,
    [
      "view:true",
      "theme:true",
      "theme-dark:true",
      "theme-dark:false",
      "theme:false",
      "view:false",
    ],
    "leaving the ancestor closes every level, deepest first",
  );
  assert.equal(controller.current(), null);
});

test("a deeper leave does not override a shallower pending close", () => {
  const { applied, calls, controller, fire, timers } = setup();

  controller.openNow(themeDark);
  controller.closeSoon(view);
  controller.closeSoon(themeDark);

  assert.deepEqual(calls.schedule, [CLOSE_DELAY_MS], "only the ancestor scheduled a close");
  assert.deepEqual(calls.cancel, [], "the ancestor's timer is kept");
  assert.equal(timers.size, 1);

  assert.equal(fire(), true);

  assert.deepEqual(applied, [
    "view:true",
    "theme:true",
    "theme-dark:true",
    "theme-dark:false",
    "theme:false",
    "view:false",
  ]);
  assert.equal(controller.current(), null);
});

// A leaf row is wired so entering it closes the deeper submenu, which puts it at
// the end of the chain. It reveals nothing of its own, so it is not a level: the
// open submenu is the deepest row in the chain that owns one.
const owners = new Set([file, edit, view, theme]);
const ownsSubmenu = (entry) => owners.has(entry);

test("a leaf at the end of the chain is not the open submenu", () => {
  const { controller } = setup((entry) => entry.parent ?? null, ownsSubmenu);

  controller.openNow(themeDark);

  assert.equal(controller.current(), theme, "the deepest row that owns a submenu");
});

test("dismiss from a leaf closes the nearest submenu, not the leaf", () => {
  const { applied, controller } = setup((entry) => entry.parent ?? null, ownsSubmenu);

  controller.openNow(themeDark);
  assert.equal(controller.dismiss(), true);

  assert.deepEqual(
    applied,
    ["view:true", "theme:true", "theme-dark:true", "theme-dark:false", "theme:false"],
    "the leaf and its parent submenu close together",
  );
  assert.equal(controller.current(), view);

  assert.equal(controller.dismiss(), true);
  assert.equal(controller.current(), null);
  assert.equal(controller.dismiss(), false);
});

test("a leaf inside a top-level group closes the whole group submenu on dismiss", () => {
  const group = { name: "format", submenu: true };
  const bold = { name: "bold", parent: group };
  const { applied, controller } = setup(
    (entry) => entry.parent ?? null,
    (entry) => entry.submenu === true,
  );

  controller.openNow(bold);
  assert.equal(controller.current(), group, "focusing a leaf reports its group");

  assert.equal(controller.dismiss(), true);
  assert.equal(controller.current(), null, "the group submenu closed");
  assert.deepEqual(applied, ["format:true", "bold:true", "bold:false", "format:false"]);
});

test("the shallowest pending close wins over the clock", () => {
  const { applied, calls, controller, timers } = setup();

  controller.openNow(themeDark);
  controller.closeSoon(themeDark);
  controller.closeSoon(view);
  controller.openNow(themeDark);

  assert.equal(timers.size, 0, "nothing is left pending");
  assert.deepEqual(
    calls.cancel,
    [1, 2],
    "the deeper timer is replaced by the ancestor's, and opening cancels the ancestor's",
  );
  assert.deepEqual(applied, ["view:true", "theme:true", "theme-dark:true"], "both levels are open");
  assert.equal(controller.current(), themeDark);
});
