const assert = require("node:assert/strict");
const test = require("node:test");

const {
  FADE_MS,
  MIN_THUMB,
  thumbGeometry,
} = require("../../src/scroll/scrollbar.model");

test("the model exposes the documented constants", () => {
  assert.equal(MIN_THUMB, 24);
  assert.equal(FADE_MS, 800);
});

test("a scroller that does not overflow has no thumb", () => {
  assert.equal(thumbGeometry({ viewport: 100, content: 100, scrollTop: 0, track: 200 }), null);
  assert.equal(thumbGeometry({ viewport: 100, content: 40, scrollTop: 0, track: 200 }), null);
});

test("an empty track has no thumb", () => {
  assert.equal(thumbGeometry({ viewport: 100, content: 200, scrollTop: 0, track: 0 }), null);
  assert.equal(thumbGeometry({ viewport: 100, content: 200, scrollTop: 0, track: -5 }), null);
});

test("content twice the viewport takes half the track", () => {
  assert.deepEqual(thumbGeometry({ viewport: 100, content: 200, scrollTop: 0, track: 200 }), {
    height: 100,
    top: 0,
  });
});

test("a huge content clamps the thumb to MIN_THUMB", () => {
  const geometry = thumbGeometry({ viewport: 10, content: 100000, scrollTop: 0, track: 200 });
  assert.equal(geometry.height, MIN_THUMB);
});

test("a custom minThumb is respected", () => {
  const geometry = thumbGeometry({
    viewport: 10,
    content: 1000,
    scrollTop: 0,
    track: 200,
    minThumb: 60,
  });
  assert.equal(geometry.height, 60);
});

test("scrollTop at the start pins the thumb to the top", () => {
  assert.deepEqual(thumbGeometry({ viewport: 100, content: 400, scrollTop: 0, track: 200 }), {
    height: 50,
    top: 0,
  });
});

test("scrollTop at maxScroll pins the thumb to the bottom", () => {
  const track = 200;
  const geometry = thumbGeometry({ viewport: 100, content: 400, scrollTop: 300, track });
  assert.deepEqual(geometry, { height: 50, top: track - 50 });
});

test("an out-of-range scrollTop clamps to the track", () => {
  const track = 200;
  assert.equal(thumbGeometry({ viewport: 100, content: 400, scrollTop: -50, track }).top, 0);
  assert.equal(
    thumbGeometry({ viewport: 100, content: 400, scrollTop: 9999, track }).top,
    track - 50,
  );
});
