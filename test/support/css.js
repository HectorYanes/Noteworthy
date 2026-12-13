const fs = require("node:fs");
const path = require("node:path");

// Documented load order. Concatenating these files in this order is what the
// renderer sees; test/renderer/styles.split.test.js keeps the list complete.
const STYLE_FILES = [
  "src/app/styles/tokens.css",
  "src/app/styles/base.css",
  "src/app/styles/layout.css",
  "src/app/styles/sidebar.css",
  "src/app/styles/menu.css",
  "src/app/styles/sidebar-items.css",
  "src/app/styles/note-list.css",
  "src/app/styles/editor.css",
  "src/app/styles/preview.css",
  "src/app/styles/dialogs.css",
  "src/app/styles/palette.css",
  "src/app/styles/preferences.css",
  "src/app/styles/motion.css",
  "src/app/styles/scrollbars.css",
];

const ROOT = path.join(__dirname, "..", "..");

function readStyles() {
  return STYLE_FILES.map((file) => fs.readFileSync(path.join(ROOT, file), "utf8")).join("");
}

module.exports = { STYLE_FILES, readStyles };
