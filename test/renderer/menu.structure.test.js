const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { readStyles } = require("../support/css");

const ROOT = path.join(__dirname, "..", "..");
const CSS = readStyles();
const MENU_CSS = fs.readFileSync(path.join(ROOT, "src", "app", "styles", "menu.css"), "utf8");
const VIEW = fs.readFileSync(path.join(ROOT, "src", "menu", "menu.view.js"), "utf8");
const HTML = fs.readFileSync(path.join(ROOT, "src", "app", "renderer.html"), "utf8");

function ruleBlock(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const block = MENU_CSS.match(new RegExp(`^${escaped}\\s*\\{([\\s\\S]*?)\\}`, "m"));
  assert.ok(block, `${selector} has a rule block`);
  return block[1];
}

function functionBody(signature) {
  const start = VIEW.indexOf(signature);
  assert.ok(start >= 0, `${signature} exists`);
  const open = VIEW.indexOf("{", start);
  let depth = 0;
  for (let index = open; index < VIEW.length; index += 1) {
    if (VIEW[index] === "{") {
      depth += 1;
    } else if (VIEW[index] === "}") {
      depth -= 1;
      if (depth === 0) {
        return VIEW.slice(open, index + 1);
      }
    }
  }
  throw new Error(`unbalanced body for ${signature}`);
}

test("a submenu is revealed by its open state, never by hover alone", () => {
  assert.match(ruleBlock(".menu-entry[data-open] > .menu-submenu"), /display:\s*flex/);
  assert.doesNotMatch(CSS, /\.menu-entry:hover\s*>\s*\.menu-submenu/);
  assert.doesNotMatch(CSS, /\.menu-entry:focus-within\s*>\s*\.menu-submenu/);
});

test("the bridge covers the offset that keeps the submenu clear of its group", () => {
  const offset = Number(ruleBlock(".menu-submenu").match(/left:\s*calc\(100% \+ (\d+)px\)/)[1]);
  const bridge = ruleBlock(".menu-submenu::before");
  const width = Number(bridge.match(/width:\s*(\d+)px/)[1]);

  assert.match(bridge, /content:\s*""/);
  assert.match(bridge, /position:\s*absolute/);
  assert.match(bridge, /top:\s*0/);
  assert.match(bridge, /bottom:\s*0/, "the bridge spans the full height of the submenu");
  assert.match(bridge, new RegExp(`left:\\s*-${width}px`), "the bridge reaches back across the gap");
  assert.ok(width >= offset, "the bridge is not narrower than the gap it covers");
  assert.ok(
    width - offset <= 1,
    "the bridge overlaps the group by at most 1px, so the group stays clickable",
  );
});

test("each group opens on enter and closes on a delayed leave", () => {
  const body = functionBody("function wireSubmenu(wrapper)");

  assert.match(body, /addEventListener\("pointerenter"[\s\S]*submenus\.openNow\(wrapper\)/);
  assert.match(body, /addEventListener\("pointerleave"[\s\S]*submenus\.closeSoon\(wrapper\)/);
  assert.match(body, /addEventListener\("focusin"[\s\S]*submenus\.openNow\(wrapper\)/);
  assert.match(body, /addEventListener\("focusout"[\s\S]*relatedTarget[\s\S]*submenus\.closeSoon\(wrapper\)/);
});

test("the open state never survives a re-render or a menu close", () => {
  const render = functionBody("function renderMenu()");
  const close = functionBody("function close()");

  assert.ok(
    render.indexOf("submenus.reset()") < render.indexOf("replaceChildren"),
    "a re-render drops the open state before the old entries are replaced",
  );
  assert.match(close, /submenus\.reset\(\)/);
});

test("Escape dismisses the submenu before it dismisses the menu", () => {
  const handler = functionBody('document.addEventListener("keydown"');

  assert.ok(handler.includes("closeSubmenu()"), "the handler asks the submenu first");
  assert.ok(
    handler.indexOf("closeSubmenu()") < handler.indexOf("close();"),
    "the submenu is dismissed before the menu is closed",
  );
  assert.match(handler.slice(handler.indexOf("closeSubmenu()")), /return;/);
});

test("closing a submenu keeps keyboard focus on its group", () => {
  const body = functionBody("function closeSubmenu()");

  assert.match(body, /entry\.contains\(document\.activeElement\)/);
  assert.match(body, /querySelector\("\.menu-item"\)[\s\S]*focus\(\)/);
  assert.ok(
    body.indexOf("focus()") < body.indexOf("submenus.dismiss()"),
    "focus moves before the dismiss: focusing after it fires focusin and reopens the submenu",
  );
});

test("the submenu controller loads before the menu view", () => {
  const controller = HTML.indexOf("../menu/menu.submenu.js");
  const view = HTML.indexOf("../menu/menu.view.js");

  assert.ok(controller > 0, "the submenu controller is loaded");
  assert.ok(controller < view, "the controller is defined before the view mounts");
});

test("focus inside a nested row only opens the deepest owner", () => {
  const body = functionBody("function wireSubmenu(wrapper)");
  const focusin = body.slice(body.indexOf('addEventListener("focusin"'));

  assert.match(focusin, /closest\??\.\("\.menu-entry"\)/, "focusin resolves the nearest owning entry");
  assert.match(
    focusin,
    /owner !== wrapper[\s\S]*return;/,
    "an ancestor ignores focus owned by a deeper row",
  );
  assert.match(focusin, /submenus\.openNow\(wrapper\)/, "the owner still opens");
});

// Leaf rows are wired too, so entering one puts it at the end of the chain. The
// controller has to know which rows reveal something, or Escape would dismiss a
// row that shows nothing and leave the visible submenu open.
test("the view tells the controller which rows own a submenu", () => {
  const mount = functionBody("function mount(context)");

  assert.match(
    mount,
    /ownsSubmenu\(entry\)\s*\{[\s\S]*?querySelector\("\.menu-submenu"\)\s*!==\s*null/,
    "the controller learns which rows reveal a submenu",
  );
});
