(function (global) {
  "use strict";

  const STORAGE_KEY = "noteworthy-recent-templates";
  const LIMIT = 5;

  function readRecent(storage) {
    try {
      const parsed = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "[]");
      return Array.isArray(parsed)
        ? parsed.filter((id) => typeof id === "string" && id !== "")
        : [];
    } catch {
      return [];
    }
  }

  function rememberRecent(storage, id) {
    const current = readRecent(storage);
    if (!storage || typeof id !== "string" || id === "") {
      return current;
    }
    const next = [id, ...current.filter((item) => item !== id)].slice(0, LIMIT);
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
    return next;
  }

  function orderTemplates(templates, recentIds = []) {
    const rank = new Map(recentIds.map((id, index) => [id, index]));
    return [...(templates ?? [])].sort((left, right) => {
      const leftRank = rank.has(left._id) ? rank.get(left._id) : Number.POSITIVE_INFINITY;
      const rightRank = rank.has(right._id) ? rank.get(right._id) : Number.POSITIVE_INFINITY;
      if (leftRank !== rightRank) {
        return leftRank - rightRank;
      }
      return String(left.title ?? "").localeCompare(String(right.title ?? ""));
    });
  }

  const api = { LIMIT, STORAGE_KEY, orderTemplates, readRecent, rememberRecent };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyTemplates = api;
  }
})(typeof window !== "undefined" ? window : undefined);
