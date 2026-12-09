(function (global) {
  "use strict";

  const STATUSES = ["none", "active", "onHold", "completed", "dropped"];
  const PSEUDO_BOOK_IDS = ["trash", "template"];

  // Pinned notes always come first; the field and direction only order the
  // rest. Title sorts alphabetically on its own, so it defaults ascending.
  const SORT_FIELDS = ["updated", "created", "title"];
  const SORT_DIRECTIONS = ["asc", "desc"];
  const SORT_DEFAULT_DIRECTION = { updated: "desc", created: "desc", title: "asc" };
  const DEFAULT_SORT = { field: "updated", direction: "desc" };
  const SORT_STORAGE_KEY = "noteworthy-note-sort";

  function selectionAttributes(isActive) {
    return isActive ? { "aria-current": "true" } : {};
  }

  function stripInline(text) {
    return text
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/`([^`]*)`/g, "$1")
      .replace(/<[^>]+>/g, "")
      .replace(/(\*\*|__|\*|_)/g, "");
  }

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

  function formatDateTime(timestamp, { locale = "en-US", timeZone } = {}) {
    const value = Number(timestamp);
    if (!Number.isFinite(value) || value <= 0) {
      return "";
    }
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

  function isPseudoBookId(bookId) {
    return PSEUDO_BOOK_IDS.includes(bookId);
  }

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

  function filterNotes(notes, { query, bookId, status, tagId } = {}) {
    return (notes ?? []).filter((note) => {
      if (bookId) {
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

  function compareNotes(left, right) {
    return (
      Number(right.pinned ?? false) - Number(left.pinned ?? false) ||
      (right.updatedAt ?? 0) - (left.updatedAt ?? 0)
    );
  }

  // The store holds the sort as `{ field, direction }`, storage holds the same
  // pair as `field:direction`. Both shapes read the same way, and an unknown
  // field or direction falls back to the default instead of throwing.
  function normalizeSort(raw) {
    let candidate = raw;
    if (typeof raw === "string") {
      const [field, direction] = raw.split(":");
      candidate = { field, direction };
    }
    const value = candidate && typeof candidate === "object" ? candidate : {};
    const field = SORT_FIELDS.includes(value.field) ? value.field : DEFAULT_SORT.field;
    const direction = SORT_DIRECTIONS.includes(value.direction)
      ? value.direction
      : SORT_DEFAULT_DIRECTION[field];
    return { field, direction };
  }

  function sortKey(sort) {
    const { field, direction } = normalizeSort(sort);
    return `${field}:${direction}`;
  }

  function readSort(storage) {
    try {
      return normalizeSort(storage?.getItem(SORT_STORAGE_KEY));
    } catch {
      return { ...DEFAULT_SORT };
    }
  }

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

  function countByBook(notes) {
    const counts = {};
    for (const note of notes ?? []) {
      counts[note.bookId] = (counts[note.bookId] ?? 0) + 1;
    }
    return counts;
  }

  function countByStatus(notes) {
    const counts = Object.fromEntries(STATUSES.map((status) => [status, 0]));
    for (const note of notes ?? []) {
      const status = STATUSES.includes(note.status) ? note.status : "none";
      counts[status] += 1;
    }
    return counts;
  }

  function countByTag(notes) {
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
