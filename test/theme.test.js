const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const theme = require("../src/theme/theme");
const preferences = require("../src/shared/preferences");
const { THEME_MODES, applyTheme, normalizeThemeMode, resolveTheme } = theme;

const BOOT_SOURCE = fs.readFileSync(
  path.join(__dirname, "..", "src", "theme", "theme.boot.js"),
  "utf8",
);

function runBoot({ stored = null, systemDark = false, api = { theme, preferences } } = {}) {
  const dataset = {};
  vm.runInNewContext(BOOT_SOURCE, {
    window: {
      noteworthyTheme: api.theme,
      noteworthyPreferences: api.preferences,
      matchMedia: () => ({ matches: systemDark }),
    },
    localStorage: { getItem: () => stored },
    document: { documentElement: { dataset } },
  });
  return dataset;
}

test("normalizes unknown theme modes to system", () => {
  assert.deepEqual(THEME_MODES, ["system", "light", "dark"]);
  assert.equal(normalizeThemeMode("dark"), "dark");
  assert.equal(normalizeThemeMode("light"), "light");
  assert.equal(normalizeThemeMode("system"), "system");
  assert.equal(normalizeThemeMode("solarized"), "system");
  assert.equal(normalizeThemeMode(null), "system");
});

test("resolves explicit modes regardless of the system preference", () => {
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
});

test("follows the system preference in system mode", () => {
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
  assert.equal(resolveTheme(undefined, true), "dark");
});

test("the bootstrap applies the stored mode against the system preference", () => {
  assert.equal(runBoot({ stored: "dark", systemDark: false }).theme, "dark");
  assert.equal(runBoot({ stored: "light", systemDark: true }).theme, "light");

  const followed = runBoot({ stored: null, systemDark: true });
  assert.equal(followed.theme, "dark");
  assert.equal(followed.themeMode, "system");
});

test("the bootstrap falls back to light when the theme api is missing", () => {
  const dataset = runBoot({ stored: "dark", systemDark: true, api: {} });
  assert.equal(dataset.theme, "light");
  assert.equal(dataset.themeMode, "system");
});

test("applies the theme before the stylesheet loads", () => {
  const html = fs.readFileSync(
    path.join(__dirname, "..", "src", "app", "renderer.html"),
    "utf8",
  );

  const themeModule = html.indexOf("../theme/theme.js");
  const preferencesModule = html.indexOf("../shared/preferences.js");
  const bootScript = html.indexOf("../theme/theme.boot.js");
  const stylesheet = html.indexOf("./styles/tokens.css");

  assert.ok(themeModule > -1, "renderer loads theme.js");
  assert.ok(preferencesModule > -1, "renderer loads preferences.js");
  assert.ok(bootScript > -1, "renderer loads the theme bootstrap as a file");
  assert.ok(stylesheet > -1, "renderer loads the stylesheet");
  assert.ok(themeModule < bootScript, "theme.js loads before the bootstrap");
  assert.ok(
    preferencesModule > themeModule && preferencesModule < bootScript,
    "preferences.js loads between the theme and the bootstrap",
  );
  assert.ok(bootScript < stylesheet, "the theme is applied before the stylesheet loads");
});

test("applyTheme stamps the resolved theme and the chosen mode", () => {
  const root = { dataset: {} };
  assert.equal(applyTheme(root, "dark", false), "dark");
  assert.deepEqual(root.dataset, { theme: "dark", themeMode: "dark" });

  applyTheme(root, "system", true);
  assert.deepEqual(root.dataset, { theme: "dark", themeMode: "system" });

  applyTheme({ documentElement: root }, "nope", false);
  assert.deepEqual(root.dataset, { theme: "light", themeMode: "system" });
});
