const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { buildMenu } = require("../../src/menu/menu.model");

const HTM = fs.readFileSync(path.join(__dirname, "..", "..", "src", "app", "renderer.html"), "utf8");
const CSS = fs.readFileSync(path.join(__dirname, "..", "..", "src", "app", "styles.css"), "utf8");

function tokensFor(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const block = CSS.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`));
  assert.ok(block, `${selector} exists`);
  const tokens = {};
  for (const match of block[1].matchAll(/--([a-z-]+):\s*([^;]+);/g)) {
    tokens[match[1]] = match[2].trim();
  }
  return tokens;
}

function channel(value) {
  const scaled = value / 255;
  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel((value >> 16) & 255) +
    0.7152 * channel((value >> 8) & 255) +
    0.0722 * channel(value & 255)
  );
}

function contrast(foreground, background) {
  const [high, low] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
}

test("loads the settings model and its boot before the theme boot", () => {
  const model = HTM.indexOf("../settings/settings.model.js");
  const boot = HTM.indexOf("../settings/settings.boot.js");
  const themeBoot = HTM.indexOf("../theme/theme.boot.js");
  assert.ok(model > 0, "settings model is loaded");
  assert.ok(boot > model, "boot loads after the model");
  assert.ok(themeBoot < boot, "settings boot runs after the theme boot");
  assert.ok(HTM.indexOf("../settings/settings.view.js") < HTM.indexOf("./renderer.js"));
});

test("the preferences dialog has a title and a label for every control", () => {
  assert.match(HTM, /<dialog id="settings-dialog"[^>]*aria-labelledby="settings-title"/);
  assert.match(HTM, /id="settings-title"/);

  const labels = HTM.match(/<label[\s\S]*?<\/label>/g) ?? [];
  for (const id of [
    "settings-editor-font-size",
    "settings-preview-font-size",
    "settings-line-wrapping",
    "settings-limit-width",
    "settings-reduce-motion",
  ]) {
    assert.ok(
      labels.some((block) => block.includes(`id="${id}"`)),
      `${id} sits inside a label`,
    );
  }
});

test("the menu opens the preferences dialog", () => {
  const view = buildMenu().find((group) => group.id === "view");
  const preferences = view.items.find((item) => item.id === "preferences");
  assert.equal(preferences.label, "Preferences…");
});

test("editor and preview read the settings variables", () => {
  assert.match(CSS, /--editor-font-size:\s*13px/);
  assert.match(CSS, /--preview-font-size:\s*14\.5px/);
  assert.match(CSS, /\.note-body \{[\s\S]*?font-size: var\(--editor-font-size\)/);
  assert.match(CSS, /\.preview \{[\s\S]*?font-size: var\(--preview-font-size\)/);
  assert.match(CSS, /\[data-line-wrapping="off"\] \.note-body \{[^}]*white-space: pre;/);
  assert.match(CSS, /\[data-limit-width="on"\] \.note-body,[\s\S]*?max-width: var\(--reading-width\)/);
});

test("reduced motion is honoured unless the user allows motion", () => {
  assert.match(CSS, /:root\[data-reduce-motion="true"\] \*[\s\S]*?transition-duration: 0\.01ms !important/);
  assert.match(
    CSS,
    /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?:root:not\(\[data-reduce-motion="false"\]\)/,
  );
});

test("every text pair meets WCAG AA and control borders meet 3:1", () => {
  const themes = [
    { name: "light", tokens: tokensFor(":root") },
    { name: "dark", tokens: tokensFor(':root[data-theme="dark"]') },
  ];

  for (const { name, tokens } of themes) {
    for (const surface of ["bg", "panel"]) {
      assert.ok(
        contrast(tokens.text, tokens[surface]) >= 4.5,
        `${name}: text on ${surface} is ${contrast(tokens.text, tokens[surface]).toFixed(2)}`,
      );
      assert.ok(
        contrast(tokens.accent, tokens[surface]) >= 4.5,
        `${name}: accent on ${surface} is ${contrast(tokens.accent, tokens[surface]).toFixed(2)}`,
      );
    }

    for (const surface of ["bg", "panel", "sidebar-bg"]) {
      assert.ok(
        contrast(tokens.muted, tokens[surface]) >= 4.5,
        `${name}: muted on ${surface} is ${contrast(tokens.muted, tokens[surface]).toFixed(2)}`,
      );
    }

    assert.ok(
      contrast(tokens["control-border"], tokens.panel) >= 3,
      `${name}: control border on panel is ${contrast(tokens["control-border"], tokens.panel).toFixed(2)}`,
    );
    assert.ok(
      contrast(tokens.danger, tokens.panel) >= 4.5,
      `${name}: danger on panel is ${contrast(tokens.danger, tokens.panel).toFixed(2)}`,
    );
  }
});

test("the preferences dialog is a two-pane layout with matching sections and panes", () => {
  const dialog = HTM.match(/<dialog id="settings-dialog"[\s\S]*?<\/dialog>/)?.[0];
  assert.ok(dialog, "the preferences dialog exists");

  const sections = [...dialog.matchAll(/class="preferences-section" data-section="([a-z]+)"/g)].map(
    (match) => match[1],
  );
  const panes = [...dialog.matchAll(/class="preferences-pane" data-section="([a-z]+)"/g)].map(
    (match) => match[1],
  );

  assert.deepEqual(sections, ["general", "themes", "editing", "preview"]);
  assert.deepEqual(panes, sections);
  assert.match(dialog, /<nav class="preferences-sidebar" aria-label="Preferences sections">/);
});

test("the themes pane offers the three theme modes as labelled radios", () => {
  const dialog = HTM.match(/<dialog id="settings-dialog"[\s\S]*?<\/dialog>/)?.[0];
  const values = [...dialog.matchAll(/<input type="radio" name="settings-theme" value="([a-z]+)"/g)].map(
    (match) => match[1],
  );
  assert.deepEqual(values, ["system", "light", "dark"]);

  const labels = dialog.match(/<label[\s\S]*?<\/label>/g) ?? [];
  for (const value of values) {
    assert.ok(
      labels.some(
        (block) =>
          block.includes('name="settings-theme"') && block.includes(`value="${value}"`),
      ),
      `theme radio ${value} sits inside a label`,
    );
  }
});

test("the footer keeps the defaults and close actions inside the dialog", () => {
  const dialog = HTM.match(/<dialog id="settings-dialog"[\s\S]*?<\/dialog>/)?.[0];
  assert.match(dialog, /<footer class="preferences-footer">[\s\S]*id="settings-reset"[\s\S]*id="settings-close"/);
});
