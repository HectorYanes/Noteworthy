// @ts-check

(function (/** @type {Window & { noteworthyNotes?: object } | undefined} */ global) {
  "use strict";

  /**
   * A stored note, with the fields these helpers read.
   * @typedef {object} ViewNote
   * @property {string} bookId Notebook id; `trash` and `template` are pseudo books.
   * @property {string} title
   * @property {string} body
   * @property {string} status One of `STATUSES`.
   * @property {string[]} tags Tag ids the note carries.
   * @property {boolean} pinned
   * @property {number} updatedAt Milliseconds since the epoch.
   * @property {number} createdAt Milliseconds since the epoch.
   */

  /**
   * A tag as the search reads it.
   * @typedef {object} ViewTag
   * @property {string} _id
   * @property {string} name
   */

  /**
   * A sort after validation: a known field and a known direction.
   * @typedef {object} NoteSort
   * @property {string} field One of `SORT_FIELDS`.
   * @property {string} direction One of `SORT_DIRECTIONS`.
   */

  /**
   * A sort as the store or storage hands it over, before validation.
   * @typedef {Record<string, string>} RawSort
   */

  /**
   * Anything the sort helpers accept.
   * @typedef {string | RawSort | null | undefined} SortInput
   */

  /**
   * The slice of `Storage` these helpers use.
   * @typedef {object} SortStorage
   * @property {(key: string) => string | null} getItem
   * @property {(key: string, value: string) => void} setItem
   */

  /**
   * The fields `filterNotes` matches on. A missing field matches everything.
   * @typedef {object} NoteQuery
   * @property {unknown} [query]
   * @property {string} [bookId]
   * @property {string} [status]
   * @property {string} [tagId]
   */

  /**
   * The sidebar filter a book id is derived from.
   * @typedef {object} BookFilter
   * @property {string} kind `book`, `trash`, `template`, or anything else.
   * @property {string} [value] The book id, when `kind` is `book`.
   */

  const STATUSES = ["none", "active", "onHold", "completed", "dropped"];
  const PSEUDO_BOOK_IDS = ["trash", "template"];

  // Pinned notes always come first; the field and direction only order the
  // rest. Title sorts alphabetically on its own, so it defaults ascending.
  const SORT_FIELDS = ["updated", "created", "title"];
  const SORT_DIRECTIONS = ["asc", "desc"];
  /** @type {Record<string, string>} */
  const SORT_DEFAULT_DIRECTION = { updated: "desc", created: "desc", title: "asc" };
  /** @type {NoteSort} */
  const DEFAULT_SORT = { field: "updated", direction: "desc" };
  const SORT_STORAGE_KEY = "noteworthy-note-sort";

  /**
   * @param {boolean} isActive
   * @returns {Record<string, string>} The ARIA attribute, or nothing when inactive.
   */
  function selectionAttributes(isActive) {
    return isActive ? { "aria-current": "true" } : {};
  }

  /**
   * @param {string} text Inline Markdown.
   * @returns {string} The text with its inline markup removed.
   */
  function stripInline(text) {
    return text
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/`([^`]*)`/g, "$1")
      .replace(/<[^>]+>/g, "")
      .replace(/(\*\*|__|\*|_)/g, "");
  }

  /**
   * The first meaningful line of a body, with inline markup stripped.
   * @param {unknown} body
   * @param {number} [limit] Longest excerpt; `0` or less keeps the whole line.
   * @returns {string}
   */
  function excerpt(body, limit = 120) {
    const lines = String(body ?? "").split(/\r?\n/);
    let line;
    for (const candidate of lines) {
      const trimmed = candidate.trim();
      if (trimmed === "" || /^```/.test(trimmed) || /^#{1,6}\s/.test(trimmed)) {
        continue;
      }
      line = trimmed;
      break;
    }
    if (!line) {
      return "";
    }

    const text = stripInline(line)
      .replace(/^>\s?/, "")
      .replace(/^(?:[-*+]|\d+\.)\s+/, "")
      .replace(/\s+/g, " ")
      .trim();

    if (limit > 0 && text.length > limit) {
      return `${text.slice(0, limit).trimEnd()}…`;
    }
    return text;
  }

  /**
   * @param {unknown} timestamp Milliseconds since the epoch.
   * @param {number} [now] Current time, injected for tests.
   * @returns {string} A compact age, or a date once it is a week old.
   */
  function relativeTime(timestamp, now = Date.now()) {
    const diff = now - Number(timestamp ?? 0);
    if (!Number.isFinite(diff) || diff < 60_000) {
      return "just now";
    }
    if (diff < 3_600_000) {
      return `${Math.floor(diff / 60_000)}m`;
    }
    if (diff < 86_400_000) {
      return `${Math.floor(diff / 3_600_000)}h`;
    }
    if (diff < 7 * 86_400_000) {
      return `${Math.floor(diff / 86_400_000)}d`;
    }
    return new Date(Number(timestamp)).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  }

  /**
   * @param {unknown} timestamp Milliseconds since the epoch.
   * @param {{ locale?: string, timeZone?: string }} [options]
   * @returns {string} The full date and time, or an empty string for a non-date.
   */
  function formatDateTime(timestamp, { locale = "en-US", timeZone } = {}) {
    const value = Number(timestamp);
    if (!Number.isFinite(value) || value <= 0) {
      return "";
    }
    /** @type {Intl.DateTimeFormatOptions} */
    const options = {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    };
    if (timeZone) {
      options.timeZone = timeZone;
    }
    return new Date(value).toLocaleString(locale, options);
  }

  /**
   * @param {ViewNote | null | undefined} note
   * @param {unknown} query
   * @returns {boolean} True when the title or body contains the query.
   */
  function matchesQuery(note, query) {
    const needle = String(query ?? "").trim().toLowerCase();
    if (needle === "") {
      return true;
    }
    return (
      String(note?.title ?? "").toLowerCase().includes(needle) ||
      String(note?.body ?? "").toLowerCase().includes(needle)
    );
  }

  /**
   * @param {string} bookId
   * @returns {boolean} True for the `trash` and `template` pseudo books.
   */
  function isPseudoBookId(bookId) {
    return PSEUDO_BOOK_IDS.includes(bookId);
  }

  /**
   * @param {BookFilter | null | undefined} filter
   * @returns {string | undefined} The book id the filter selects, if any.
   */
  function bookIdForFilter(filter) {
    if (!filter) {
      return undefined;
    }
    if (filter.kind === "book") {
      return filter.value;
    }
    if (filter.kind === "trash" || filter.kind === "template") {
      return filter.kind;
    }
    return undefined;
  }

  /**
   * @param {readonly ViewNote[] | null | undefined} notes
   * @param {{ query?: unknown, tags?: readonly ViewTag[] }} [options]
   * @returns {ViewNote[]} Real notes matching the query, tags included.
   */
  function searchNotes(notes, { query, tags } = {}) {
    const tagNames = new Map((tags ?? []).map((tag) => [tag._id, tag.name]));
    const needle = String(query ?? "").trim().toLowerCase();

    return (notes ?? []).filter((note) => {
      if (isPseudoBookId(note.bookId)) {
        return false;
      }
      if (!needle) {
        return true;
      }
      if (
        String(note?.title ?? "").toLowerCase().includes(needle) ||
        String(note?.body ?? "").toLowerCase().includes(needle)
      ) {
        return true;
      }
      return (note?.tags ?? []).some((tagId) =>
        String(tagNames.get(tagId) ?? "")
          .toLowerCase()
          .includes(needle),
      );
    });
  }

  /**
   * @param {readonly string[] | ReadonlySet<string> | null | undefined} bookIds
   * @returns {Set<string> | null}
   */
  function toBookIdSet(bookIds) {
    if (!bookIds) {
      return null;
    }
    if (bookIds instanceof Set) {
      return bookIds;
    }
    const ids = new Set(bookIds);
    return ids;
  }

  /**
   * @param {readonly ViewNote[] | null | undefined} notes
   * @param {readonly string[] | ReadonlySet<string> | null | undefined} scopeBookIds
   * @returns {ViewNote[]} Real notes whose book is inside the scope.
   */
  function notesInBookScope(notes, scopeBookIds) {
    const ids = toBookIdSet(scopeBookIds);
    if (!ids || ids.size === 0) {
      return [];
    }
    return (notes ?? []).filter((note) => ids.has(note.bookId) && !isPseudoBookId(note.bookId));
  }

  /**
   * @param {readonly ViewNote[] | null | undefined} notes
   * @param {NoteQuery & { scopeBookIds?: readonly string[] | ReadonlySet<string> }} [query]
   * @returns {ViewNote[]} Notes matching every supplied field.
   */
  function filterNotes(notes, { query, bookId, status, tagId, scopeBookIds } = {}) {
    const scopeIds = toBookIdSet(scopeBookIds);
    return (notes ?? []).filter((note) => {
      if (scopeIds) {
        if (!scopeIds.has(note.bookId) || isPseudoBookId(note.bookId)) {
          return false;
        }
      } else if (bookId) {
        if (note.bookId !== bookId) {
          return false;
        }
      } else if (isPseudoBookId(note.bookId)) {
        return false;
      }
      if (status && note.status !== status) {
        return false;
      }
      if (tagId && !(note.tags ?? []).includes(tagId)) {
        return false;
      }
      return matchesQuery(note, query);
    });
  }

  /**
   * The default order: pinned first, then the newest update.
   * @param {ViewNote} left
   * @param {ViewNote} right
   * @returns {number}
   */
  function compareNotes(left, right) {
    return (
      Number(right.pinned ?? false) - Number(left.pinned ?? false) ||
      (right.updatedAt ?? 0) - (left.updatedAt ?? 0)
    );
  }

  // The store holds the sort as `{ field, direction }`, storage holds the same
  // pair as `field:direction`. Both shapes read the same way, and an unknown
  // field or direction falls back to the default instead of throwing.
  /**
   * @param {SortInput} raw
   * @returns {NoteSort}
   */
  function normalizeSort(raw) {
    /** @type {unknown} */
    let candidate = raw;
    if (typeof raw === "string") {
      const [field, direction] = raw.split(":");
      candidate = { field, direction };
    }
    const value =
      candidate && typeof candidate === "object"
        ? /** @type {Record<string, string | undefined>} */ (candidate)
        : {};
    const rawField = value.field;
    const field = rawField && SORT_FIELDS.includes(rawField) ? rawField : DEFAULT_SORT.field;
    const rawDirection = value.direction;
    const direction =
      rawDirection && SORT_DIRECTIONS.includes(rawDirection)
        ? rawDirection
        : SORT_DEFAULT_DIRECTION[field];
    return { field, direction };
  }

  /**
   * @param {SortInput} sort
   * @returns {string} The storage form, `field:direction`.
   */
  function sortKey(sort) {
    const { field, direction } = normalizeSort(sort);
    return `${field}:${direction}`;
  }

  /**
   * @param {SortStorage | null | undefined} storage
   * @returns {NoteSort}
   */
  function readSort(storage) {
    try {
      return normalizeSort(storage?.getItem(SORT_STORAGE_KEY));
    } catch {
      return { ...DEFAULT_SORT };
    }
  }

  /**
   * @param {SortStorage | null | undefined} storage
   * @param {SortInput} sort
   * @returns {boolean} Whether the sort was stored.
   */
  function writeSort(storage, sort) {
    if (!storage) {
      return false;
    }
    try {
      storage.setItem(SORT_STORAGE_KEY, sortKey(sort));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * @param {{ title?: string } | null | undefined} left
   * @param {{ title?: string } | null | undefined} right
   * @returns {number}
   */
  function compareTitles(left, right) {
    const a = String(left?.title ?? "").toLowerCase();
    const b = String(right?.title ?? "").toLowerCase();
    if (a < b) {
      return -1;
    }
    if (a > b) {
      return 1;
    }
    return 0;
  }

  // Pinned notes stay on top whatever the chosen order, so the comparator only
  // decides among the rest. Equal keys keep the incoming order, which is the
  // exact behaviour the pinned-then-updated default shipped with.
  /**
   * @param {SortInput} sort
   * @returns {(left: ViewNote, right: ViewNote) => number}
   */
  function noteComparator(sort) {
    const { field, direction } = normalizeSort(sort);
    const sign = direction === "asc" ? 1 : -1;

    return (left, right) => {
      const pinned = Number(right?.pinned ?? false) - Number(left?.pinned ?? false);
      if (pinned !== 0) {
        return pinned;
      }

      if (field === "title") {
        return compareTitles(left, right) * sign;
      }
      if (field === "created") {
        return ((left?.createdAt ?? 0) - (right?.createdAt ?? 0)) * sign;
      }
      return ((left?.updatedAt ?? 0) - (right?.updatedAt ?? 0)) * sign;
    };
  }

  /**
   * @param {readonly ViewNote[] | null | undefined} notes
   * @returns {Record<string, number>} Notes per book id, pseudo books included.
   */
  function countByBook(notes) {
    /** @type {Record<string, number>} */
    const counts = {};
    for (const note of notes ?? []) {
      counts[note.bookId] = (counts[note.bookId] ?? 0) + 1;
    }
    return counts;
  }

  /**
   * @param {readonly ViewNote[] | null | undefined} notes
   * @returns {Record<string, number>} Notes per status, `none` included.
   */
  function countByStatus(notes) {
    /** @type {Record<string, number>} */
    const counts = Object.fromEntries(STATUSES.map((status) => [status, 0]));
    for (const note of notes ?? []) {
      const status = STATUSES.includes(note.status) ? note.status : "none";
      counts[status] += 1;
    }
    return counts;
  }

  /**
   * @param {readonly ViewNote[] | null | undefined} notes
   * @returns {Record<string, number>} Notes per tag id.
   */
  function countByTag(notes) {
    /** @type {Record<string, number>} */
    const counts = {};
    for (const note of notes ?? []) {
      for (const tagId of note.tags ?? []) {
        counts[tagId] = (counts[tagId] ?? 0) + 1;
      }
    }
    return counts;
  }

  const api = {
    DEFAULT_SORT,
    SORT_STORAGE_KEY,
    STATUSES,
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
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyNotes = api;
  }
})(typeof window !== "undefined" ? window : undefined);
