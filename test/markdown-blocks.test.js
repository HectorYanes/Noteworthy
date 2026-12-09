const assert = require("node:assert/strict");
const test = require("node:test");

const { renderMarkdown } = require("../src/shared/markdown");

test("renders a pipe table with a header and a body", () => {
  assert.equal(
    renderMarkdown(["| Name | Age |", "| --- | --- |", "| Ana | 30 |"].join("\n")),
    [
      "<table>",
      "<thead>",
      "<tr><th>Name</th><th>Age</th></tr>",
      "</thead>",
      "<tbody>",
      "<tr><td>Ana</td><td>30</td></tr>",
      "</tbody>",
      "</table>",
    ].join("\n"),
  );
});

test("accepts a table without outer pipes and pads short rows", () => {
  assert.equal(
    renderMarkdown(["a | b", "--- | ---", "1 | 2", "3 |"].join("\n")),
    [
      "<table>",
      "<thead>",
      "<tr><th>a</th><th>b</th></tr>",
      "</thead>",
      "<tbody>",
      "<tr><td>1</td><td>2</td></tr>",
      "<tr><td>3</td><td></td></tr>",
      "</tbody>",
      "</table>",
    ].join("\n"),
  );
});

test("drops cells beyond the header width instead of growing the row", () => {
  assert.equal(
    renderMarkdown(["| a |", "| --- |", "| 1 | 2 |"].join("\n")),
    [
      "<table>",
      "<thead>",
      "<tr><th>a</th></tr>",
      "</thead>",
      "<tbody>",
      "<tr><td>1</td></tr>",
      "</tbody>",
      "</table>",
    ].join("\n"),
  );
});

test("maps the delimiter colons to alignment classes", () => {
  const html = renderMarkdown(
    ["| l | c | r | n |", "| :--- | :---: | ---: | --- |", "| 1 | 2 | 3 | 4 |"].join("\n"),
  );

  assert.match(html, /<th class="align-left">l<\/th>/);
  assert.match(html, /<th class="align-center">c<\/th>/);
  assert.match(html, /<th class="align-right">r<\/th>/);
  assert.match(html, /<th>n<\/th>/);
  assert.match(html, /<td class="align-right">3<\/td>/);
});

test("leaves pipes alone when no delimiter row follows", () => {
  assert.equal(renderMarkdown("a | b"), "<p>a | b</p>");
  assert.equal(renderMarkdown(["a | b", "not a delimiter"].join("\n")), "<p>a | b not a delimiter</p>");
  assert.equal(renderMarkdown(["a | b", "-- | --", "1 | 2"].join("\n")), "<p>a | b -- | -- 1 | 2</p>");
});

test("renders inline formatting inside table cells", () => {
  const html = renderMarkdown(["| **b** | `c` |", "| --- | --- |", "| [x](https://a.test) | y |"].join("\n"));

  assert.match(html, /<th><strong>b<\/strong><\/th>/);
  assert.match(html, /<th><code>c<\/code><\/th>/);
  assert.match(html, /<td><a href="https:\/\/a.test" rel="noreferrer noopener">x<\/a><\/td>/);
});

test("a table ends at the first line that is not a row", () => {
  assert.equal(
    renderMarkdown(["| a |", "| --- |", "| 1 |", "after"].join("\n")),
    [
      "<table>",
      "<thead>",
      "<tr><th>a</th></tr>",
      "</thead>",
      "<tbody>",
      "<tr><td>1</td></tr>",
      "</tbody>",
      "</table>",
      "<p>after</p>",
    ].join("\n"),
  );
});

test("renders unchecked and checked task items", () => {
  assert.equal(
    renderMarkdown(["- [ ] todo", "- [x] done", "* [X] also done"].join("\n")),
    "<ul>" +
      '<li class="task-item"><label><input type="checkbox" disabled> todo</label></li>' +
      '<li class="task-item"><label><input type="checkbox" disabled checked> done</label></li>' +
      '<li class="task-item"><label><input type="checkbox" disabled checked> also done</label></li>' +
      "</ul>",
  );
});

test("keeps plain list items next to task items", () => {
  assert.equal(
    renderMarkdown(["- [ ] task", "- plain"].join("\n")),
    "<ul>" +
      '<li class="task-item"><label><input type="checkbox" disabled> task</label></li>' +
      "<li>plain</li>" +
      "</ul>",
  );
});

test("only a bracketed space or x marks a task", () => {
  assert.equal(renderMarkdown("- [y] nope"), "<ul><li>[y] nope</li></ul>");
  assert.equal(renderMarkdown("- [] nope"), "<ul><li>[] nope</li></ul>");
  assert.equal(renderMarkdown("- [ ]"), "<ul><li>[ ]</li></ul>");
});

test("renders a callout with its title and body", () => {
  assert.equal(
    renderMarkdown(["> [!NOTE]", "> Remember this"].join("\n")),
    '<blockquote class="callout callout-note"><p class="callout-title">Note</p><p>Remember this</p></blockquote>',
  );
});

test("maps every callout type to its class and title", () => {
  const cases = [
    ["NOTE", "note", "Note"],
    ["TIP", "tip", "Tip"],
    ["IMPORTANT", "important", "Important"],
    ["WARNING", "warning", "Warning"],
    ["CAUTION", "caution", "Caution"],
  ];

  for (const [type, slug, title] of cases) {
    assert.equal(
      renderMarkdown([`> [!${type}]`, "> body"].join("\n")),
      `<blockquote class="callout callout-${slug}"><p class="callout-title">${title}</p><p>body</p></blockquote>`,
      type,
    );
  }

  assert.equal(
    renderMarkdown(["> [!tip]", "> body"].join("\n")),
    '<blockquote class="callout callout-tip"><p class="callout-title">Tip</p><p>body</p></blockquote>',
  );
});

test("an unknown callout type stays a plain blockquote", () => {
  assert.equal(
    renderMarkdown(["> [!DANGER]", "> body"].join("\n")),
    "<blockquote><p>[!DANGER] body</p></blockquote>",
  );
});

test("groups consecutive quote lines and splits callout paragraphs on a blank quote", () => {
  assert.equal(
    renderMarkdown(["> one", "> two"].join("\n")),
    "<blockquote><p>one two</p></blockquote>",
  );
  assert.equal(
    renderMarkdown(["> [!WARNING]", "> first", ">", "> second"].join("\n")),
    '<blockquote class="callout callout-warning"><p class="callout-title">Warning</p><p>first</p><p>second</p></blockquote>',
  );
});

test("a callout with no body still renders its title", () => {
  assert.equal(
    renderMarkdown("> [!IMPORTANT]"),
    '<blockquote class="callout callout-important"><p class="callout-title">Important</p></blockquote>',
  );
});

test("escapes user text in every new block", () => {
  assert.equal(
    renderMarkdown(["| <b>x</b> |", "| --- |", "| <img src=x onerror=alert(1)> |"].join("\n")),
    [
      "<table>",
      "<thead>",
      "<tr><th>&lt;b&gt;x&lt;/b&gt;</th></tr>",
      "</thead>",
      "<tbody>",
      "<tr><td>&lt;img src=x onerror=alert(1)&gt;</td></tr>",
      "</tbody>",
      "</table>",
    ].join("\n"),
  );

  assert.equal(
    renderMarkdown("- [ ] <script>alert(1)</script>"),
    '<ul><li class="task-item"><label><input type="checkbox" disabled> &lt;script&gt;alert(1)&lt;/script&gt;</label></li></ul>',
  );

  assert.equal(
    renderMarkdown(["> [!NOTE]", '> <a href="javascript:alert(1)">x</a>'].join("\n")),
    '<blockquote class="callout callout-note"><p class="callout-title">Note</p><p>&lt;a href=&quot;javascript:alert(1)&quot;&gt;x&lt;/a&gt;</p></blockquote>',
  );
});

test("a crafted delimiter row cannot inject attributes", () => {
  assert.equal(
    renderMarkdown(['| a |', '| ---" onload="x |', "| 1 |"].join("\n")),
    "<p>| a | | ---&quot; onload=&quot;x | | 1 |</p>",
  );
});

test("renders a document that mixes tables, task lists and callouts", () => {
  const html = renderMarkdown(
    [
      "# Plan",
      "",
      "| step | done |",
      "| --- | :---: |",
      "| write | yes |",
      "",
      "- [x] map the pipeline",
      "- [ ] write the tests",
      "",
      "> [!TIP]",
      "> Keep the rules pure.",
    ].join("\n"),
  );

  assert.match(html, /<h1>Plan<\/h1>/);
  assert.match(html, /<th class="align-center">done<\/th>/);
  assert.match(html, /<li class="task-item"><label><input type="checkbox" disabled checked> map the pipeline/);
  assert.match(html, /<blockquote class="callout callout-tip">/);
});

test("a quote made only of markers keeps the empty paragraph it rendered before", () => {
  assert.equal(renderMarkdown(">"), "<blockquote><p></p></blockquote>");
  assert.equal(renderMarkdown("> "), "<blockquote><p></p></blockquote>");
});

test("a callout without a body renders no body paragraph", () => {
  assert.equal(
    renderMarkdown("> [!NOTE]"),
    '<blockquote class="callout callout-note"><p class="callout-title">Note</p></blockquote>',
  );
});
