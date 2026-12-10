const CHANNELS = [
  "documents:list-notebooks",
  "documents:list-notes",
  "documents:get-note",
  "documents:create-note",
  "documents:save-note",
  "documents:set-pinned",
  "documents:set-status",
  "documents:trash-notes",
  "documents:empty-trash",
  "documents:move-notes-to-book",
  "documents:create-notebook",
  "documents:update-notebook",
  "documents:delete-notebook",
  "documents:duplicate-note",
  "documents:list-tags",
  "documents:add-tag",
  "documents:remove-tag",
  "documents:set-tag-color",
  "documents:list-revisions",
  "documents:get-revision",
  "documents:restore-revision",
];

function registerDocumentHandlers({
  ipcMain,
  service,
  tagsService,
  notebooksService,
  revisionsService,
}) {
  ipcMain.handle("documents:list-notebooks", () => notebooksService.listNotebooks());
  ipcMain.handle("documents:list-notes", (_event, options = {}) =>
    service.listNotes({ bookId: options.bookId }),
  );
  ipcMain.handle("documents:get-note", (_event, id) => service.getNote(id));
  ipcMain.handle("documents:create-note", (_event, options = {}) =>
    service.createNote(options),
  );
  ipcMain.handle("documents:save-note", (_event, note) => service.saveNote(note));
  ipcMain.handle("documents:set-pinned", (_event, { id, pinned }) =>
    service.setPinned(id, pinned),
  );
  ipcMain.handle("documents:set-status", (_event, { id, status }) =>
    service.setStatus(id, status),
  );
  ipcMain.handle("documents:trash-notes", (_event, ids = []) => service.trashNotes(ids));
  ipcMain.handle("documents:empty-trash", () => service.emptyTrash());
  ipcMain.handle("documents:move-notes-to-book", (_event, { ids = [], bookId } = {}) =>
    service.moveNotesToBook(ids, bookId),
  );
  ipcMain.handle("documents:create-notebook", (_event, options = {}) =>
    notebooksService.createNotebook(options),
  );
  ipcMain.handle("documents:update-notebook", (_event, { id, changes = {} } = {}) =>
    notebooksService.updateNotebook(id, changes),
  );
  ipcMain.handle("documents:delete-notebook", (_event, { id } = {}) =>
    notebooksService.deleteNotebook(id),
  );
  ipcMain.handle("documents:duplicate-note", (_event, { id } = {}) =>
    service.duplicateNote(id),
  );
  ipcMain.handle("documents:list-tags", () => tagsService.listTags());
  ipcMain.handle("documents:add-tag", (_event, { noteId, name }) =>
    tagsService.addTag(noteId, name),
  );
  ipcMain.handle("documents:remove-tag", (_event, { noteId, tagId }) =>
    tagsService.removeTag(noteId, tagId),
  );
  ipcMain.handle("documents:set-tag-color", (_event, { tagId, color } = {}) =>
    tagsService.setColor(tagId, color),
  );
  ipcMain.handle("documents:list-revisions", (_event, noteId) => revisionsService.list(noteId));
  ipcMain.handle("documents:get-revision", (_event, id) => revisionsService.get(id));
  ipcMain.handle("documents:restore-revision", (_event, id) => service.restoreRevision(id));
}

module.exports = { CHANNELS, registerDocumentHandlers };
