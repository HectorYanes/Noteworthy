const { filterNotes, noteComparator, searchNotes, DEFAULT_SORT } = require("../shared/note-view");
const { NOTE_STATUSES } = require("./note.model");

/**
 * Read notes the way the app reads them. Filtering and ordering come from
 * `src/shared/note-view.js`, so the CLI cannot drift from the interface.
 * `NOTE_STATUSES` is re-exported from `note.model.js`, its single owner, so
 * the CLI can validate `--status` without importing the private model.
 */
class NotesReader {
  constructor({ store }) {
    this.store = store;
  }

  /** A single note by id, or `undefined` for anything that is not a note. */
  get(id) {
    const note = this.store.get(id);
    return note && typeof note._id === "string" && note._id.startsWith("note:") ? note : undefined;
  }

  all() {
    return this.store.all("note");
  }

  /** Notes in the default order: pinned first, then most recently updated. */
  list({ bookId, tagId, status } = {}) {
    return filterNotes(this.all(), { bookId, tagId, status })
      .slice()
      .sort(noteComparator(DEFAULT_SORT));
  }

  /** Notes whose title or body contain the text, ignoring case. */
  search(text) {
    return searchNotes(this.all(), { query: text })
      .slice()
      .sort(noteComparator(DEFAULT_SORT));
  }

  /** A notebook id from an id or a name, or `null` when nothing matches. */
  bookId(value) {
    return this.resolve("book", value);
  }

  /** A tag id from an id or a name, or `null` when nothing matches. */
  tagId(value) {
    return this.resolve("tag", value);
  }

  resolve(type, value) {
    if (typeof value !== "string" || value === "") {
      return null;
    }
    if (value.startsWith(`${type}:`)) {
      return value;
    }
    const needle = value.toLowerCase();
    const match = this.store
      .all(type)
      .find((entry) => String(entry.name ?? "").toLowerCase() === needle);
    return match ? match._id : null;
  }
}

module.exports = { NOTE_STATUSES, NotesReader };
