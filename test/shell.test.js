const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");

const { start } = require("../src/app/shell");

test("starting the shell opens this app's renderer", () => {
  const calls = [];
  const host = {
    createWindow(options) {
      calls.push(options);
      return {
        loadFile(file) {
          calls.push(file);
        },
      };
    },
  };

  start(host);

  assert.deepEqual(calls[0], {
    title: "Noteworthy",
    width: 1100,
    height: 720,
  });
  const document = fs.readFileSync(calls[1], "utf8");
  assert.match(document, /id="noteworthy"/);
  assert.match(document, /class="brand-name"/);
  assert.match(document, /id="menu-button"/);
  assert.match(document, /id="app-menu"/);
  assert.match(document, /id="info-dialog"/);
  assert.match(document, /menu\.model\.js/);

  const menuIndex = document.indexOf('id="menu-button"');
  const preferencesIndex = document.indexOf('id="preferences-button"');
  assert.ok(preferencesIndex > menuIndex, "preferences button follows the menu button");
  const preferencesButton = document.match(
    /<button[^>]*id="preferences-button"[\s\S]*?<\/button>/,
  );
  assert.ok(preferencesButton, "preferences button exists");
  assert.match(preferencesButton[0], /aria-label="Preferences"/);
  assert.match(preferencesButton[0], /title="Preferences"/);
  assert.match(preferencesButton[0], /class="menu-button"/);
});
