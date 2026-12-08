const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const { escapeHtml, renderMarkdown } = require("../src/shared/markdown");

test("escapes raw HTML instead of passing it through", () => {
  assert.equal(escapeHtml('<script>alert("x")</script>'), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
  assert.equal(renderMarkdown("<b>bold</b>"), "<p>&lt;b&gt;bold&lt;/b&gt;</p>");
});

test("renders headings and paragraphs", () => {
  assert.equal(renderMarkdown("# Title"), "<h1>Title</h1>");
  assert.equal(renderMarkdown("### Deep"), "<h3>Deep</h3>");
  assert.equal(
    renderMarkdown("first line\nsecond line\n\nnext paragraph"),
    "<p>first line second line</p>\n<p>next paragraph</p>",
  );
});

test("renders emphasis and strong text", () => {
  assert.equal(renderMarkdown("**bold** and *italic*"), "<p><strong>bold</strong> and <em>italic</em></p>");
  assert.equal(renderMarkdown("__bold__ and _italic_"), "<p><strong>bold</strong> and <em>italic</em></p>");
});

test("keeps inline code literal", () => {
  assert.equal(
    renderMarkdown("use `**not bold**` here"),
    "<p>use <code>**not bold**</code> here</p>",
  );
  assert.equal(renderMarkdown("`<b>`"), "<p><code>&lt;b&gt;</code></p>");
});

test("renders fenced code blocks", () => {
  assert.equal(
    renderMarkdown("```js\nconst x = 1 < 2;\n```"),
    '<pre><code class="language-js">const x = 1 &lt; 2;</code></pre>',
  );
  assert.equal(
    renderMarkdown("```\nplain <code>\n```"),
    "<pre><code>plain &lt;code&gt;</code></pre>",
  );
});

test("renders unordered and ordered lists", () => {
  assert.equal(
    renderMarkdown("- one\n- two"),
    "<ul><li>one</li><li>two</li></ul>",
  );
  assert.equal(
    renderMarkdown("1. first\n2. second"),
    "<ol><li>first</li><li>second</li></ol>",
  );
});

test("renders safe links and drops unsafe schemes", () => {
  assert.equal(
    renderMarkdown("[Inkdrop](https://inkdrop.app)"),
    '<p><a href="https://inkdrop.app" rel="noreferrer noopener">Inkdrop</a></p>',
  );
  assert.equal(
    renderMarkdown("[click](javascript:alert(1))"),
    "<p>[click](javascript:alert(1))</p>",
  );
});

test("renders blockquotes and horizontal rules", () => {
  assert.equal(renderMarkdown("> quoted"), "<blockquote><p>quoted</p></blockquote>");
  assert.equal(renderMarkdown("---"), "<hr>");
});

test("handles empty input", () => {
  assert.equal(renderMarkdown(""), "");
  assert.equal(renderMarkdown(undefined), "");
});

test("exposes only window.markdown when loaded as a classic script", () => {
  const source = fs.readFileSync(require.resolve("../src/shared/markdown"), "utf8");
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);

  assert.equal("api" in sandbox, false);
  assert.equal("renderMarkdown" in sandbox, false);
  assert.equal(typeof sandbox.window.markdown.renderMarkdown, "function");
});

test("renders images and does not let the link rule swallow them", () => {
  const url = "noteworthy-file:///file:8f2c7a1e-4b3d-4c5a-9e6f-1a2b3c4d5e6f";
  assert.equal(renderMarkdown(`![a cat](${url})`), `<p><img src="${url}" alt="a cat"></p>`);
  assert.equal(
    renderMarkdown(`![a cat](${url})`).includes("<a "),
    false,
    "the image rule runs before the link rule",
  );
  assert.equal(renderMarkdown("![](https://example.com/cat.png)"), '<p><img src="https://example.com/cat.png" alt=""></p>');
});

test("drops image sources outside the allowlist", () => {
  assert.equal(
    renderMarkdown("![x](javascript:alert)"),
    "<p>![x](javascript:alert)</p>",
    "an unsafe scheme is not turned into an img",
  );
  assert.equal(renderMarkdown("![x](data:image/png;base64,AAAA)"), "<p>![x](data:image/png;base64,AAAA)</p>");
  assert.equal(renderMarkdown("![x](./local.png)"), "<p>![x](./local.png)</p>");
});

test("escapes image alt text", () => {
  assert.equal(
    renderMarkdown('![a "quoted" <b>](/x.png)'),
    '<p>![a &quot;quoted&quot; &lt;b&gt;](/x.png)</p>',
    "a rejected source keeps the escaped text",
  );
  assert.equal(
    renderMarkdown('![a "quoted" <b>](https://example.com/x.png)'),
    '<p><img src="https://example.com/x.png" alt="a &quot;quoted&quot; &lt;b&gt;"></p>',
  );
});

test("keeps emphasis out of image and link attributes", () => {
  assert.equal(
    renderMarkdown("![x](https://e.com/a_b_c.png)"),
    '<p><img src="https://e.com/a_b_c.png" alt="x"></p>',
  );
  assert.equal(
    renderMarkdown("![alt_text](https://e.com/x.png)"),
    '<p><img src="https://e.com/x.png" alt="alt_text"></p>',
  );
  assert.equal(
    renderMarkdown("[x](https://e.com/a_b_c.png)"),
    '<p><a href="https://e.com/a_b_c.png" rel="noreferrer noopener">x</a></p>',
  );
});

test("still emphasises the text of a link", () => {
  assert.equal(
    renderMarkdown("[**bold**](https://e.com)"),
    '<p><a href="https://e.com" rel="noreferrer noopener"><strong>bold</strong></a></p>',
  );
});
