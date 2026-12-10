const assert = require("node:assert/strict");
const test = require("node:test");
const { EventEmitter } = require("node:events");

const { createNoteLinks } = require("../src/app/deep-link");

const ID = "note:6f1b3c1e-6a0e-4d3e-9a2b-0d5c1f8e7a11";
const OTHER = "note:1d2e3f40-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

function fakeApp({ packaged = true, registered = false } = {}) {
  const app = new EventEmitter();
  app.isPackaged = packaged;
  app.registered = registered;
  app.setCalls = [];
  app.isDefaultProtocolClient = () => app.registered;
  app.setAsDefaultProtocolClient = (scheme) => {
    app.setCalls.push(scheme);
    app.registered = true;
    return true;
  };
  return app;
}

function harness(options = {}) {
  const app = fakeApp(options);
  const opened = [];
  const focused = [];
  const links = createNoteLinks({
    app,
    argv: options.argv ?? ["/usr/bin/noteworthy"],
    focusWindow: () => focused.push("focus"),
    openNote: (id) => opened.push(id),
  });
  links.attach();
  return { app, links, opened, focused };
}

test("a link that arrives before the window is ready waits for it", () => {
  const { links, opened } = harness({ argv: ["/usr/bin/noteworthy", `noteworthy://note/${ID}`] });
  assert.deepEqual(opened, [], "nothing opens before markReady");
  links.markReady();
  assert.deepEqual(opened, [ID]);
});

test("a second instance focuses the window and opens its note", () => {
  const { app, links, opened, focused } = harness();
  links.markReady();
  app.emit("second-instance", {}, ["/usr/bin/noteworthy", `noteworthy://note/${OTHER}`]);
  assert.deepEqual(focused, ["focus"]);
  assert.deepEqual(opened, [OTHER]);
});

test("a second instance without a link only focuses the window", () => {
  const { app, links, opened, focused } = harness();
  links.markReady();
  app.emit("second-instance", {}, ["/usr/bin/noteworthy", "--no-sandbox"]);
  assert.deepEqual(focused, ["focus"]);
  assert.deepEqual(opened, []);
});

test("macOS open-url opens the note and prevents the default", () => {
  const { app, links, opened, focused } = harness();
  links.markReady();
  let prevented = false;
  app.emit("open-url", { preventDefault: () => (prevented = true) }, `noteworthy://note/${ID}`);
  assert.equal(prevented, true);
  assert.deepEqual(focused, ["focus"]);
  assert.deepEqual(opened, [ID]);
});

test("a foreign or malformed open-url is ignored", () => {
  const { app, links, opened } = harness();
  links.markReady();
  app.emit("open-url", { preventDefault: () => {} }, "https://example.com/");
  app.emit("open-url", { preventDefault: () => {} }, "noteworthy://nope");
  app.emit("open-url", { preventDefault: () => {} }, "not a url");
  assert.deepEqual(opened, []);
});

test("the scheme is registered once, and only when packaged", () => {
  const packaged = harness({ packaged: true });
  assert.deepEqual(packaged.app.setCalls, ["noteworthy"]);

  const fromSource = harness({ packaged: false });
  assert.deepEqual(fromSource.app.setCalls, [], "a source run cannot register a protocol");
});

test("an already registered scheme is not set again", () => {
  const { app } = harness({ registered: true });
  assert.deepEqual(app.setCalls, []);
});

test("links arriving while ready open immediately, in order", () => {
  const { app, links, opened } = harness();
  links.markReady();
  app.emit("second-instance", {}, ["/usr/bin/noteworthy", `noteworthy://note/${ID}`]);
  app.emit("second-instance", {}, ["/usr/bin/noteworthy", `noteworthy://note/${OTHER}`]);
  assert.deepEqual(opened, [ID, OTHER]);
});
