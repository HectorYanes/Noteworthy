const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.join(__dirname, "..", "..");

function read(...parts) {
  return fs.readFileSync(path.join(ROOT, ...parts), "utf8");
}

test("the bridge exposes both note-link channels", () => {
  const preload = read("src/app/preload.js");
  assert.match(preload, /copyText:\s*\(text\)\s*=>\s*ipcRenderer\.invoke\("app:copy-text"/);
  assert.match(preload, /onOpenNote:\s*\(callback\)\s*=>/);
  assert.match(preload, /ipcRenderer\.on\("app:open-note"/);
});

test("the renderer loads the link module and listens for an opened note", () => {
  const html = read("src/app/renderer.html");
  assert.match(html, /<script src="\.\.\/shared\/note-link\.js"><\/script>/);

  const renderer = read("src/app/renderer.js");
  assert.match(renderer, /window\.noteworthyNoteLink/);
  assert.match(renderer, /api\.onOpenNote\(/);
  assert.match(renderer, /noteLink\.noteUri\(/);
});

test("the main process owns the link wiring and the clipboard", () => {
  const main = read("src/app/main.js");
  assert.match(main, /createNoteLinks\(\{/);
  assert.match(main, /requestSingleInstanceLock\(\)/);
  assert.match(main, /clipboard,/);
  assert.match(main, /webContents\.send\("app:open-note"/);
});

test("opening a note from a link reveals it in the list", () => {
  const notesView = read("src/notes/notes.view.js");
  assert.match(notesView, /function revealSelected\(\)/);
  assert.match(notesView, /scrollIntoView\(\{ block: "nearest" \}\)/);

  const renderer = read("src/app/renderer.js");
  assert.match(renderer, /views\.notes\.revealSelected\(\)/);
});
