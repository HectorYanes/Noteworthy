const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { noteUri } = require("../../src/shared/note-link");

const ROOT = path.join(__dirname, "..", "..");
const source = fs.readFileSync(path.join(ROOT, "src", "app", "renderer.js"), "utf8");

/** Pull a named function out of renderer.js so its behavior can be driven. */
function extract(name) {
  const declaration = source.indexOf(`function ${name}(`);
  assert.notEqual(declaration, -1, `${name} is defined in renderer.js`);
  const start =
    source.slice(declaration - 6, declaration) === "async " ? declaration - 6 : declaration;
  let depth = 0;
  for (let index = source.indexOf("{", start); index < source.length; index += 1) {
    if (source[index] === "{") {
      depth += 1;
    } else if (source[index] === "}") {
      depth -= 1;
      if (depth === 0) {
        return source.slice(start, index + 1);
      }
    }
  }
  throw new Error(`unbalanced ${name}`);
}

const ACTIONS = ["openNoteFromLink", "copyNoteLink", "createNote", "importBookId"].map(extract);

function harness({ notes = [], filter = { kind: "all" }, selectedNote, query = "", copyOk = true } = {}) {
  const calls = [];
  const statuses = [];
  const created = [];
  const state = {
    filter,
    query,
    selectedNote,
    allNotes: notes,
    notebooks: [{ _id: "book:inbox", name: "Inbox" }],
  };
  const context = {
    flushSave: async () => {},
    setStatus: (message, kind) => statuses.push({ message, kind }),
    store: {
      get: () => state,
      set: (patch) => Object.assign(state, patch),
    },
    notesApi: {
      getNote: async (id) => {
        const note = notes.find((item) => item._id === id);
        if (!note) {
          throw new Error(`Note not found: ${id}`);
        }
        return note;
      },
      createNote: async (args) => {
        created.push(args);
        return { _id: "note:new", title: "Untitled", ...args };
      },
    },
    selectFilter: async (kind, value) => {
      calls.push(`filter:${kind}:${value}`);
      state.filter = { kind, value };
    },
    openNote: async (id) => {
      calls.push(`open:${id}`);
      state.selectedNote = notes.find((item) => item._id === id);
    },
    views: {
      notes: { revealSelected: () => calls.push("reveal") },
      library: { render: () => {} },
      editor: { populate: () => {} },
      preview: { render: () => {} },
      tags: { render: () => {} },
    },
    api: {
      copyText: async (text) => {
        calls.push(`clipboard:${text}`);
        return copyOk;
      },
    },
    noteLink: { noteUri },
  };
  const names = Object.keys(context);
  const factory = new Function(
    ...names,
    `${ACTIONS.join("\n")}\nreturn { openNoteFromLink, copyNoteLink, createNote, importBookId };`,
  );
  return { actions: factory(...names.map((name) => context[name])), state, calls, statuses, created };
}

const LIVE = { _id: "note:live", bookId: "book:inbox", title: "Live" };
const GONE = "note:gone";

test("an unknown note id reports and changes nothing else", async () => {
  const { actions, state, calls, statuses } = harness({
    notes: [LIVE],
    filter: { kind: "book", value: "book:inbox" },
    selectedNote: LIVE,
  });
  await actions.openNoteFromLink(GONE);

  assert.deepEqual(calls, []);
  assert.deepEqual(state.filter, { kind: "book", value: "book:inbox" });
  assert.equal(state.selectedNote, LIVE);
  assert.equal(statuses.length, 1);
  assert.equal(statuses[0].kind, "error");
  assert.match(statuses[0].message, /note:gone/);
});

test("a linked note becomes the active filter and is revealed", async () => {
  const { actions, state, calls, statuses } = harness({ notes: [LIVE] });
  await actions.openNoteFromLink(LIVE._id);

  assert.deepEqual(calls, ["filter:book:book:inbox", "open:note:live", "reveal"]);
  assert.deepEqual(state.filter, { kind: "book", value: "book:inbox" });
  assert.equal(state.selectedNote, LIVE);
  assert.equal(statuses.at(-1).kind, "info");
});

test("a trashed note opens on the Trash filter, not a notebook filter", async () => {
  const trashed = { _id: "note:trashed", bookId: "trash", title: "Old" };
  const { actions, state, created } = harness({ notes: [trashed], filter: { kind: "all" } });
  await actions.openNoteFromLink(trashed._id);

  assert.deepEqual(state.filter, { kind: "trash", value: undefined });
  await actions.createNote();
  assert.notEqual(created.at(-1)?.bookId, "trash", "a new note never lands in Trash");
});

test("a template opens on the Templates filter, not a notebook filter", async () => {
  const template = { _id: "note:template", bookId: "template", title: "Template" };
  const { actions, state } = harness({ notes: [template], filter: { kind: "all" } });
  await actions.openNoteFromLink(template._id);

  assert.deepEqual(state.filter, { kind: "template", value: undefined });
});

test("copying a note link goes through the bridge and is announced", async () => {
  const { actions, calls, statuses } = harness({ notes: [LIVE], selectedNote: LIVE });
  await actions.copyNoteLink();

  assert.deepEqual(calls, [`clipboard:${noteUri(LIVE._id)}`]);
  assert.deepEqual(statuses, [{ message: "Note link copied", kind: "info" }]);
});

test("copying the note a context menu points at ignores the selection", async () => {
  const other = { _id: "note:other", bookId: "book:inbox", title: "Other" };
  const { actions, calls } = harness({ notes: [LIVE, other], selectedNote: LIVE });
  await actions.copyNoteLink(other._id);

  assert.deepEqual(calls, [`clipboard:${noteUri(other._id)}`]);
});

test("copying with nothing selected reports instead of writing", async () => {
  const { actions, calls, statuses } = harness({ notes: [] });
  await actions.copyNoteLink();

  assert.deepEqual(calls, []);
  assert.equal(statuses.length, 1);
  assert.equal(statuses[0].kind, "info");
});

test("a clipboard that refuses reports an error instead of success", async () => {
  const { actions, calls, statuses } = harness({ notes: [LIVE], selectedNote: LIVE, copyOk: false });
  await actions.copyNoteLink();

  assert.deepEqual(calls, [`clipboard:${noteUri(LIVE._id)}`]);
  assert.equal(statuses.length, 1);
  assert.equal(statuses[0].kind, "error");
  assert.equal(statuses[0].message, "Could not copy the note link");
});
