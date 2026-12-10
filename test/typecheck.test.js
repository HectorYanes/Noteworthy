const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.join(__dirname, "..");
const OPT_IN = [
  "src/notes/note-revisions.repository.js",
  "src/notes/note-revisions.service.js",
  "src/shared/frontmatter.js",
  "src/shared/note-link.js",
  "src/shared/note-view.js",
  "src/shared/tag-colors.js",
  "src/shared/validation.js",
  "src/transfer/folder-import.js",
];

function read(...parts) {
  return fs.readFileSync(path.join(ROOT, ...parts), "utf8");
}

function jsFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return jsFiles(full);
    }
    return entry.name.endsWith(".js") ? [path.relative(ROOT, full).split(path.sep).join("/")] : [];
  });
}

test("tsconfig keeps the opt-in gate without weakening it", () => {
  const config = JSON.parse(read("tsconfig.json"));
  assert.equal(config.compilerOptions.allowJs, true);
  assert.equal(config.compilerOptions.checkJs, false);
  assert.equal(config.compilerOptions.noEmit, true);
  assert.deepEqual(config.include, ["src"]);
});

test("exactly the listed files opt in with @ts-check", () => {
  const opted = jsFiles(path.join(ROOT, "src")).filter((file) => read(file).includes("// @ts-check"));
  assert.deepEqual(opted.sort(), OPT_IN.slice().sort());
});

test("no opted-in file silences the checker", () => {
  for (const file of OPT_IN) {
    const source = read(file);
    for (const match of source.matchAll(/@ts-(ignore|expect-error)/g)) {
      const start = source.lastIndexOf("\n", match.index) + 1;
      const line = source.slice(start, source.indexOf("\n", match.index));
      assert.match(line, /@ts-(ignore|expect-error)\s+\S/, `${file} justifies ${match[0]} on the same line`);
    }
  }
});

test("the typecheck script stays explicit and separate from the suite", () => {
  const { scripts, devDependencies } = JSON.parse(read("package.json"));
  assert.equal(scripts.typecheck, "tsc --noEmit");
  assert.equal(scripts.test, "node --test");
  assert.ok(devDependencies.typescript, "typescript is a devDependency");
});
