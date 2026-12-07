const CHANNELS = ["templates:create-note", "templates:apply"];

function registerTemplateHandlers({ ipcMain, templatesService }) {
  ipcMain.handle("templates:create-note", (_event, templateId) =>
    templatesService.createNoteFromTemplate(templateId),
  );
  ipcMain.handle("templates:apply", (_event, { noteId, templateId } = {}) =>
    templatesService.applyTemplate(noteId, templateId),
  );
}

module.exports = { CHANNELS, registerTemplateHandlers };
