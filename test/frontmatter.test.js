const assert = require("node:assert/strict");
const test = require("node:test");

const { parseFrontmatter } = require("../src/shared/frontmatter");

test("parses a leading frontmatter block into attributes and body", () => {
  const { attributes, body } = parseFrontmatter("---\nstatus: active\n---\n# Title\n\nBody");

  assert.deepEqual(attributes, { status: "active" });
  assert.equal(body, "# Title\n\nBody");
});

test("parses inline arrays and quoted values", () => {
  const { attributes } = parseFrontmatter(
    '---\ntags: [work, "deep work"]\nnotebook: "Work Notes"\n---\n',
  );

  assert.deepEqual(attributes.tags, ["work", "deep work"]);
  assert.equal(attributes.notebook, "Work Notes");
});

test("keeps unknown keys in attributes", () => {
  const { attributes } = parseFrontmatter("---\ntags: [a]\nauthor: Ada\n---\nBody");

  assert.equal(attributes.author, "Ada");
  assert.deepEqual(attributes.tags, ["a"]);
});

test("ignores a block that does not start the document", () => {
  const text = "# Title\n\n---\nstatus: active\n---\n";

  assert.deepEqual(parseFrontmatter(text), { attributes: {}, body: text });
});

test("returns the whole text when the block is unterminated", () => {
  const text = "---\nstatus: active\nBody";

  assert.deepEqual(parseFrontmatter(text), { attributes: {}, body: text });
});

test("reads a block written with CRLF line endings", () => {
  const { attributes, body } = parseFrontmatter("---\r\nstatus: active\r\n---\r\nBody");

  assert.deepEqual(attributes, { status: "active" });
  assert.equal(body, "Body");
});

test("reads an empty block as no attributes and the remaining body", () => {
  const { attributes, body } = parseFrontmatter("---\n---\nBody");

  assert.deepEqual(attributes, {});
  assert.equal(body, "Body");
});

test("returns the input unchanged when there is no frontmatter", () => {
  assert.deepEqual(parseFrontmatter(""), { attributes: {}, body: "" });
  assert.deepEqual(parseFrontmatter("# Just a heading"), {
    attributes: {},
    body: "# Just a heading",
  });
});

test("keeps a block with a bare paragraph as body instead of frontmatter", () => {
  const text = "---\n\npara\n---\nBody";

  assert.deepEqual(parseFrontmatter(text), { attributes: {}, body: text });
});
