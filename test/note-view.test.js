const assert = require("node:assert/strict");
const test = require("node:test");

const {
  bookIdForFilter,
  compareNotes,
  countByBook,
  countByStatus,
  countByTag,
  excerpt,
  filterNotes,
  formatDateTime,
  isPseudoBookId,
  matchesQuery,
  relativeTime,
  searchNotes,
  selectionAttributes,
} = require("../src/shared/note-view");
const { listAnnouncement } = require("../src/notes/notes.view");

const NOW = Date.parse("2026-12-02T12:00:00Z");

function note(overrides = {}) {
  return {
    _id: "note:1",
    bookId: "book:inbox",
    title: "Untitled",
    body: "",
    tags: [],
    status: "none",
    pinned: false,
    updatedAt: NOW,
    ...overrides,
  };
}

test("builds an excerpt from the first meaningful line", () => {
  assert.equal(excerpt(""), "");
  assert.equal(excerpt("   \n\n  "), "");
  assert.equal(excerpt("# Heading\n\nHello **world**", 120), "Hello world");
  assert.equal(excerpt("- first item\n- second", 120), "first item");
  assert.equal(excerpt("> quoted text", 120), "quoted text");
  assert.equal(excerpt("```js\nconst a = 1;\n```", 120), "const a = 1;");
  assert.equal(excerpt("[link](https://example.com) and `code`", 120), "link and code");
  assert.equal(excerpt("Hello world again", 11), "Hello world…");
  assert.equal(excerpt("Short", 11), "Short");
});

test("formats relative times", () => {
  assert.equal(relativeTime(NOW - 5_000, NOW), "just now");
  assert.equal(relativeTime(NOW + 5_000, NOW), "just now");
  assert.equal(relativeTime(NOW - 5 * 60_000, NOW), "5m");
  assert.equal(relativeTime(NOW - 3 * 3_600_000, NOW), "3h");
  assert.equal(relativeTime(NOW - 2 * 86_400_000, NOW), "2d");
  assert.equal(relativeTime(NOW - 10 * 86_400_000, NOW), "Nov 22");
});

test("formats absolute timestamps with an explicit locale and timezone", () => {
  const timestamp = Date.parse("2026-12-02T07:05:29Z");
  assert.equal(
    formatDateTime(timestamp, { locale: "en-US", timeZone: "UTC" }),
    "Dec 2, 2026, 7:05 AM",
  );
  assert.equal(formatDateTime(undefined), "");
  assert.equal(formatDateTime(0), "");
  assert.equal(formatDateTime("not a date"), "");
});

test("matches a query against title and body", () => {
  const item = note({ title: "Groceries", body: "milk and eggs" });
  assert.equal(matchesQuery(item, ""), true);
  assert.equal(matchesQuery(item, "milk"), true);
  assert.equal(matchesQuery(item, "GROCER"), true);
  assert.equal(matchesQuery(item, "bread"), false);
});

test("filters notes by query, book, status, and tag", () => {
  const notes = [
    note({ _id: "note:a", bookId: "book:inbox", title: "Alpha", body: "first" }),
    note({ _id: "note:b", bookId: "book:work", title: "Beta", body: "alpha too" }),
    note({ _id: "note:c", bookId: "book:work", title: "Gamma", status: "active", tags: ["tag:x"] }),
  ];

  assert.deepEqual(
    filterNotes(notes, { query: "alpha" }).map((item) => item._id),
    ["note:a", "note:b"],
  );
  assert.deepEqual(
    filterNotes(notes, { bookId: "book:work" }).map((item) => item._id),
    ["note:b", "note:c"],
  );
  assert.deepEqual(
    filterNotes(notes, { status: "active" }).map((item) => item._id),
    ["note:c"],
  );
  assert.deepEqual(
    filterNotes(notes, { tagId: "tag:x" }).map((item) => item._id),
    ["note:c"],
  );
  assert.deepEqual(
    filterNotes(notes, { bookId: "book:work", query: "alpha" }).map((item) => item._id),
    ["note:b"],
  );
  assert.equal(filterNotes(notes, {}).length, 3);
});

test("resolves the pseudo-notebook behind a special filter", () => {
  assert.equal(bookIdForFilter({ kind: "book", value: "book:work" }), "book:work");
  assert.equal(bookIdForFilter({ kind: "trash", value: undefined }), "trash");
  assert.equal(bookIdForFilter({ kind: "template", value: undefined }), "template");
  assert.equal(bookIdForFilter({ kind: "all", value: undefined }), undefined);
  assert.equal(bookIdForFilter(undefined), undefined);
});

test("excludes pseudo-notebooks from ordinary filters", () => {
  const notes = [
    note({ _id: "note:real", bookId: "book:inbox" }),
    note({ _id: "note:trashed", bookId: "trash" }),
    note({ _id: "note:template", bookId: "template" }),
  ];

  assert.deepEqual(
    filterNotes(notes, {}).map((item) => item._id),
    ["note:real"],
  );
  assert.deepEqual(
    filterNotes(notes, { bookId: "trash" }).map((item) => item._id),
    ["note:trashed"],
  );
  assert.deepEqual(
    filterNotes(notes, { bookId: "template" }).map((item) => item._id),
    ["note:template"],
  );
  assert.equal(isPseudoBookId("trash"), true);
  assert.equal(isPseudoBookId("template"), true);
  assert.equal(isPseudoBookId("book:inbox"), false);
});

test("searches every live note globally, including tag names", () => {
  const tags = [
    { _id: "tag:x", name: "urgent" },
    { _id: "tag:y", name: "archive" },
  ];
  const notes = [
    note({ _id: "note:a", bookId: "book:inbox", title: "Groceries", body: "milk" }),
    note({ _id: "note:b", bookId: "book:work", title: "Beta", body: "alpha too" }),
    note({ _id: "note:c", bookId: "book:work", title: "Gamma", tags: ["tag:x"] }),
    note({ _id: "note:d", bookId: "trash", title: "urgent trash" }),
    note({ _id: "note:e", bookId: "template", title: "urgent template" }),
  ];

  assert.deepEqual(
    searchNotes(notes, { query: "alpha", tags }).map((item) => item._id),
    ["note:b"],
  );
  assert.deepEqual(
    searchNotes(notes, { query: "URGENT", tags }).map((item) => item._id),
    ["note:c"],
  );
  assert.deepEqual(
    searchNotes(notes, { query: "milk", tags }).map((item) => item._id),
    ["note:a"],
  );
  assert.deepEqual(searchNotes(notes, { query: "bread", tags }), []);
  assert.deepEqual(
    searchNotes(notes, { query: "", tags }).map((item) => item._id),
    ["note:a", "note:b", "note:c"],
  );
  assert.deepEqual(searchNotes(notes, { query: "archive", tags }), []);
});

test("sorts pinned notes first, then most recently updated", () => {
  const notes = [
    note({ _id: "old", updatedAt: NOW - 100 }),
    note({ _id: "pinned", pinned: true, updatedAt: NOW - 500 }),
    note({ _id: "new", updatedAt: NOW }),
  ];
  assert.deepEqual(
    notes.sort(compareNotes).map((item) => item._id),
    ["pinned", "new", "old"],
  );
});

test("counts notes by book, status, and tag", () => {
  const notes = [
    note({ bookId: "book:inbox", status: "none" }),
    note({ bookId: "book:inbox", status: "active", tags: ["tag:x"] }),
    note({ bookId: "book:work", status: "completed", tags: ["tag:x", "tag:y"] }),
  ];

  assert.deepEqual(countByBook(notes), { "book:inbox": 2, "book:work": 1 });
  assert.deepEqual(countByStatus(notes), {
    none: 1,
    active: 1,
    onHold: 0,
    completed: 1,
    dropped: 0,
  });
  assert.deepEqual(countByTag(notes), { "tag:x": 2, "tag:y": 1 });
});

test("marks only the active row as current for assistive tech", () => {
  assert.deepEqual(selectionAttributes(true), { "aria-current": "true" });
  assert.deepEqual(selectionAttributes(false), {});
  assert.deepEqual(selectionAttributes(undefined), {});
});

test("announces the visible note count or the reason the list is empty", () => {
  assert.equal(listAnnouncement({ kind: "all" }, "", 12), "12 notes");
  assert.equal(listAnnouncement({ kind: "all" }, "", 1), "1 note");
  assert.equal(listAnnouncement({ kind: "all" }, "", 0), "Nothing here yet.");
  assert.equal(listAnnouncement({ kind: "trash" }, "", 0), "Trash is empty.");
  assert.equal(listAnnouncement({ kind: "book", value: "book:x" }, "", 0), "This notebook is empty.");
  assert.equal(
    listAnnouncement({ kind: "all" }, "milk", 0),
    "No notes match \u201cmilk\u201d.",
  );
  assert.equal(listAnnouncement({ kind: "all" }, "milk", 2), "2 notes");
});
