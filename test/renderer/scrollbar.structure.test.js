const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.join(__dirname, "..", "..");

const RENDERER_HTML = "src/app/renderer.html";
const PREFERENCES_HTML = "src/preferences/preferences.html";
const SCROLLBARS_CSS = "src/app/styles/scrollbars.css";

function read(relativeFile) {
  return fs.readFileSync(path.join(ROOT, relativeFile), "utf8");
}

function rules(css) {
  // A comment sitting between two rules would otherwise be read as part of the
  // next selector.
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector.trim(),
    body,
  }));
}

// The rail is a sibling of the scroller, so the host's own closing tag bounds
// the region. Balance `<div>`/`</div>` from each host opening tag.
function hostRegions(html) {
  const regions = [];
  for (const match of html.matchAll(/<div class="scroll-host[^"]*" data-scrollbar>/g)) {
    const tags = /<div\b|<\/div>/g;
    tags.lastIndex = match.index;
    let depth = 0;
    let tag;
    while ((tag = tags.exec(html))) {
      depth += tag[0] === "</div>" ? -1 : 1;
      if (depth === 0) {
        break;
      }
    }
    regions.push(html.slice(match.index, tags.lastIndex));
  }
  return regions;
}

test("renderer.html declares four scroll hosts with one scroller and one rail each", () => {
  const html = read(RENDERER_HTML);
  const regions = hostRegions(html);
  assert.equal(regions.length, 4, "exactly four scroll hosts are declared");

  for (const region of regions) {
    assert.equal(
      [...region.matchAll(/data-scroll-scroller/g)].length,
      1,
      "the host holds exactly one scroller",
    );
    assert.equal(
      [...region.matchAll(/class="scrollbar"/g)].length,
      1,
      "the host holds exactly one rail",
    );
  }

  const rails = [
    ...html.matchAll(
      /<div class="scrollbar" aria-hidden="true">\s*<div class="scrollbar-thumb"><\/div>\s*<\/div>/g,
    ),
  ];
  assert.equal(rails.length, 4, "each rail is hidden from assistive tech and holds a thumb");
});

test("the resizers and the statuses stay outside the scroll hosts", () => {
  const regions = hostRegions(read(RENDERER_HTML));
  assert.doesNotMatch(regions[0], /id="sidebar-resizer"/, "the sidebar resizer is not a host child");
  assert.doesNotMatch(
    regions[1],
    /id="note-list-resizer"|id="list-status"/,
    "the note list resizer and status stay outside the host",
  );
  for (const region of regions.slice(2)) {
    assert.doesNotMatch(
      region,
      /class="panel-resizer"|id="status-line"|id="list-status"/,
      "the editor hosts hold no resizer or status line",
    );
  }
});

test("the notebook panel, the note list, the editor body and the preview are the four scrollers", () => {
  const html = read(RENDERER_HTML);
  assert.match(
    html,
    /<nav class="sidebar-nav" aria-label="Library" data-scroll-scroller>/,
    "nav.sidebar-nav is the sidebar scroller",
  );
  assert.match(html, /<ul id="notes" data-scroll-scroller><\/ul>/, "#notes is the list scroller");
  assert.match(
    html,
    /<textarea\s+id="note-body"[^>]*data-scroll-scroller/,
    "textarea#note-body is the editor scroller",
  );
  assert.match(
    html,
    /<div id="preview" class="preview" data-scroll-scroller><\/div>/,
    "div#preview is the preview scroller",
  );
});

test("the editor hosts carry their modifier classes", () => {
  const html = read(RENDERER_HTML);
  assert.match(html, /<div class="scroll-host body-host" data-scrollbar>/, "the body host is declared");
  assert.match(
    html,
    /<div class="scroll-host preview-host" data-scrollbar>/,
    "the preview host is declared",
  );
});

test("each mode hides the whole host whose scroller it hides", () => {
  const css = read(SCROLLBARS_CSS);

  function hideRule(mode, host) {
    return rules(css).find((rule) =>
      rule.selector
        .split(",")
        .map((selector) => selector.replace(/\s+/g, " ").trim())
        .includes(`.split[data-mode="${mode}"] > ${host}`),
    );
  }

  const edit = hideRule("edit", ".preview-host");
  assert.ok(edit, "edit mode hides the preview host, not only the inner scroller");
  assert.match(edit.body, /display:\s*none/, "the preview host is removed from the grid");

  const view = hideRule("view", ".body-host");
  assert.ok(view, "view mode hides the body host, not only the inner scroller");
  assert.match(view.body, /display:\s*none/, "the body host is removed from the grid");
});

test("the native scrollbar is hidden vertically only, and only after the view reports ready", () => {
  const css = read(SCROLLBARS_CSS);
  assert.doesNotMatch(
    css,
    /::-webkit-scrollbar\s*\{[^}]*display:\s*none/,
    "no unconditional webkit scrollbar hide",
  );
  assert.doesNotMatch(
    css,
    /scrollbar-width:\s*none/,
    "scrollbar-width: none would also hide the textarea's horizontal bar",
  );

  const hiders = rules(css).filter(
    (rule) => /::-webkit-scrollbar/.test(rule.selector) || /scrollbar-width:\s*none/.test(rule.body),
  );
  assert.ok(hiders.length > 0, "the stylesheet declares the native hide");
  for (const rule of hiders) {
    assert.match(
      rule.selector,
      /\[data-scrollbar-ready\]/,
      `${rule.selector} hides the native scrollbar only under the ready attribute`,
    );
    // Chromium ignores ::-webkit-scrollbar:vertical and every other orientation
    // pseudo-class until a base ::-webkit-scrollbar rule enables custom
    // scrollbars, so the hide has to sit on the base pseudo-element.
    assert.match(
      rule.selector,
      /::-webkit-scrollbar$/,
      `${rule.selector} targets the base scrollbar pseudo-element`,
    );
    assert.match(rule.body, /width:\s*0\b/, `${rule.selector} zeroes the vertical width`);
    assert.doesNotMatch(
      rule.body,
      /height:\s*0\b/,
      `${rule.selector} must leave the horizontal bar's height alone`,
    );
    assert.doesNotMatch(
      rule.body,
      /display:\s*none/,
      `${rule.selector} would hide both axes with display: none`,
    );
  }
});

test("the rail is transparent until the host is scrolling", () => {
  const css = read(SCROLLBARS_CSS);
  const rail = rules(css).find((rule) => rule.selector === ".scrollbar");
  assert.ok(rail, ".scrollbar has a base rule");
  assert.match(rail.body, /opacity:\s*0\b/, "the rail is invisible by default");
  assert.match(
    css,
    /\.scroll-host\.is-scrolling > \.scrollbar\s*\{\s*opacity:\s*1;?\s*\}/,
    "scrolling reveals the rail",
  );
});

test("the scroll modules load model then view then renderer", () => {
  const html = read(RENDERER_HTML);
  const model = html.indexOf("../scroll/scrollbar.model.js");
  const view = html.indexOf("../scroll/scrollbar.view.js");
  const renderer = html.indexOf("./renderer.js");

  assert.ok(model > 0, "the scrollbar model is loaded");
  assert.ok(view > model, "the scrollbar view loads after the model");
  assert.ok(renderer > view, "the renderer entry loads after the scrollbar view");
});

test("the preferences document links the scrollbar stylesheet after motion.css", () => {
  const html = read(PREFERENCES_HTML);
  const motion = html.indexOf("../app/styles/motion.css");
  const scrollbars = html.indexOf("../app/styles/scrollbars.css");

  assert.ok(motion > 0, "preferences links motion.css");
  assert.ok(scrollbars > motion, "preferences links scrollbars.css after motion.css");
});
