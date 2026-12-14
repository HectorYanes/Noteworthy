const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { readStyles } = require("../support/css");
const { buildMenu } = require("../../src/menu/menu.model");

const ROOT = path.join(__dirname, "..", "..");
const CSS = readStyles();
const VIEW = fs.readFileSync(path.join(ROOT, "src", "menu", "menu.view.js"), "utf8");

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

// Format › Heading/List/Callout and View › Sort/Theme are group rows inside a
// submenu, so the reveal path has to reach that depth.
test("the menu model nests submenus one level inside a group", () => {
  const groups = buildMenu({ isMac: false, hasNote: true });
  const nested = groups.flatMap((group) => group.items || []).filter((item) => item.submenu);
  assert.ok(nested.length >= 2, "Format and View own rows that open their own submenu");
});

// The nested rows above were revealed by CSS hover, which did not care how deep
// a row sat. A single-owner reveal has to be wired on every wrapper the renderer
// builds, and this assertion is the only automated check that sees the wiring.
test("every row that owns a submenu can be revealed at any depth", () => {
  const hover = /\.menu-entry:(hover|focus-within)\s*>\s*\.menu-submenu/.test(CSS);
  const attributeRule = /\.menu-entry\[data-open\]\s*>\s*\.menu-submenu/.test(CSS);
  const wired = /wireSubmenu\(wrapper\)/.test(functionBody("function renderMenuEntry(entry)"));

  assert.ok(
    (hover && !attributeRule) || (attributeRule && wired),
    "a submenu is revealed by hover CSS, or by data-open wired on every entry that builds a wrapper",
  );
});
