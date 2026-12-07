const assert = require("node:assert/strict");
const test = require("node:test");

const {
  createEngine,
  parseFrontmatter,
  renderTemplate,
} = require("../../src/templates/template.render");

test("parses template frontmatter and keeps unknown keys in the body", () => {
  const parsed = parseFrontmatter(
    [
      "---",
      "title: Weekly Review",
      "tags: [work, planning]",
      "notebook: Journal",
      "status: active",
      "author: me",
      "---",
      "Body text",
    ].join("\n"),
  );

  assert.deepEqual(parsed.metadata, {
    title: "Weekly Review",
    tags: ["work", "planning"],
    notebook: "Journal",
    status: "active",
  });
  assert.equal(parsed.content, "---\nauthor: me\n---\nBody text");
});

test("treats a body without frontmatter as plain content", () => {
  const parsed = parseFrontmatter("Just a body");
  assert.deepEqual(parsed.metadata, {});
  assert.equal(parsed.content, "Just a body");
});

test("renders metadata and body with liquid variables", async () => {
  const engine = createEngine({ uuid: () => "uuid-1" });
  const template = {
    _id: "note:template:daily",
    bookId: "template",
    status: "none",
    tags: [],
    body: "---\ntitle: Daily\nnotebook: Journal\n---\nTask {% uuid %}",
  };

  const rendered = await renderTemplate(template, {
    engine,
    ensureTags: (names) => names.map((name) => `tag:${name}`),
    resolveBookId: () => "book:journal",
  });

  assert.equal(rendered.title, "Daily");
  assert.deepEqual(rendered.tags, []);
  assert.equal(rendered.bookId, "book:journal");
  assert.equal(rendered.status, "none");
  assert.equal(rendered.body, "Task uuid-1");
  assert.equal(rendered.sourceTemplateId, "note:template:daily");
});

test("falls back to the template tags and status when metadata omits them", async () => {
  const engine = createEngine();
  const template = {
    _id: "note:template:fallback",
    bookId: "template",
    status: "completed",
    tags: ["tag:existing"],
    body: "Body",
  };

  const rendered = await renderTemplate(template, { engine });

  assert.deepEqual(rendered.tags, ["tag:existing"]);
  assert.equal(rendered.status, "completed");
  assert.equal(rendered.bookId, undefined);
});

test("throws on strict variable references without data", async () => {
  const engine = createEngine();
  await assert.rejects(
    renderTemplate({ _id: "note:template:x", body: "Hi {{ name }}" }, { engine }),
    /undefined variable/,
  );
});
