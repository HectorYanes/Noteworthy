const fs = require("node:fs/promises");
const path = require("node:path");

const {
  htmlToMarkdown,
  noteToHtml,
  noteToMarkdown,
  sanitizeFileName,
  titleFromFile,
  titleFromHtml,
  titleFromMarkdown,
} = require("./transfer.service");
const { applyImageUrls, contentTypeForSource, imageSources } = require("../files/attachment-import");
const { parseFrontmatter } = require("../shared/frontmatter");
const { STATUSES } = require("../shared/note-view");
const { MAX_NAME_LENGTH } = require("../notebooks/notebooks.service");
const { planImport } = require("./folder-import");

const TRANSFER_CHANNELS = [
  "transfer:import-markdown",
  "transfer:import-html",
  "transfer:import-folder",
  "transfer:export-markdown",
  "transfer:export-html",
  "transfer:export-pdf",
  "transfer:print-note",
];

function tagNamesFrom(value) {
  if (Array.isArray(value)) {
    return value.map((name) => String(name).trim()).filter((name) => name !== "");
  }
  if (typeof value === "string" && value.trim() !== "") {
    return [value.trim()];
  }
  return [];
}

function clampNotebookName(name) {
  return String(name ?? "").trim().slice(0, MAX_NAME_LENGTH);
}

function notebookNameKey(name) {
  return clampNotebookName(name).toLowerCase();
}

function registerTransferHandlers({
  ipcMain,
  service,
  filesService,
  notebooksService,
  tagsService,
  dialog,
  printer,
  fileSystem = fs,
  pathModule = path,
}) {
  const openFiles = async ({ title, filterName, extensions }) => {
    const result = await dialog.showOpenDialog({
      title,
      properties: ["openFile", "multiSelections"],
      filters: [{ name: filterName, extensions }],
    });
    if (result.canceled || !Array.isArray(result.filePaths)) {
      return [];
    }
    return result.filePaths;
  };

  const realPathOf = async (target) =>
    typeof fileSystem.realpath === "function" ? await fileSystem.realpath(target) : target;

  const inside = (root, target) =>
    target === root || target.startsWith(`${root}${pathModule.sep}`);

  const attachImages = async (body, filePath) => {
    if (!filesService) {
      return body;
    }
    const sources = imageSources(body);
    if (sources.length === 0) {
      return body;
    }

    const baseDir = pathModule.dirname(filePath);
    const realBaseDir = await realPathOf(baseDir).catch(() => baseDir);
    const urls = new Map();
    for (const source of sources) {
      const contentType = contentTypeForSource(source);
      if (!contentType) {
        continue;
      }

      let resolved;
      try {
        resolved = await realPathOf(pathModule.resolve(baseDir, source));
      } catch {
        continue; // the file is not there, or it is a link that leads nowhere
      }
      if (!inside(realBaseDir, resolved)) {
        continue; // a link pointing out of the folder is not an attachment
      }

      let bytes;
      try {
        bytes = await fileSystem.readFile(resolved);
      } catch {
        continue; // unreadable: the note keeps the original syntax
      }

      const data = Buffer.from(bytes).toString("base64");
      let saved;
      try {
        saved = filesService.saveImage({
          name: pathModule.basename(source),
          contentType,
          data,
        });
      } catch (error) {
        // A refused image is a real failure the reader has to see, not a silent gap in the note.
        throw new Error(`cannot attach ${source}: ${error.message}`);
      }
      urls.set(source, saved.url);
    }
    return applyImageUrls(body, urls);
  };

  const importFiles = async ({ bookId, title, filterName, extensions, toNote, withImages }) => {
    const filePaths = await openFiles({ title, filterName, extensions });
    const notes = [];
    for (const filePath of filePaths) {
      const source = await fileSystem.readFile(filePath, "utf8");
      const fallback = pathModule.basename(filePath, pathModule.extname(filePath));
      const { noteTitle, body } = toNote(source, fallback);
      const resolvedBody = withImages ? await attachImages(body, filePath) : body;
      notes.push(
        service.createNote({
          bookId: bookId ?? "book:inbox",
          title: noteTitle,
          body: resolvedBody,
        }),
      );
    }
    return notes;
  };

  const chooseDirectory = async () => {
    const result = await dialog.showOpenDialog({
      title: "Import Folder",
      properties: ["openDirectory"],
    });
    if (result.canceled || !Array.isArray(result.filePaths) || result.filePaths.length === 0) {
      return undefined;
    }
    return result.filePaths[0];
  };

  const walkFiles = async (root) => {
    const files = [];
    const skipped = [];
    const relativePath = (target) =>
      pathModule.relative(root, target).split(pathModule.sep).join("/");
    const visit = async (directory) => {
      let entries;
      try {
        entries = await fileSystem.readdir(directory, { withFileTypes: true });
      } catch {
        // An unreadable folder is a skip like any other entry, not a silent gap.
        skipped.push({ path: relativePath(directory), reason: "could not be read" });
        return;
      }
      const ordered = [...entries].sort((left, right) => left.name.localeCompare(right.name));
      for (const entry of ordered) {
        const fullPath = pathModule.join(directory, entry.name);
        if (typeof entry.isDirectory === "function" && entry.isDirectory()) {
          await visit(fullPath);
        } else {
          files.push(relativePath(fullPath));
        }
      }
    };
    await visit(root);
    return { files, skipped };
  };

  const findNotebook = (name, parentBookId) => {
    const key = notebookNameKey(name);
    return notebooksService
      .listNotebooks()
      .find(
        (book) =>
          notebookNameKey(book.name) === key &&
          (book.parentBookId ?? null) === (parentBookId ?? null),
      );
  };

  const findNamesake = (name) => {
    const key = notebookNameKey(name);
    return notebooksService.listNotebooks().find((book) => notebookNameKey(book.name) === key);
  };

  const ensureNotebook = (name, parentBookId) => {
    const existing = findNotebook(name, parentBookId);
    if (existing) {
      return existing;
    }
    // Notebook names are unique across the tree, so a namesake in another
    // place already owns that name and has to be reused instead of duplicated.
    const namesake = findNamesake(name);
    if (namesake) {
      return namesake;
    }
    try {
      return notebooksService.createNotebook({ name: clampNotebookName(name), parentBookId });
    } catch {
      // A name the model cannot represent must not abort the import.
      return undefined;
    }
  };

  const importFolder = async ({ bookId = "book:inbox" } = {}) => {
    const directory = await chooseDirectory();
    if (!directory) {
      return { canceled: true };
    }

    const walked = await walkFiles(directory);
    const plan = planImport({ rootName: pathModule.basename(directory), entries: walked.files });

    const notebooksById = new Map();
    const targetBookIds = new Map();
    for (const planned of plan.notebooks) {
      const parentBookId =
        planned.parentName === null ? null : targetBookIds.get(planned.parentName) ?? null;
      const notebook = ensureNotebook(planned.name, parentBookId);
      if (notebook) {
        notebooksById.set(notebook._id, notebook);
        targetBookIds.set(planned.name, notebook._id);
      } else {
        targetBookIds.set(planned.name, parentBookId ?? bookId);
      }
    }

    const notes = [];
    const skipped = [...walked.skipped, ...plan.skipped];

    for (const planned of plan.notes) {
      const filePath = pathModule.join(directory, ...planned.path.split("/"));
      let source;
      try {
        source = await fileSystem.readFile(filePath, "utf8");
      } catch {
        skipped.push({ path: planned.path, reason: "could not be read" });
        continue;
      }

      const { attributes, body } = parseFrontmatter(source);
      let targetBookId = targetBookIds.get(planned.notebookName) ?? bookId;
      if (typeof attributes.notebook === "string" && attributes.notebook.trim() !== "") {
        const override = ensureNotebook(attributes.notebook.trim(), null);
        if (override) {
          notebooksById.set(override._id, override);
          targetBookId = override._id;
        }
      }

      const status = STATUSES.includes(attributes.status) ? attributes.status : undefined;
      let note = service.createNote({
        bookId: targetBookId,
        title: titleFromFile(planned.path, body),
        body: await attachImages(body, filePath),
        ...(status === undefined ? {} : { status }),
      });
      for (const name of tagNamesFrom(attributes.tags)) {
        note = tagsService.addTag(note._id, name);
      }
      notes.push(note);
    }

    return { notes, notebooks: [...notebooksById.values()], skipped };
  };

  const saveAs = async ({ title, defaultPath, filterName, extension }) => {
    const result = await dialog.showSaveDialog({
      title,
      defaultPath,
      filters: [{ name: filterName, extensions: [extension] }],
    });
    if (result.canceled || !result.filePath) {
      return undefined;
    }
    return result.filePath;
  };

  const exportNote = async ({ noteId, title, extension, filterName, serialize }) => {
    const note = service.getNote(noteId);
    const filePath = await saveAs({
      title,
      defaultPath: `${sanitizeFileName(note.title)}.${extension}`,
      filterName,
      extension,
    });
    if (!filePath) {
      return { saved: false };
    }
    await fileSystem.writeFile(filePath, serialize(note), "utf8");
    return { saved: true, filePath };
  };

  ipcMain.handle("transfer:import-markdown", (_event, options = {}) =>
    importFiles({
      bookId: options.bookId,
      title: "Import Markdown",
      filterName: "Markdown Files",
      extensions: ["md", "markdown", "txt"],
      withImages: true,
      toNote: (source, fallback) => ({
        noteTitle: titleFromMarkdown(source, fallback),
        body: source,
      }),
    }),
  );

  ipcMain.handle("transfer:import-html", (_event, options = {}) =>
    importFiles({
      bookId: options.bookId,
      title: "Import HTML",
      filterName: "HTML Files",
      extensions: ["html", "htm"],
      withImages: true,
      toNote: (source, fallback) => ({
        noteTitle: titleFromHtml(source, fallback),
        body: htmlToMarkdown(source),
      }),
    }),
  );

  ipcMain.handle("transfer:import-folder", (_event, options = {}) => importFolder(options));

  ipcMain.handle("transfer:export-markdown", (_event, { noteId } = {}) =>
    exportNote({
      noteId,
      title: "Save Markdown File",
      extension: "md",
      filterName: "Markdown Files",
      serialize: noteToMarkdown,
    }),
  );

  ipcMain.handle("transfer:export-html", (_event, { noteId } = {}) =>
    exportNote({
      noteId,
      title: "Save HTML file",
      extension: "html",
      filterName: "HTML Files",
      serialize: noteToHtml,
    }),
  );

  ipcMain.handle("transfer:export-pdf", async (_event, { noteId } = {}) => {
    const note = service.getNote(noteId);
    const filePath = await saveAs({
      title: "Save PDF file",
      defaultPath: `${sanitizeFileName(note.title)}.pdf`,
      filterName: "PDF Files",
      extension: "pdf",
    });
    if (!filePath) {
      return { saved: false };
    }
    await printer.exportPdf(noteToHtml(note), filePath);
    return { saved: true, filePath };
  });

  ipcMain.handle("transfer:print-note", async (_event, { noteId } = {}) => {
    const note = service.getNote(noteId);
    const result = await printer.print(noteToHtml(note));
    return {
      printed: Boolean(result?.success),
      failureReason: result?.failureReason,
    };
  });
}

module.exports = { TRANSFER_CHANNELS, registerTransferHandlers };
