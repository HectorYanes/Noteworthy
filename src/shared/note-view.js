(function (global) {
  "use strict";

  const STATUSES = ["none", "active", "onHold", "completed", "dropped"];
  const PSEUDO_BOOK_IDS = ["trash", "template"];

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
    relativeTime,
    searchNotes,
    selectionAttributes,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyNotes = api;
  }
})(typeof window !== "undefined" ? window : undefined);
