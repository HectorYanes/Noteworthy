const assert = require("node:assert/strict");
const test = require("node:test");

const {
  htmlToMarkdown,
  noteToHtml,
  noteToMarkdown,
  sanitizeFileName,
  titleFromFile,
  titleFromHtml,
  titleFromMarkdown,
} = require("../src/transfer/transfer.service");
const { STATUSES } = require("../src/shared/note-view");
const { NOTE_STATUSES } = require("../src/notes/note.model");

test("the shared status list stays in sync with the note model", () => {
  assert.deepEqual(STATUSES, NOTE_STATUSES);
});

test("takes the first heading as the markdown title", () => {
  assert.equal(titleFromMarkdown("# Hello\n\nBody", "notes"), "Hello");
  assert.equal(titleFromMarkdown("intro\n\n## Later", "notes"), "notes");
  assert.equal(titleFromMarkdown("## Title ##\n", "notes"), "Title");
  assert.equal(titleFromMarkdown("---\ntitle: ignored\n---\n\n# Real", "notes"), "Real");
  assert.equal(titleFromMarkdown("# **Bold** and `code`", "notes"), "Bold and code");
  assert.equal(titleFromMarkdown("", "notes"), "notes");
});

test("takes the note title from the file name when the body has no heading", () => {
  assert.equal(titleFromFile("notes/one.md", "no heading", "Untitled"), "one");
  assert.equal(titleFromFile("one.md", "# Heading", "Untitled"), "Heading");
  assert.equal(titleFromFile("archive.tar.md", "", "Untitled"), "archive.tar");
  assert.equal(titleFromFile("", "", "Untitled"), "Untitled");
});

test("clamps long titles to the model limit", () => {
  const title = titleFromMarkdown(`# ${"x".repeat(400)}`, "notes");
  assert.equal(title.length, 256);
});

test("takes the html document title before the first heading", () => {
  assert.equal(
    titleFromHtml("<title>Page</title><body><h1>Heading</h1></body>", "imported"),
    "Page",
  );
  assert.equal(titleFromHtml("<body><h1>Heading</h1></body>", "imported"), "Heading");
  assert.equal(titleFromHtml("<body><p>No title</p></body>", "imported"), "imported");
  assert.equal(titleFromHtml("<title> A &amp; B </title>", "imported"), "A & B");
});

test("sanitizes file names for the filesystem", () => {
  assert.equal(sanitizeFileName('a/b:c*?"<>|d'), "a-b-c-d");
  assert.equal(sanitizeFileName("  .hidden..  "), "hidden");
  assert.equal(sanitizeFileName("ñandú notes"), "ñandú notes");
  assert.equal(sanitizeFileName(""), "Untitled");
  assert.equal(sanitizeFileName("   "), "Untitled");
  assert.equal(sanitizeFileName("x".repeat(300)).length, 120);
});

test("converts headings, paragraphs, and inline formatting to markdown", () => {
  assert.equal(
    htmlToMarkdown("<h1>Title</h1><p>Hello <strong>bold</strong> and <em>italic</em></p>"),
    "# Title\n\nHello **bold** and *italic*",
  );
  assert.equal(
    htmlToMarkdown("<p>use <code>a &lt; b</code> here</p>"),
    "use `a < b` here",
  );
});

test("converts links, images, rules, and breaks", () => {
  assert.equal(
    htmlToMarkdown('<p><a href="https://example.com">Example</a></p>'),
    "[Example](https://example.com)",
  );
  assert.equal(
    htmlToMarkdown('<p><img src="logo.png" alt="Logo"></p>'),
    "![Logo](logo.png)",
  );
  assert.equal(htmlToMarkdown("<p>a<br>b</p>"), "a\nb");
  assert.equal(htmlToMarkdown("<p>a</p><hr><p>b</p>"), "a\n\n---\n\nb");
});

test("converts lists and blockquotes", () => {
  assert.equal(
    htmlToMarkdown("<ul><li>one</li><li>two</li></ul>"),
    "- one\n- two",
  );
  assert.equal(
    htmlToMarkdown("<ol><li>first</li><li>second</li></ol>"),
    "1. first\n2. second",
  );
  assert.equal(
    htmlToMarkdown("<blockquote><p>quoted</p></blockquote>"),
    "> quoted",
  );
});

test("converts preformatted code with its language", () => {
  assert.equal(
    htmlToMarkdown('<pre><code class="language-js">const x = 1 &lt; 2;</code></pre>'),
    "```js\nconst x = 1 < 2;\n```",
  );
});

test("decodes entities and drops script, style, and head content", () => {
  assert.equal(
    htmlToMarkdown(
      "<head><style>body{color:red}</style></head><body><p>A &amp; B &mdash; C</p><script>alert(1)</script></body>",
    ),
    "A & B — C",
  );
});

test("writes notes as markdown with a single trailing newline", () => {
  assert.equal(noteToMarkdown({ body: "# Hi\n\nText" }), "# Hi\n\nText\n");
  assert.equal(noteToMarkdown({ body: "# Hi\n\n" }), "# Hi\n");
  assert.equal(noteToMarkdown({ body: "" }), "");
  assert.equal(noteToMarkdown({}), "");
});

test("writes a standalone html document for a note", () => {
  const html = noteToHtml({ title: "A & B", body: "# Hi\n\n**bold** <script>x</script>" });

  assert.match(html, /^<!DOCTYPE html>/);
  assert.match(html, /<meta charset="utf-8">/);
  assert.match(html, /<title>A &amp; B<\/title>/);
  assert.match(html, /<h1>A &amp; B<\/h1>/);
  assert.match(html, /<h1>Hi<\/h1>/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.ok(!html.includes("<script>x</script>"));
  assert.match(html, /&lt;script&gt;x&lt;\/script&gt;/);
});
