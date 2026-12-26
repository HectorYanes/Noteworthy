const assert = require("node:assert/strict");
const test = require("node:test");

const {
  DEFAULT_SORT,
  SORT_STORAGE_KEY,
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
  noteComparator,
  normalizeSort,
  notesInBookScope,
  readSort,
  relativeTime,
  searchNotes,
  selectionAttributes,
  sortKey,
  writeSort,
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

function withNotes(overrides) {
  return {
    _id: "note:1",
    title: "Untitled",
    pinned: false,
    updatedAt: NOW,
    createdAt: NOW,
    ...overrides,
  };
}

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
  };
}

test("the default sort matches the pinned-then-updated order the app shipped with", () => {
  const notes = [
    withNotes({ _id: "old", updatedAt: NOW - 100 }),
    withNotes({ _id: "pinned", pinned: true, updatedAt: NOW - 500 }),
    withNotes({ _id: "new", updatedAt: NOW }),
  ];

  assert.deepEqual(
    [...notes].sort(noteComparator()).map((item) => item._id),
    [...notes].sort(compareNotes).map((item) => item._id),
  );
  assert.deepEqual(
    [...notes].sort(noteComparator()).map((item) => item._id),
    ["pinned", "new", "old"],
  );
});

test("sorting by title ignores case and keeps pinned notes first", () => {
  const notes = [
    withNotes({ _id: "b", title: "beta" }),
    withNotes({ _id: "pinned", title: "Zebra", pinned: true }),
    withNotes({ _id: "a", title: "Alpha" }),
  ];

  assert.deepEqual(
    [...notes].sort(noteComparator({ field: "title", direction: "asc" })).map((i) => i._id),
    ["pinned", "a", "b"],
  );
  assert.deepEqual(
    [...notes].sort(noteComparator({ field: "title", direction: "desc" })).map((i) => i._id),
    ["pinned", "b", "a"],
  );
});

test("sorting by created honors the direction and still pins notes first", () => {
  const notes = [
    withNotes({ _id: "middle", createdAt: NOW - 10 }),
    withNotes({ _id: "pinned", createdAt: NOW - 900, pinned: true }),
    withNotes({ _id: "oldest", createdAt: NOW - 100 }),
    withNotes({ _id: "newest", createdAt: NOW }),
  ];

  assert.deepEqual(
    [...notes].sort(noteComparator({ field: "created", direction: "asc" })).map((i) => i._id),
    ["pinned", "oldest", "middle", "newest"],
  );
  assert.deepEqual(
    [...notes].sort(noteComparator({ field: "created", direction: "desc" })).map((i) => i._id),
    ["pinned", "newest", "middle", "oldest"],
  );
});

test("normalizeSort parses the stored key and falls back per field", () => {
  assert.deepEqual(normalizeSort(), DEFAULT_SORT);
  assert.deepEqual(normalizeSort(null), DEFAULT_SORT);
  assert.deepEqual(normalizeSort("bogus:up"), DEFAULT_SORT);
  assert.deepEqual(normalizeSort("title:asc"), { field: "title", direction: "asc" });
  assert.deepEqual(normalizeSort("title"), { field: "title", direction: "asc" });
  assert.deepEqual(normalizeSort("created"), { field: "created", direction: "desc" });
  assert.deepEqual(normalizeSort({ field: "created" }), { field: "created", direction: "desc" });
  assert.deepEqual(normalizeSort({ field: "title", direction: "desc" }), {
    field: "title",
    direction: "desc",
  });

  assert.equal(sortKey({ field: "title", direction: "asc" }), "title:asc");
  assert.equal(sortKey(normalizeSort("bogus")), "updated:desc");
});

test("the sort choice round-trips through storage", () => {
  const storage = memoryStorage();

  assert.deepEqual(readSort(storage), DEFAULT_SORT);

  assert.equal(writeSort(storage, { field: "title", direction: "asc" }), true);
  assert.equal(storage.getItem(SORT_STORAGE_KEY), "title:asc");
  assert.deepEqual(readSort(storage), { field: "title", direction: "asc" });

  const broken = {
    getItem: () => {
      throw new Error("denied");
    },
    setItem: () => {
      throw new Error("quota");
    },
  };
  assert.deepEqual(readSort(broken), DEFAULT_SORT);
  assert.equal(writeSort(broken, DEFAULT_SORT), false);
});

test("an unknown or blank sort falls back to the default", () => {
  assert.deepEqual(normalizeSort(""), DEFAULT_SORT);
  assert.deepEqual(normalizeSort(":"), DEFAULT_SORT);
  assert.deepEqual(normalizeSort({ field: "", direction: "" }), DEFAULT_SORT);
  assert.deepEqual(normalizeSort({ field: 0 }), DEFAULT_SORT);
  assert.deepEqual(normalizeSort({ field: "bogus", direction: "bogus" }), DEFAULT_SORT);
  assert.deepEqual(normalizeSort({ field: "title", direction: "" }), { field: "title", direction: "asc" });
  assert.deepEqual(normalizeSort({ field: "created", direction: "" }), {
    field: "created",
    direction: "desc",
  });
});

test("notesInBookScope returns only real notes inside the notebook subtree scope", () => {
  const notes = [
    note({ _id: "root", bookId: "book:root" }),
    note({ _id: "child", bookId: "book:child" }),
    note({ _id: "grandchild", bookId: "book:grandchild" }),
    note({ _id: "other", bookId: "book:other" }),
    note({ _id: "trashed", bookId: "trash" }),
    note({ _id: "template", bookId: "template" }),
  ];

  const scoped = notesInBookScope(notes, ["book:root", "book:child", "book:grandchild"]);
  assert.deepEqual(scoped.map((item) => item._id), ["root", "child", "grandchild"]);
  assert.deepEqual(notesInBookScope(notes, new Set(["book:child"])).map((item) => item._id), ["child"]);
  assert.deepEqual(notesInBookScope(notes, []), []);
  assert.deepEqual(notesInBookScope(undefined, ["book:root"]), []);
});

test("filterNotes accepts scopeBookIds and composes with status, tag and query", () => {
  const notes = [
    note({ _id: "root-active", bookId: "book:root", status: "active", tags: ["tag:1"], title: "Alpha" }),
    note({ _id: "child-done", bookId: "book:child", status: "completed", tags: ["tag:2"], title: "Alpha child" }),
    note({ _id: "child-active", bookId: "book:child", status: "active", tags: ["tag:1"], title: "Beta" }),
    note({ _id: "other", bookId: "book:other", status: "active", tags: ["tag:1"], title: "Alpha other" }),
    note({ _id: "trashed", bookId: "trash", status: "active", tags: ["tag:1"], title: "Alpha trash" }),
  ];
  const scopeBookIds = ["book:root", "book:child"];

  assert.deepEqual(
    filterNotes(notes, { scopeBookIds }).map((item) => item._id),
    ["root-active", "child-done", "child-active"],
  );
  assert.deepEqual(
    filterNotes(notes, { scopeBookIds, status: "active" }).map((item) => item._id),
    ["root-active", "child-active"],
  );
  assert.deepEqual(
    filterNotes(notes, { scopeBookIds, tagId: "tag:2" }).map((item) => item._id),
    ["child-done"],
  );
  assert.deepEqual(
    filterNotes(notes, { scopeBookIds, query: "Alpha" }).map((item) => item._id),
    ["root-active", "child-done"],
  );
  assert.deepEqual(
    filterNotes(notes, { scopeBookIds, status: "active", tagId: "tag:1", query: "Alpha" }).map((item) => item._id),
    ["root-active"],
  );
});

test("scoped counts derive from notes inside scope only", () => {
  const notes = [
    note({ _id: "a", bookId: "book:root", status: "active", tags: ["tag:1"] }),
    note({ _id: "b", bookId: "book:child", status: "completed", tags: ["tag:1", "tag:2"] }),
    note({ _id: "c", bookId: "book:other", status: "dropped", tags: ["tag:3"] }),
  ];
  const scoped = notesInBookScope(notes, ["book:root", "book:child"]);

  assert.deepEqual(countByStatus(scoped), {
    active: 1,
    onHold: 0,
    completed: 1,
    dropped: 0,
    none: 0,
  });
  assert.deepEqual(countByTag(scoped), { "tag:1": 2, "tag:2": 1 });
  assert.deepEqual(countByBook(scoped), { "book:root": 1, "book:child": 1 });
});
