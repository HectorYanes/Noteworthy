const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("noteworthy", {
  listNotebooks: () => ipcRenderer.invoke("documents:list-notebooks"),
  listNotes: (options) => ipcRenderer.invoke("documents:list-notes", options),
  getNote: (id) => ipcRenderer.invoke("documents:get-note", id),
  createNote: (options) => ipcRenderer.invoke("documents:create-note", options),
  saveNote: (note) => ipcRenderer.invoke("documents:save-note", note),
  setPinned: (id, pinned) => ipcRenderer.invoke("documents:set-pinned", { id, pinned }),
  setStatus: (id, status) => ipcRenderer.invoke("documents:set-status", { id, status }),
  trashNotes: (ids) => ipcRenderer.invoke("documents:trash-notes", ids),
  emptyTrash: () => ipcRenderer.invoke("documents:empty-trash"),
  moveNotesToBook: (ids, bookId) =>
    ipcRenderer.invoke("documents:move-notes-to-book", { ids, bookId }),
  createNotebook: (options) => ipcRenderer.invoke("documents:create-notebook", options),
  updateNotebook: (id, changes) =>
    ipcRenderer.invoke("documents:update-notebook", { id, changes }),
  deleteNotebook: (id) => ipcRenderer.invoke("documents:delete-notebook", { id }),
  duplicateNote: (id) => ipcRenderer.invoke("documents:duplicate-note", { id }),
  createNoteFromTemplate: (templateId) =>
    ipcRenderer.invoke("templates:create-note", templateId),
  applyTemplate: (noteId, templateId) =>
    ipcRenderer.invoke("templates:apply", { noteId, templateId }),
  listTags: () => ipcRenderer.invoke("documents:list-tags"),
  addTag: (noteId, name) => ipcRenderer.invoke("documents:add-tag", { noteId, name }),
  removeTag: (noteId, tagId) => ipcRenderer.invoke("documents:remove-tag", { noteId, tagId }),
  setTagColor: (tagId, color) =>
    ipcRenderer.invoke("documents:set-tag-color", { tagId, color }),
  listRevisions: (noteId) => ipcRenderer.invoke("documents:list-revisions", noteId),
  getRevision: (id) => ipcRenderer.invoke("documents:get-revision", id),
  restoreRevision: (id) => ipcRenderer.invoke("documents:restore-revision", id),
  importMarkdown: (options) => ipcRenderer.invoke("transfer:import-markdown", options),
  importHtml: (options) => ipcRenderer.invoke("transfer:import-html", options),
  importFolder: (options) => ipcRenderer.invoke("transfer:import-folder", options),
  exportMarkdown: (noteId) => ipcRenderer.invoke("transfer:export-markdown", { noteId }),
  exportHtml: (noteId) => ipcRenderer.invoke("transfer:export-html", { noteId }),
  exportPdf: (noteId) => ipcRenderer.invoke("transfer:export-pdf", { noteId }),
  printNote: (noteId) => ipcRenderer.invoke("transfer:print-note", { noteId }),
  getAppInfo: () => ipcRenderer.invoke("app:info"),
  openPreferences: () => ipcRenderer.invoke("preferences:open"),
  closePreferences: () => ipcRenderer.invoke("preferences:close"),
  notifyPreferencesChanged: () => ipcRenderer.invoke("preferences:changed"),
  onPreferencesChanged: (callback) => {
    ipcRenderer.on("preferences:changed", () => callback());
  },
  listPlugins: () => ipcRenderer.invoke("app:plugins"),
  showContextMenu: (payload) => ipcRenderer.invoke("app:context-menu", payload),
  windowCommand: (command) => ipcRenderer.invoke("app:window-command", command),
  copyText: (text) => ipcRenderer.invoke("app:copy-text", text),
  onOpenNote: (callback) => {
    ipcRenderer.on("app:open-note", (_event, noteId) => callback(noteId));
  },
});
