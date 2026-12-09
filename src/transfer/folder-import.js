const NOTE_EXTENSIONS = new Set(["md"]);
const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "gif", "svg", "heic", "heif"]);

function extensionOf(name) {
  const base = String(name ?? "").split("/").pop();
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
}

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

function segmentsOf(entry) {
  return String(entry ?? "")
    .replace(/\\/g, "/")
    .split("/")
    .filter((segment) => segment !== "" && segment !== ".");
}

function nameOfFolder(folder, rootName) {
  return folder.length === 0 ? rootName : folder[folder.length - 1];
}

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

function planImport({ rootName, entries = [] } = {}) {
  const root = String(rootName ?? "").trim() || "Imported folder";
  const notebooks = new Map();
  const noteEntries = [];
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
      parentName: value.parentKey === null ? null : notebooks.get(value.parentKey).name,
    })),
    notes,
    skipped,
  };
}

module.exports = { classifyEntry, planImport };
