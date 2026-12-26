const api = window.noteworthy;
const notesApi = window.noteworthyNotesApi;
const notebooksApi = window.noteworthyNotebooksApi;
const tagsApi = window.noteworthyTagsApi;
const templatesApi = window.noteworthyTemplatesApi;
const templateHelpers = window.noteworthyTemplates;
const transferApi = window.noteworthyTransferApi;
const themeApi = window.noteworthyTheme;
const editorModeApi = window.noteworthyEditorMode;
const shortcuts = window.noteworthyShortcuts;
const preferences = window.noteworthyPreferences;
const appMenu = window.noteworthyAppMenu;
const { createStore } = window.noteworthyStore;
const noteHelpers = window.noteworthyNotes;
const noteLink = window.noteworthyNoteLink;

const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform ?? "");

const elements = {
  app: document.getElementById("noteworthy"),
  allNotes: document.getElementById("all-notes"),
  allNotesCount: document.getElementById("all-notes-count"),
  templates: document.getElementById("templates"),
  trash: document.getElementById("trash"),
  notebooks: document.getElementById("notebooks"),
  newNotebook: document.getElementById("new-notebook"),
  workspaceView: document.getElementById("workspace-view"),
  libraryView: document.getElementById("library-view"),
  notebookDialog: document.getElementById("notebook-dialog"),
  notebookDialogTitle: document.getElementById("notebook-dialog-title"),
  notebookForm: document.getElementById("notebook-form"),
  notebookName: document.getElementById("notebook-name"),
  notebookParent: document.getElementById("notebook-parent"),
  notebookIcon: document.getElementById("notebook-icon"),
  notebookError: document.getElementById("notebook-error"),
  notebookDelete: document.getElementById("notebook-delete"),
  notebookCancel: document.getElementById("notebook-cancel"),
  tagDialog: document.getElementById("tag-dialog"),
  tagDialogTitle: document.getElementById("tag-dialog-title"),
  tagColorGrid: document.getElementById("tag-color-grid"),
  tagDialogClose: document.getElementById("tag-dialog-close"),
  statusList: document.getElementById("status-list"),
  tagList: document.getElementById("tag-list"),
  notes: document.getElementById("notes"),
  panelToggle: document.getElementById("panel-toggle"),
  panelToggleEditor: document.getElementById("panel-toggle-editor"),
  notebookTitle: document.getElementById("notebook-title"),
  noteCount: document.getElementById("note-count"),
  emptyTrash: document.getElementById("empty-trash"),
  noteSearch: document.getElementById("note-search"),
  listStatus: document.getElementById("list-status"),
  editorEmpty: document.getElementById("editor-empty"),
  editorPanel: document.getElementById("editor-panel"),
  splitView: document.getElementById("split-view"),
  noteTitle: document.getElementById("note-title"),
  noteBody: document.getElementById("note-body"),
  preview: document.getElementById("preview"),
  noteBook: document.getElementById("note-book"),
  noteCreated: document.getElementById("note-created"),
  noteUpdated: document.getElementById("note-updated"),
  modeButtons: Array.from(document.querySelectorAll(".mode-toggle button")),
  pinToggle: document.getElementById("pin-toggle"),
  deleteNote: document.getElementById("delete-note"),
  restoreNote: document.getElementById("restore-note"),
  restoreBook: document.getElementById("restore-book"),
  templateSelect: document.getElementById("template-select"),
  applyTemplate: document.getElementById("apply-template"),
  newFromTemplate: document.getElementById("new-from-template"),
  statusSelect: document.getElementById("note-status"),
  noteTags: document.getElementById("note-tags"),
  tagInput: document.getElementById("tag-input"),
  newNote: document.getElementById("new-note"),
  exportSelect: document.getElementById("export-select"),
  statusLine: document.getElementById("status-line"),
  menuButton: document.getElementById("menu-button"),
  preferencesButton: document.getElementById("preferences-button"),
  appMenu: document.getElementById("app-menu"),
  sidebarResizer: document.getElementById("sidebar-resizer"),
  noteListResizer: document.getElementById("note-list-resizer"),
  infoDialog: document.getElementById("info-dialog"),
  infoDialogTitle: document.getElementById("info-dialog-title"),
  infoDialogBody: document.getElementById("info-dialog-body"),
  paletteDialog: document.getElementById("palette-dialog"),
  paletteInput: document.getElementById("palette-input"),
  paletteResults: document.getElementById("palette-results"),
  paletteStatus: document.getElementById("palette-status"),
  paletteTitle: document.getElementById("palette-title"),
  revisionsDialog: document.getElementById("revisions-dialog"),
  revisionsTitle: document.getElementById("revisions-dialog-title"),
  revisionsList: document.getElementById("revisions-list"),
  revisionsMeta: document.getElementById("revisions-meta"),
  revisionsPreview: document.getElementById("revisions-preview"),
  revisionsClose: document.getElementById("revisions-close"),
  revisionsRestore: document.getElementById("revisions-restore"),
};

const store = createStore({
  notebooks: [],
  allNotes: [],
  tags: [],
  filter: { kind: "all", value: undefined },
  query: "",
  sort: { field: "updated", direction: "desc" },
  editorMode: "split",
  selectedNote: undefined,
  saveTimer: undefined,
  notebookWorkspaceId: undefined,
});

const views = {};
let saving = Promise.resolve();

const THEME_STORAGE_KEY = "noteworthy-theme";
const MODE_STORAGE_KEY = "noteworthy-editor-mode";
const LEGACY_MODE_STORAGE_KEY = "myinkdrop-editor-mode";
const colorScheme = window.matchMedia("(prefers-color-scheme: dark)");

function currentThemeMode() {
  return themeApi.normalizeThemeMode(document.documentElement.dataset.themeMode);
}

function applyTheme(mode, { persist = true } = {}) {
  const normalized = themeApi.applyTheme(document, mode, colorScheme.matches);

  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, normalized);
    } catch {}
  }
}

// The note list keeps its order between launches. Unlike the theme, this
// window owns the write because the View menu is the only place it changes.
function applySort(sort) {
  const normalized = noteHelpers.normalizeSort(sort);
  store.set({ sort: normalized });
  noteHelpers.writeSort(localStorage, normalized);
  views.notes.render();
}

// The preferences window owns the writes; this window only reflects them.
function applyPreferencesFromStorage() {
  const settingsApi = window.noteworthySettings;
  if (!settingsApi) {
    return;
  }

  const resolved = settingsApi.readSettings(localStorage, {
    systemReducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
  settingsApi.applySettings(document, resolved);

  const storedTheme = preferences.readPreference(
    localStorage,
    THEME_STORAGE_KEY,
    "myinkdrop-theme",
  );
  applyTheme(storedTheme, { persist: false });
}

function setStatus(message, kind = "info") {
  elements.statusLine.textContent = message;
  elements.statusLine.dataset.kind = kind;
}

function reportError(error) {
  setStatus(error?.message ?? String(error), "error");
}

function syncPanelToggle() {
  const visible = Boolean(views.layout?.state().sidebarVisible);
  elements.panelToggle?.setAttribute("aria-pressed", String(visible));
  elements.panelToggleEditor?.setAttribute("aria-pressed", String(visible));
}

function toggleSidebar() {
  views.layout.toggleSidebar();
  syncPanelToggle();
}

function toggleDistractionFree() {
  views.layout.toggleDistractionFree();
}

function updateNoteInList(note) {
  const state = store.get();
  const allNotes = state.allNotes.slice();
  const index = allNotes.findIndex((item) => item._id === note._id);
  if (index >= 0) {
    allNotes[index] = note;
  }

  const patch = { allNotes };
  if (state.selectedNote && state.selectedNote._id === note._id) {
    patch.selectedNote = note;
    views.editor.renderMeta(note);
  }
  store.set(patch);
  views.library.render();
  views.notes.render();
}

function enqueueSave(noteId, title, body) {
  saving = saving
    .then(async () => {
      const state = store.get();
      const current =
        state.selectedNote && state.selectedNote._id === noteId
          ? state.selectedNote
          : await notesApi.getNote(noteId);
      const saved = await notesApi.saveNote({ ...current, title, body });
      const latest = store.get();
      if (latest.selectedNote && latest.selectedNote._id === noteId) {
        store.set({ selectedNote: saved });
      }
      updateNoteInList(saved);
    })
    .catch(reportError);
  return saving;
}

function scheduleSave() {
  const state = store.get();
  if (!state.selectedNote) {
    return;
  }
  clearTimeout(state.saveTimer);
  const noteId = state.selectedNote._id;
  const { title, body } = views.editor.read();
  const saveTimer = setTimeout(() => {
    store.set({ saveTimer: undefined });
    enqueueSave(noteId, title, body);
  }, 400);
  store.set({ saveTimer });
}

async function flushSave() {
  const state = store.get();
  if (state.saveTimer) {
    clearTimeout(state.saveTimer);
    store.set({ saveTimer: undefined });
    if (state.selectedNote) {
      const { title, body } = views.editor.read();
      enqueueSave(state.selectedNote._id, title, body);
    }
  }
  await saving;
}

function onBodyInput() {
  views.preview.render(elements.noteBody.value);
  scheduleSave();
}

async function openNote(id) {
  await flushSave();
  const note = await notesApi.getNote(id);
  store.set({ selectedNote: note });
  views.editor.populate(note);
  views.preview.render(note.body);
  views.tags.render();
  views.notes.render();
}

async function copyNoteLink(noteId) {
  const target = noteId
    ? store.get().allNotes.find((note) => note._id === noteId)
    : store.get().selectedNote;
  if (!target) {
    setStatus("Select a note first", "info");
    return;
  }
  const copied = await api.copyText(noteLink.noteUri(target._id));
  setStatus(copied ? "Note link copied" : "Could not copy the note link", copied ? "info" : "error");
}

async function openNoteFromLink(noteId) {
  try {
    await flushSave();
    const note = await notesApi.getNote(noteId);
    if (!note) {
      throw new Error(`Note not found: ${noteId}`);
    }
    const state = store.get();
    if (state.notebookWorkspaceId) {
      const scope = notebookScopeIds(state.notebookWorkspaceId);
      if (!scope.includes(note.bookId)) {
        store.set({ notebookWorkspaceId: undefined });
      }
    }
    // A trashed or template note belongs to a pseudo book; the rest of the app
    // reads those as filter kinds, never as a notebook id.
    if (note.bookId === "trash" || note.bookId === "template") {
      if (store.get().filter.kind !== note.bookId) {
        await selectFilter(note.bookId, undefined);
      }
    } else if (store.get().filter.kind !== "book" || store.get().filter.value !== note.bookId) {
      await selectFilter("book", note.bookId);
    }
    await openNote(note._id);
    views.notes.revealSelected();
    setStatus(`Opened \u201c${note.title || "Untitled"}\u201d from a link.`, "info");
  } catch (error) {
    setStatus(`Could not open that note link: ${error?.message ?? String(error)}`, "error");
  }
}

function notebookScopeIds(bookId) {
  const state = store.get();
  return [bookId, ...window.noteworthyNotebookTree.descendantIds(state.notebooks, bookId)];
}

async function openNotebookWorkspace(bookId) {
  await flushSave();
  store.set({ notebookWorkspaceId: bookId, filter: { kind: "all", value: undefined } });
  views.library.render();
  views.notes.render();
}

async function closeNotebookWorkspace() {
  await flushSave();
  store.set({ notebookWorkspaceId: undefined, filter: { kind: "all", value: undefined } });
  views.library.render();
  views.notes.render();
}

async function selectFilter(kind, value) {
  await flushSave();
  store.set({ filter: { kind, value } });
  views.library.render();
  views.notes.render();
}

async function createNote() {
  await flushSave();
  const state = store.get();
  const bookId =
    state.filter.kind === "book"
      ? state.filter.value
      : state.filter.kind === "template"
        ? "template"
        : (state.notebooks[0]?._id ?? "book:inbox");
  const note = await notesApi.createNote({ bookId });
  store.set({ allNotes: [note, ...store.get().allNotes] });
  const current = store.get();
  const staysInPlace =
    (current.filter.kind === "book" && current.filter.value === bookId) ||
    current.filter.kind === "template";
  if (!staysInPlace) {
    store.set({ filter: { kind: "book", value: bookId } });
  }
  views.library.render();
  await openNote(note._id);
}

function closeEditor() {
  store.set({ selectedNote: undefined });
  views.editor.clear();
  views.preview.render("");
  views.tags.render();
}

async function deleteNote(noteId) {
  const state = store.get();
  const target = noteId
    ? state.allNotes.find((note) => note._id === noteId)
    : state.selectedNote;
  if (!target) {
    return;
  }
  await flushSave();
  await notesApi.trashNotes([target._id]);
  if (store.get().selectedNote?._id === target._id) {
    closeEditor();
  }
  await refreshLibrary();
  views.library.render();
  views.notes.render();
}

async function emptyTrash() {
  const state = store.get();
  const trashed = state.allNotes.filter((note) => note.bookId === "trash");
  if (trashed.length === 0) {
    return;
  }
  const confirmed =
    typeof window.confirm !== "function" ||
    window.confirm("Permanently delete every note in Trash? This cannot be undone.");
  if (!confirmed) {
    return;
  }
  await flushSave();
  await notesApi.emptyTrash();
  if (state.selectedNote && state.selectedNote.bookId === "trash") {
    closeEditor();
  }
  await refreshLibrary();
  views.library.render();
  views.notes.render();
}

async function restoreNote() {
  const state = store.get();
  if (!state.selectedNote) {
    return;
  }
  const bookId = elements.restoreBook.value || state.notebooks[0]?._id || "book:inbox";
  await flushSave();
  const [restored] = await notesApi.moveNotesToBook([state.selectedNote._id], bookId);
  await refreshLibrary();
  store.set({ selectedNote: restored });
  views.editor.populate(restored);
  views.preview.render(restored.body);
  views.tags.render();
  views.library.render();
  views.notes.render();
}

// Restoring is a write of its own: land any pending keystrokes first so the
// snapshot does not silently absorb unsaved text.
async function restoreRevision(revisionId) {
  await flushSave();
  const restored = await notesApi.restoreRevision(revisionId);
  const state = store.get();
  if (state.selectedNote && state.selectedNote._id === restored._id) {
    store.set({ selectedNote: restored });
    views.editor.populate(restored);
    views.preview.render(restored.body);
    views.tags.render();
  }
  updateNoteInList(restored);
  setStatus(`Restored a revision of \u201c${restored.title}\u201d.`);
  return restored;
}

async function createNoteFromTemplate(templateId) {
  await flushSave();
  const note = await templatesApi.createNoteFromTemplate(templateId);
  templateHelpers.rememberRecent(localStorage, templateId);
  await refreshLibrary();
  store.set({ filter: { kind: "book", value: note.bookId } });
  views.library.render();
  await openNote(note._id);
}

async function applyTemplate() {
  const state = store.get();
  const templateId = elements.templateSelect.value;
  if (!state.selectedNote || !templateId) {
    return;
  }
  await flushSave();
  const updated = await templatesApi.applyTemplate(state.selectedNote._id, templateId);
  templateHelpers.rememberRecent(localStorage, templateId);
  store.set({ selectedNote: updated });
  views.editor.populate(updated);
  views.preview.render(updated.body);
  updateNoteInList(updated);
  views.tags.render();
}

async function togglePin(noteId) {
  const state = store.get();
  const target = noteId
    ? state.allNotes.find((note) => note._id === noteId)
    : state.selectedNote;
  if (!target) {
    return;
  }
  await flushSave();
  const updated = await notesApi.setPinned(target._id, !target.pinned);
  if (store.get().selectedNote?._id === updated._id) {
    store.set({ selectedNote: updated });
    views.editor.setPin(updated.pinned);
  }
  updateNoteInList(updated);
}

async function changeStatus() {
  const state = store.get();
  if (!state.selectedNote) {
    return;
  }
  await flushSave();
  const updated = await notesApi.setStatus(state.selectedNote._id, elements.statusSelect.value);
  store.set({ selectedNote: updated });
  updateNoteInList(updated);
}

async function addTagFromInput() {
  const name = elements.tagInput.value.trim();
  const state = store.get();
  if (!name || !state.selectedNote) {
    return;
  }
  await flushSave();
  const updated = await tagsApi.addTag(state.selectedNote._id, name);
  store.set({ selectedNote: updated });
  elements.tagInput.value = "";
  store.set({ tags: await tagsApi.listTags() });
  updateNoteInList(updated);
  views.tags.render();
}

async function setTagColor(tagId, color) {
  await tagsApi.setTagColor(tagId, color);
  store.set({ tags: await tagsApi.listTags() });
  views.library.render();
  views.tags.render();
  views.notes.render();
}

async function removeTag(tagId) {
  const state = store.get();
  if (!state.selectedNote) {
    return;
  }
  await flushSave();
  const updated = await tagsApi.removeTag(state.selectedNote._id, tagId);
  store.set({ selectedNote: updated });
  updateNoteInList(updated);
  views.tags.render();
}

async function refreshLibrary() {
  store.set({
    allNotes: await notesApi.listNotes({}),
    tags: await tagsApi.listTags(),
  });
}

async function reloadNotebooks() {
  store.set({ notebooks: await notebooksApi.listNotebooks() });
  await refreshLibrary();
  views.library.render();
  views.notes.render();
}

async function createNotebook(options) {
  await flushSave();
  const book = await notebooksApi.createNotebook(options);
  await reloadNotebooks();
  return book;
}

async function updateNotebook(id, changes) {
  await flushSave();
  const book = await notebooksApi.updateNotebook(id, changes);
  await reloadNotebooks();
  return book;
}

async function duplicateNote(noteId) {
  const state = store.get();
  const target = noteId
    ? state.allNotes.find((note) => note._id === noteId)
    : state.selectedNote;
  if (!target) {
    return;
  }
  await flushSave();
  const copy = await notesApi.duplicateNote(target._id);
  await reloadNotebooks();
  await openNote(copy._id);
}

async function moveNoteToBook(bookId, noteId) {
  const state = store.get();
  const target = noteId
    ? state.allNotes.find((note) => note._id === noteId)
    : state.selectedNote;
  if (!target || !bookId || target.bookId === bookId) {
    return;
  }

  await flushSave();
  const [moved] = await notesApi.moveNotesToBook([target._id], bookId);
  if (store.get().selectedNote?._id === moved._id) {
    store.set({ selectedNote: moved });
    views.editor.renderMeta(moved);
  }
  await reloadNotebooks();
}

async function deleteNotebook(id) {
  await flushSave();
  const before = store.get();
  const removedWorkspace =
    before.notebookWorkspaceId &&
    new Set([id, ...window.noteworthyNotebookTree.descendantIds(before.notebooks, id)]).has(
      before.notebookWorkspaceId,
    );
  await notebooksApi.deleteNotebook(id);

  const state = store.get();
  const patch = {};
  if (state.filter.kind === "book" && state.filter.value === id) {
    patch.filter = { kind: "book", value: "book:inbox" };
  }
  if (removedWorkspace) {
    patch.notebookWorkspaceId = undefined;
    patch.filter = { kind: "all", value: undefined };
  }
  if (Object.keys(patch).length > 0) {
    store.set(patch);
  }

  await reloadNotebooks();

  const current = store.get();
  if (current.selectedNote) {
    const refreshed = current.allNotes.find((note) => note._id === current.selectedNote._id);
    if (refreshed) {
      store.set({ selectedNote: refreshed });
      views.editor.renderMeta(refreshed);
    } else {
      closeEditor();
    }
  }
}

async function importNotes(kind) {
  await flushSave();
  const bookId = importBookId();
  const notes =
    kind === "html"
      ? await transferApi.importHtml({ bookId })
      : await transferApi.importMarkdown({ bookId });

  if (notes.length === 0) {
    setStatus("Import canceled", "info");
    return;
  }

  await refreshLibrary();
  store.set({ filter: { kind: "book", value: bookId } });
  views.library.render();
  await openNote(notes[0]._id);
  setStatus(`Imported ${notes.length} note${notes.length === 1 ? "" : "s"}`, "info");
}

// Both import paths send the open notebook when the list is filtered by one,
// and the inbox otherwise.
function importBookId() {
  const state = store.get();
  return state.filter.kind === "book" ? state.filter.value : "book:inbox";
}

// A folder import creates the notebooks it needs, so they are reloaded before
// the status line reports what the import produced.
async function importFolder() {
  await flushSave();
  const bookId = importBookId();
  const result = await transferApi.importFolder({ bookId });

  if (result.canceled) {
    setStatus("Import canceled", "info");
    return;
  }

  const { notes, notebooks, skipped } = result;
  const summary =
    `Imported ${notes.length} note${notes.length === 1 ? "" : "s"}` +
    ` into ${notebooks.length} notebook${notebooks.length === 1 ? "" : "s"}`;

  await reloadNotebooks();
  setStatus(skipped.length > 0 ? `${summary} (${skipped.length} skipped)` : summary, "info");
}

async function exportNote(kind) {
  const state = store.get();
  if (!state.selectedNote) {
    setStatus("Select a note first", "info");
    return;
  }
  await flushSave();
  const noteId = state.selectedNote._id;

  if (kind === "print") {
    const result = await transferApi.printNote(noteId);
    setStatus(
      result.printed ? "Sent to printer" : `Print failed: ${result.failureReason ?? "unknown"}`,
      result.printed ? "info" : "error",
    );
    return;
  }

  const result =
    kind === "html"
      ? await transferApi.exportHtml(noteId)
      : kind === "pdf"
        ? await transferApi.exportPdf(noteId)
        : await transferApi.exportMarkdown(noteId);

  setStatus(result.saved ? `Saved to ${result.filePath}` : "Export canceled", "info");
}

async function runMenuAction(id) {
  const sortChoice = appMenu.sortFromMenuId(id);
  if (sortChoice) {
    applySort(sortChoice);
    return;
  }

  switch (id) {
    case "new-note":
      return createNote();
    case "duplicate-note":
      return duplicateNote();
    case "import-markdown":
      return importNotes("markdown");
    case "import-html":
      return importNotes("html");
    case "import-folder":
      return importFolder();
    case "export-markdown":
      return exportNote("markdown");
    case "export-html":
      return exportNote("html");
    case "export-pdf":
      return exportNote("pdf");
    case "print-note":
      return exportNote("print");
    case "undo":
      return views.editor.exec("undo");
    case "redo":
      return views.editor.exec("redo");
    case "cut":
      return views.editor.exec("cut");
    case "copy":
      return views.editor.exec("copy");
    case "select-all":
      return views.editor.selectAll();
    case "format-bold":
      return views.editor.formatSelection("**", "**", "bold text");
    case "format-italic":
      return views.editor.formatSelection("_", "_", "italic text");
    case "format-code":
      return views.editor.formatSelection("`", "`", "code");
    case "format-link":
      return views.editor.formatSelection("[", "](url)", "text");
    case "mode-edit":
      return views.editor.applyMode("edit");
    case "mode-split":
      return views.editor.applyMode("split");
    case "mode-view":
      return views.editor.applyMode("view");
    case "toggle-mode":
      return views.editor.applyMode(editorModeApi.toggleMode(store.get().editorMode));
    case "distraction-free":
      return toggleDistractionFree();
    case "toggle-sidebar":
      return toggleSidebar();
    case "theme-system":
      return applyTheme("system");
    case "theme-light":
      return applyTheme("light");
    case "theme-dark":
      return applyTheme("dark");
    case "copy-note-link":
      return copyNoteLink();
    case "preferences":
      return api.openPreferences();
    case "navigate-all":
      return selectFilter("all", undefined);
    case "palette-notes":
      return views.palette.open("notes");
    case "palette-commands":
      return views.palette.open("commands");
    case "palette-notebooks":
      return views.palette.open("notebooks");
    case "palette-tags":
      return views.palette.open("tags");
    case "window-minimize":
      return api.windowCommand("minimize");
    case "window-toggle-devtools":
      return api.windowCommand("toggle-devtools");
    case "window-reload":
      return api.windowCommand("reload");
    case "window-close":
      return api.windowCommand("close");
    case "help-shortcuts":
      return views.menu.showShortcuts();
    case "help-about":
      return views.menu.showAbout();
    default:
      if (id.startsWith("navigate-book:")) {
        return selectFilter("book", id.slice("navigate-book:".length));
      }
      return applyFormatAction(id);
  }
}

function applyFormatAction(id) {
  const action = appMenu.formatAction(id);
  if (!action) {
    return undefined;
  }
  return action.kind === "prefix"
    ? views.editor.formatLines(action.prefix, action.pattern)
    : views.editor.insertTemplate(action.block, action.select);
}

async function runContextMenuAction(id, data = {}) {
  if (id.startsWith("move-note:")) {
    return moveNoteToBook(id.slice("move-note:".length), data.note?._id);
  }
  if (id.startsWith("filter-tag:")) {
    return selectFilter("tag", id.slice("filter-tag:".length));
  }
  if (id.startsWith("remove-tag:")) {
    return removeTag(id.slice("remove-tag:".length));
  }
  if (id.startsWith("tag-settings:")) {
    return views.tags.openSettings(id.slice("tag-settings:".length));
  }

  switch (id) {
    case "new-sub-notebook":
      return views.library.openDialog(undefined, { parentBookId: data.book?._id });
    case "notebook-settings":
      return views.library.openDialog(data.book?._id);
    case "delete-notebook":
      return views.library.requestDelete(data.book?._id);
    case "copy-note-link":
      return copyNoteLink(data.note?._id);
    case "duplicate-note":
      return duplicateNote(data.note?._id);
    case "pin-note":
      return togglePin(data.note?._id);
    case "trash-note":
      return deleteNote(data.note?._id);
    case "show-revisions":
      return views.revisions.open(data.note);
    default:
      return undefined;
  }
}

const actions = {
  addTagFromInput,
  applyTemplate,
  changeStatus,
  closeNotebookWorkspace,
  createNote,
  createNoteFromTemplate,
  copyNoteLink,
  createNotebook,
  currentThemeMode,
  deleteNote,
  deleteNotebook,
  duplicateNote,
  emptyTrash,
  exportNote,
  flushSave,
  importNotes,
  listPlugins: () => views.plugins.list(),
  layoutState: () => views.layout.state(),
  menuModel: () => views.menu.model(),
  moveNoteToBook,
  notebookScopeIds,
  onBodyInput,
  openNote,
  openNoteFromLink,
  openNotebookWorkspace,
  removeTag,
  restoreNote,
  restoreRevision,
  runContextMenuAction,
  runMenuAction,
  scheduleSave,
  selectFilter,
  setTagColor,
  toggleDistractionFree,
  togglePin,
  toggleSidebar,
  updateNotebook,
};

const context = { api, elements, store, isMac, reportError, setStatus, actions };

views.preview = window.noteworthyPreviewView.mount(context);
views.editor = window.noteworthyEditorView.mount(context);
views.notes = window.noteworthyNotesView.mount(context);
views.revisions = window.noteworthyRevisionsView.mount(context);
views.library = window.noteworthyLibraryView.mount(context);
views.tags = window.noteworthyTagsView.mount(context);
views.plugins = window.noteworthyPluginsView.mount(context);
views.layout = window.noteworthyLayoutView.mount(context);
views.contextMenu = window.noteworthyContextMenuView.mount(context);
views.menu = window.noteworthyMenuView.mount(context);
views.palette = window.noteworthyPaletteView.mount(context);
views.transfer = window.noteworthyTransferView.mount(context);

syncPanelToggle();

elements.preferencesButton?.addEventListener("click", () => {
  api.openPreferences();
});

elements.panelToggle?.addEventListener("click", () => {
  toggleSidebar();
});

elements.panelToggleEditor?.addEventListener("click", () => {
  toggleSidebar();
});

document.addEventListener("keydown", (event) => {
  if (views.palette.isOpen()) {
    return;
  }
  if (event.key === "Escape" && !event.defaultPrevented && store.get().notebookWorkspaceId) {
    const dialogOpen = Array.from(document.querySelectorAll("dialog[open]")).length > 0;
    if (!dialogOpen) {
      event.preventDefault();
      actions.closeNotebookWorkspace().catch(reportError);
      return;
    }
  }
  const action = shortcuts.resolveShortcut(event, { isMac });
  if (!action) {
    return;
  }
  event.preventDefault();

  if (action === shortcuts.ACTIONS.toggleMode) {
    views.editor.applyMode(editorModeApi.toggleMode(store.get().editorMode));
  } else if (action === shortcuts.ACTIONS.split) {
    views.editor.applyMode("split");
  } else if (action === shortcuts.ACTIONS.distractionFree) {
    toggleDistractionFree();
  } else if (action === shortcuts.ACTIONS.toggleSidebar) {
    toggleSidebar();
  } else if (action === shortcuts.ACTIONS.palette) {
    views.palette.open("notes");
  } else if (action === shortcuts.ACTIONS.chooseTemplate) {
    if (!views.editor.focusTemplatePicker()) {
      setStatus("Open an empty note to apply a template", "info");
    }
  }
});

const onColorSchemeChange = () => {
  if (currentThemeMode() === "system") {
    applyTheme("system", { persist: false });
  }
};
if (typeof colorScheme.addEventListener === "function") {
  colorScheme.addEventListener("change", onColorSchemeChange);
} else {
  colorScheme.addListener(onColorSchemeChange);
}

async function init() {
  let storedMode = "split";
  try {
    storedMode =
      preferences?.readPreference(localStorage, MODE_STORAGE_KEY, LEGACY_MODE_STORAGE_KEY) ??
      storedMode;
  } catch {}
  views.editor.applyMode(storedMode, { persist: false });

  store.set({ sort: noteHelpers.readSort(localStorage) });
  store.set({ notebooks: await notebooksApi.listNotebooks() });
  await refreshLibrary();
  views.library.render();
  views.notes.render();
  window.noteworthyScrollbarView?.installAll();
}

applyTheme(currentThemeMode(), { persist: false });

init().catch(reportError);

if (typeof api.onOpenNote === "function") {
  api.onOpenNote((noteId) => {
    openNoteFromLink(noteId).catch(reportError);
  });
}

if (typeof api.onPreferencesChanged === "function") {
  api.onPreferencesChanged(applyPreferencesFromStorage);
}
