// @ts-check
const NOTE_EXTENSIONS = new Set(["md"]);
const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "gif", "svg", "heic", "heif"]);

/**
 * @param {unknown} name A path or file name.
 * @returns {string} The lowercased extension, or an empty string.
 */
function extensionOf(name) {
  const base = String(name ?? "").split("/").pop() ?? "";
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
}

/**
 * @param {unknown} name A path or file name.
 * @returns {"note" | "image" | "skip"}
 */
function classifyEntry(name) {
  const extension = extensionOf(name);
  if (NOTE_EXTENSIONS.has(extension)) {
    return "note";
  }
  if (IMAGE_EXTENSIONS.has(extension)) {
    return "image";
  }
  return "skip";
}

/**
 * @param {unknown} entry A path relative to the selected folder.
 * @returns {string[]} Its non-empty segments, with backslashes normalized.
 */
function segmentsOf(entry) {
  return String(entry ?? "")
    .replace(/\\/g, "/")
    .split("/")
    .filter((segment) => segment !== "" && segment !== ".");
}

/**
 * @param {string[]} folder Folder segments, empty for the root.
 * @param {string} rootName
 * @returns {string}
 */
function nameOfFolder(folder, rootName) {
  return folder.length === 0 ? rootName : folder[folder.length - 1];
}

/**
 * A notebook this import will create.
 * @typedef {object} PlannedNotebook
 * @property {string} name
 * @property {string | null} parentKey
 */

/**
 * Register every ancestor of a folder, skipping keys already present.
 * @param {Map<string, PlannedNotebook>} notebooks
 * @param {string[]} folder
 * @param {string} rootName
 */
function registerFolders(notebooks, folder, rootName) {
  for (let depth = 0; depth <= folder.length; depth += 1) {
    const key = folder.slice(0, depth).join("/");
    if (notebooks.has(key)) {
      continue;
    }
    notebooks.set(key, {
      name: nameOfFolder(folder.slice(0, depth), rootName),
      parentKey: depth === 0 ? null : folder.slice(0, depth - 1).join("/"),
    });
  }
}

/**
 * What the import will create, in alphabetical path order.
 * @typedef {object} ImportPlan
 * @property {{ name: string, parentName: string | null }[]} notebooks
 * @property {{ path: string, notebookName: string }[]} notes
 * @property {{ path: string, reason: string }[]} skipped
 */

/**
 * @param {{ rootName?: string, entries?: readonly string[] }} [options]
 * @returns {ImportPlan}
 */
function planImport({ rootName, entries = [] } = {}) {
  const root = String(rootName ?? "").trim() || "Imported folder";
  /** @type {Map<string, PlannedNotebook>} */
  const notebooks = new Map();
  /** @type {string[][]} */
  const noteEntries = [];
  /** @type {{ path: string, reason: string }[]} */
  const skipped = [];

  for (const entry of entries) {
    const path = String(entry ?? "");
    const segments = segmentsOf(path);
    if (segments.length === 0) {
      continue;
    }
    if (segments.includes("..")) {
      skipped.push({ path, reason: "outside the selected folder" });
      continue;
    }
    if (segments.some((segment) => segment.startsWith("."))) {
      continue;
    }
    const kind = classifyEntry(segments.join("/"));
    if (kind === "skip") {
      skipped.push({ path, reason: "not a note or image" });
    } else if (kind === "note") {
      noteEntries.push(segments);
    }
  }

  noteEntries.sort((left, right) => left.join("/").localeCompare(right.join("/")));

  /** @type {{ path: string, notebookName: string }[]} */
  const notes = [];
  for (const segments of noteEntries) {
    const folder = segments.slice(0, -1);
    registerFolders(notebooks, folder, root);
    notes.push({
      path: segments.join("/"),
      notebookName: nameOfFolder(folder, root),
    });
  }

  return {
    notebooks: [...notebooks.entries()].map(([, value]) => ({
      name: value.name,
      parentName:
        value.parentKey === null
          ? null
          : /** @type {PlannedNotebook} */ (notebooks.get(value.parentKey)).name,
    })),
    notes,
    skipped,
  };
}

module.exports = { classifyEntry, planImport };
