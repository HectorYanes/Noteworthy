(function (global) {
  "use strict";

  function buildNotebookTree(notebooks = []) {
    const byId = new Map((notebooks ?? []).map((book) => [book._id, book]));
    const children = new Map();
    const roots = [];

    for (const book of notebooks ?? []) {
      const parent = book.parentBookId;
      if (parent && parent !== book._id && byId.has(parent)) {
        if (!children.has(parent)) {
          children.set(parent, []);
        }
        children.get(parent).push(book);
      } else {
        roots.push(book);
      }
    }

    const rows = [];
    const visited = new Set();

    function walk(list, depth) {
      for (const book of list) {
        if (visited.has(book._id)) {
          continue;
        }
        visited.add(book._id);
        rows.push({ notebook: book, depth });
        walk(children.get(book._id) ?? [], depth + 1);
      }
    }

    walk(roots, 0);

    // A cycle among non-root notebooks is not reachable from any root. Append
    // those once, at depth 0, so the sidebar never hides a notebook.
    for (const book of notebooks ?? []) {
      if (visited.has(book._id)) {
        continue;
      }
      walk([book], 0);
    }

    return rows;
  }

  function descendantIds(notebooks = [], id) {
    const found = [];
    const seen = new Set([id]);
    let frontier = [id];

    while (frontier.length > 0) {
      const next = [];
      for (const parent of frontier) {
        for (const book of notebooks ?? []) {
          if (book.parentBookId === parent && !seen.has(book._id)) {
            seen.add(book._id);
            found.push(book._id);
            next.push(book._id);
          }
        }
      }
      frontier = next;
    }

    return found;
  }

  const api = { buildNotebookTree, descendantIds };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyNotebookTree = api;
  }
})(typeof window !== "undefined" ? window : undefined);
