const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "src");
const INDEX_HTML = path.join(SRC, "app", "renderer.html");
const PACKAGE = require(path.join(ROOT, "package.json"));

const NODE_OR_ELECTRON =
  /require\(\s*["'](electron|node:[a-z/_-]+|fs|fs\/promises|path|os|crypto|util|events|stream|url|zlib)["']\s*\)/;
const ELECTRON_ONLY = /require\(\s*["']electron["']\s*\)/;
const RELATIVE_REQUIRE = /require\(\s*["'](\.[^"']*)["']\s*\)/g;

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function toPosix(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

function read(relativeFile) {
  return fs.readFileSync(path.join(ROOT, relativeFile), "utf8");
}

function relativeRequires(relativeFile) {
  const source = read(relativeFile);
  return Array.from(source.matchAll(RELATIVE_REQUIRE), (match) => match[1]);
}

function resolveRequire(relativeFile, specifier) {
  const base = path.resolve(path.dirname(path.join(ROOT, relativeFile)), specifier);
  const candidates = [base, `${base}.js`, path.join(base, "index.js")];
  const found = candidates.find(
    (candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile(),
  );
  return found ? toPosix(found) : undefined;
}

const MAIN_ONLY_DIRS = [];
const MAIN_ONLY_FILES = new Set([
  "src/shared/db.js",
  "src/shared/document-store.js",
  "src/plugins/plugins.host.js",
  "src/app/main.js",
  "src/app/preload.js",
  "src/app/shell.js",
  "src/app/user-data.js",
  "src/app/app.ipc.js",
  "src/app/deep-link.js",
  "src/preferences/preferences.window.js",
]);
// Command-line consumers live outside Electron: they need Node built-ins but
// must never touch Electron.
const NODE_ONLY_DIRS = ["src/cli/"];
const RENDERER_ONLY_DIRS = [];
const RENDERER_ONLY_FILES = new Set(["src/app/renderer.js"]);
const MAIN_ONLY_SUFFIXES = [".repository.js", ".ipc.js", ".adapter.js"];
const RENDERER_ONLY_SUFFIXES = [".view.js", ".api.js"];
const FEATURE_EXCLUSIONS = new Set(["app", "shared"]);

function roleOf(relativeFile) {
  if (MAIN_ONLY_FILES.has(relativeFile)) {
    return "main";
  }
  if (MAIN_ONLY_DIRS.some((dir) => relativeFile.startsWith(dir))) {
    return "main";
  }
  if (MAIN_ONLY_SUFFIXES.some((suffix) => relativeFile.endsWith(suffix))) {
    return "main";
  }
  if (NODE_ONLY_DIRS.some((dir) => relativeFile.startsWith(dir))) {
    return "node";
  }
  if (RENDERER_ONLY_FILES.has(relativeFile)) {
    return "renderer";
  }
  if (RENDERER_ONLY_DIRS.some((dir) => relativeFile.startsWith(dir))) {
    return "renderer";
  }
  if (RENDERER_ONLY_SUFFIXES.some((suffix) => relativeFile.endsWith(suffix))) {
    return "renderer";
  }
  return "pure";
}

function featureOf(relativeFile) {
  const [top] = relativeFile.split("/");
  if (top !== "src") {
    return undefined;
  }
  const [, feature] = relativeFile.split("/");
  if (!feature || FEATURE_EXCLUSIONS.has(feature)) {
    return undefined;
  }
  return feature;
}

const sourceFiles = walk(SRC)
  .filter((file) => file.endsWith(".js"))
  .map(toPosix)
  .sort();

test("renderer modules never require Electron or Node built-ins", () => {
  for (const file of sourceFiles.filter((entry) => roleOf(entry) === "renderer")) {
    assert.doesNotMatch(read(file), NODE_OR_ELECTRON, `${file} must stay renderer-safe`);
  }
});

test("node-only modules never require Electron", () => {
  for (const file of sourceFiles.filter((entry) => roleOf(entry) === "node")) {
    assert.doesNotMatch(read(file), ELECTRON_ONLY, `${file} must not require Electron`);
  }
});

test("the cli entry point never requires Electron", () => {
  assert.doesNotMatch(
    fs.readFileSync(path.join(ROOT, "bin", "noteworthy.js"), "utf8"),
    ELECTRON_ONLY,
    "bin/noteworthy.js must not require Electron",
  );
});

test("pure modules never require Electron or Node built-ins", () => {
  for (const file of sourceFiles.filter((entry) => roleOf(entry) === "pure")) {
    assert.doesNotMatch(read(file), NODE_OR_ELECTRON, `${file} must stay pure`);
  }
});

test("the renderer shell loads only renderer-safe modules that exist", () => {
  const html = fs.readFileSync(INDEX_HTML, "utf8");
  const sources = Array.from(html.matchAll(/<script\s+src="([^"]+)"/g), (match) => match[1]);
  assert.ok(sources.length > 0, "index.html loads renderer scripts");

  for (const source of sources) {
    const resolved = toPosix(path.resolve(path.dirname(INDEX_HTML), source));
    assert.ok(fs.existsSync(resolved), `${source} resolves to a real file`);
    assert.notEqual(roleOf(resolved), "main", `${source} must not be a main-only module`);
  }
});

test("package entry points exist and stay main-side", () => {
  const mainEntry = PACKAGE.main;
  assert.ok(fs.existsSync(path.join(ROOT, mainEntry)), `${mainEntry} exists`);
  assert.equal(roleOf(mainEntry), "main", `${mainEntry} is a main-only entry`);

  const entrySource = read(mainEntry);
  const preload = entrySource.match(/preload:\s*path\.join\(__dirname,\s*"([^"]+)"\)/);
  assert.ok(preload, `${mainEntry} declares a preload script`);
  const preloadFile = toPosix(
    path.resolve(path.dirname(path.join(ROOT, mainEntry)), preload[1]),
  );
  assert.ok(fs.existsSync(path.join(ROOT, preloadFile)), `${preloadFile} exists`);
  assert.equal(roleOf(preloadFile), "main", `${preloadFile} is a main-only module`);
});

test("features never import app modules", () => {
  for (const file of sourceFiles.filter((entry) => featureOf(entry))) {
    for (const specifier of relativeRequires(file)) {
      const target = resolveRequire(file, specifier);
      if (!target) {
        continue;
      }
      assert.ok(!target.startsWith("src/app/"), `${file} must not import ${target}`);
    }
  }
});

test("features only expose service and api modules to other features", () => {
  const privateSuffixes = [".repository.js", ".view.js", ".model.js", ".ipc.js", ".adapter.js"];
  for (const file of sourceFiles.filter((entry) => featureOf(entry))) {
    const owner = featureOf(file);
    for (const specifier of relativeRequires(file)) {
      const target = resolveRequire(file, specifier);
      if (!target) {
        continue;
      }
      const targetFeature = featureOf(target);
      if (!targetFeature || targetFeature === owner) {
        continue;
      }
      assert.ok(
        !privateSuffixes.some((suffix) => target.endsWith(suffix)),
        `${file} must not import private ${target} from feature ${targetFeature}`,
      );
    }
  }
});
