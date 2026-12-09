const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const CSS = fs.readFileSync(path.join(__dirname, "..", "..", "src", "app", "styles.css"), "utf8");

function block(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = CSS.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`));
  assert.ok(match, `${selector} exists`);
  return match[1];
}

function has(selector) {
  return CSS.includes(selector);
}

test("tables get collapsed borders, padded cells and alignment classes", () => {
  assert.match(block(".preview table"), /border-collapse:\s*collapse/);
  assert.match(block(".preview table"), /width:\s*100%/);

  const cells = block(".preview th,\n.preview td");
  assert.match(cells, /border:\s*1px solid var\(--border\)/);
  assert.match(cells, /padding:/);

  assert.match(block(".preview .align-left"), /text-align:\s*left/);
  assert.match(block(".preview .align-center"), /text-align:\s*center/);
  assert.match(block(".preview .align-right"), /text-align:\s*right/);
});

test("task items lay the checkbox out without breaking the bullet", () => {
  assert.ok(has(".preview li.task-item"), "task item rule exists");
  assert.match(block(".preview li.task-item"), /list-style:\s*none/);
  assert.match(block(".preview li.task-item input"), /accent-color:\s*var\(--accent\)/);
});

test("callouts share one shape and differ by an accessible accent", () => {
  const callout = block(".preview .callout");
  assert.match(callout, /border-left:\s*3px solid/);
  assert.match(callout, /background:\s*var\(--panel-muted\)/);
  assert.match(callout, /color:\s*var\(--text\)/, "callout text keeps the body colour");
  assert.match(block(".preview .callout-title"), /font-weight:\s*600/);

  for (const type of ["note", "tip", "important", "warning", "caution"]) {
    assert.match(
      block(`.preview .callout-${type}`),
      /border-left-color:\s*var\(--callout-[a-z]+\)/,
      `${type} declares its accent`,
    );
  }
});

test("every callout accent token is defined in both themes", () => {
  const types = ["note", "tip", "important", "warning", "caution"];
  const darkStart = CSS.indexOf(':root[data-theme="dark"]');
  assert.ok(darkStart > 0, "dark theme block exists");

  for (const type of types) {
    const token = `--callout-${type}:`;
    const lightIndex = CSS.indexOf(token);
    const darkIndex = CSS.indexOf(token, darkStart);
    assert.ok(lightIndex > 0 && lightIndex < darkStart, `${token} defined in light`);
    assert.ok(darkIndex > darkStart, `${token} defined in dark`);
  }
});
