const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { thumbGeometry } = require("../../src/scroll/scrollbar.model");

const ROOT = path.join(__dirname, "..", "..");
const VIEW = path.join(ROOT, "src", "scroll", "scrollbar.view.js");

function viewSource() {
  return fs.readFileSync(VIEW, "utf8");
}

test("the ready flag is set only after the first measure", () => {
  const source = viewSource();
  const ready = source.indexOf('host.setAttribute("data-scrollbar-ready"');
  const lastMeasure = source.lastIndexOf("recompute();");
  assert.ok(ready > 0, "the view sets data-scrollbar-ready");
  assert.ok(lastMeasure > 0, "the view measures the scroller");
  assert.ok(
    ready > lastMeasure,
    "data-scrollbar-ready must be set after recompute() so a failing measure leaves the native bar",
  );
});

test("the view recomputes when a scroller's content changes without scrolling", () => {
  const source = viewSource();
  const ready = source.indexOf('host.setAttribute("data-scrollbar-ready"');
  const input = source.indexOf('scroller.addEventListener("input", recompute)');
  const observer = source.search(/new global\.MutationObserver\(recompute\)/);
  const observe = source.search(/\.observe\(scroller, \{ childList: true, subtree: true \}\)/);

  assert.ok(ready > 0, "the view sets data-scrollbar-ready");
  assert.ok(input > 0, "an input listener recomputes the thumb");
  assert.ok(observer > 0, "a MutationObserver recomputes the thumb");
  assert.ok(observe > 0, "the observer watches the scroller subtree");
  assert.ok(input < ready, "the input listener is registered before readiness");
  assert.ok(observer < ready, "the observer is registered before readiness");
  assert.ok(observe < ready, "the observer starts before readiness");
});

test("the view measures the rail, not the host", () => {
  const source = viewSource();
  assert.match(source, /track:\s*rail\.clientHeight/);
  assert.match(source, /const travel\s*=\s*rail\.clientHeight\s*-\s*size\.height/);
});

test("a track shorter than the minimum thumb keeps the thumb inside the track", () => {
  const track = 10;
  const geometry = thumbGeometry({ viewport: 10, content: 1000, scrollTop: 990, track });
  assert.deepEqual(geometry, { height: track, top: 0 });
});
