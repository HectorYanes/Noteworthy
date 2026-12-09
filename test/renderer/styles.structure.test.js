const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { STYLE_FILES, readStyles } = require("../support/css");

const ROOT = path.join(__dirname, "..", "..");
const STYLES_DIR = path.join(ROOT, "src", "app", "styles");

const DOCUMENTS = [
  { name: "renderer", file: path.join(ROOT, "src", "app", "renderer.html") },
  { name: "preferences", file: path.join(ROOT, "src", "preferences", "preferences.html") },
];

function stylesheetLinks(html) {
  return [...html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*>/g)].map(([tag]) => {
    const href = tag.match(/\bhref="([^"]+)"/);
    assert.ok(href, `the stylesheet link declares an href: ${tag}`);
    return href[1];
  });
}

function expectedHrefs(documentFile) {
  return STYLE_FILES.map((styleFile) => {
    const relative = path.relative(path.dirname(documentFile), path.join(ROOT, styleFile));
    return (relative.startsWith(".") ? relative : `./${relative}`).split(path.sep).join("/");
  });
}

test("every stylesheet link in both documents resolves inside src/app/styles", () => {
  for (const document of DOCUMENTS) {
    const links = stylesheetLinks(fs.readFileSync(document.file, "utf8"));
    assert.ok(links.length > 0, `${document.name} links its stylesheets`);

    for (const href of links) {
      const resolved = path.resolve(path.dirname(document.file), href);
      assert.ok(
        resolved.startsWith(`${STYLES_DIR}${path.sep}`),
        `${document.name} links ${href} from src/app/styles/`,
      );
      assert.ok(fs.existsSync(resolved), `${document.name} links an existing file: ${href}`);
    }
  }
});

test("each document links the thirteen stylesheets in the documented order", () => {
  for (const document of DOCUMENTS) {
    const links = stylesheetLinks(fs.readFileSync(document.file, "utf8"));
    assert.deepEqual(links, expectedHrefs(document.file), `${document.name} stylesheet order`);
  }
});

test("the single stylesheet file is gone", () => {
  assert.equal(fs.existsSync(path.join(ROOT, "src", "app", "styles.css")), false);
});

test("tag colour tokens are defined only in tokens.css", () => {
  const sources = STYLE_FILES.map((file) => fs.readFileSync(path.join(ROOT, file), "utf8"));
  const owners = [];
  let cursor = 0;
  for (const [index, source] of sources.entries()) {
    owners.push({ file: STYLE_FILES[index], start: cursor, end: cursor + source.length });
    cursor += source.length;
  }

  const definitions = [...readStyles().matchAll(/--tag-[a-z-]+\s*:/g)];
  assert.ok(definitions.length > 0, "the tag colour tokens are defined");

  for (const definition of definitions) {
    const owner = owners.find(({ start, end }) => definition.index >= start && definition.index < end);
    assert.ok(owner, `the declaration ${definition[0]} has an owning file`);
    assert.equal(path.basename(owner.file), "tokens.css", `${definition[0]} is defined in ${owner.file}`);
  }
});
