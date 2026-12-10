const path = require("node:path");
const { app, BrowserWindow, dialog, ipcMain, Menu, protocol, clipboard } = require("electron");

const { DocumentStore } = require("../shared/document-store");
const { NotesService } = require("../notes/notes.service");
const { NoteRevisionsRepository } = require("../notes/note-revisions.repository");
const { NoteRevisionsService } = require("../notes/note-revisions.service");
const { TagsService } = require("../tags/tags.service");
const { TemplatesService } = require("../templates/templates.service");
const { NotebooksService } = require("../notebooks/notebooks.service");
const { NotesRepository } = require("../notes/notes.repository");
const { NotebooksRepository } = require("../notebooks/notebooks.repository");
const { TagsRepository } = require("../tags/tags.repository");
const { registerDocumentHandlers } = require("../notes/notes.ipc");
const { registerTemplateHandlers } = require("../templates/templates.ipc");
const { registerTransferHandlers } = require("../transfer/transfer.ipc");
const { FilesService } = require("../files/files.service");
const { FilesRepository } = require("../files/files.repository");
const { FILE_SCHEME_PRIVILEGES, registerFileProtocol } = require("../files/files.adapter");
const { FILE_SCHEME } = require("../files/file-url");
const { createPrinter } = require("../transfer/print.adapter");
const { CommandRegistry } = require("../plugins/commands");
const { PluginHost } = require("../plugins/plugins.host");
const { registerPluginHandlers } = require("../plugins/plugins.ipc");
const { registerAppHandlers } = require("./app.ipc");
const { createContextMenuAdapter } = require("./context-menu.adapter");
const { createPreferencesController } = require("../preferences/preferences.window");
const { registerPreferencesHandlers } = require("../preferences/preferences.ipc");
const { start } = require("./shell");
const { createNoteLinks } = require("./deep-link");
const { copyMissingUserData } = require("./user-data");

protocol.registerSchemesAsPrivileged([
  {
    scheme: FILE_SCHEME,
    privileges: FILE_SCHEME_PRIVILEGES,
  },
]);

let store;
let pluginHost;
let preferences;
let mainWindow;
let noteLinks;

function focusMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.focus();
}

function openNoteFromLink(noteId) {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  mainWindow.webContents.send("app:open-note", noteId);
}

function migrateLegacyUserData() {
  const oldDir = path.join(app.getPath("appData"), "my-ink-drop");
  const newDir = app.getPath("userData");
  if (path.resolve(oldDir) === path.resolve(newDir)) {
    return;
  }

  try {
    const copied = copyMissingUserData({ fromDir: oldDir, toDir: newDir });
    if (copied.length > 0) {
      console.log(`[user-data] migrated ${copied.join(", ")} from ${oldDir}`);
    }
  } catch (error) {
    console.error(`[user-data] migration failed: ${error.message}`);
  }
}

async function openShell() {
  migrateLegacyUserData();
  store = new DocumentStore({
    path: path.join(app.getPath("userData"), "documents.db"),
  });
  const notesRepository = new NotesRepository({ store });
  const notebooksRepository = new NotebooksRepository({ store });
  const tagsRepository = new TagsRepository({ store });
  const revisionsRepository = new NoteRevisionsRepository({ store });
  const revisionsService = new NoteRevisionsService({ revisions: revisionsRepository });
  const service = new NotesService({ notes: notesRepository, revisions: revisionsService });
  const notebooksService = new NotebooksService({
    notebooks: notebooksRepository,
    notesService: service,
  });
  const tagsService = new TagsService({ notes: notesRepository, tags: tagsRepository });
  const filesRepository = new FilesRepository({ store });
  const filesService = new FilesService({ files: filesRepository });
  const templatesService = new TemplatesService({
    notesService: service,
    tagsService,
    notebooksService,
  });
  notebooksService.ensureDefaultNotebook();
  registerDocumentHandlers({ ipcMain, service, tagsService, notebooksService, revisionsService });
  registerTemplateHandlers({ ipcMain, templatesService });
  registerTransferHandlers({
    ipcMain,
    service,
    filesService,
    notebooksService,
    tagsService,
    dialog,
    printer: createPrinter(),
  });
  registerFileProtocol({ protocol, files: filesService });

  pluginHost = new PluginHost({
    commands: new CommandRegistry(),
    appVersion: app.getVersion(),
    services: { notes: service },
  });
  const pluginLoad = pluginHost.loadFromDirectory(path.join(app.getPath("userData"), "plugins"));
  for (const failure of pluginLoad.failed) {
    console.error(`[plugin:${failure.file}] ${failure.error}`);
  }
  await pluginHost.activateAll();

  registerPluginHandlers({ ipcMain, plugins: pluginHost });
  registerAppHandlers({
    ipcMain,
    appVersion: app.getVersion(),
    windowFromEvent: (event) => BrowserWindow.fromWebContents(event.sender),
    contextMenu: createContextMenuAdapter({ Menu }),
    clipboard,
  });

  const shell = start({
    createWindow(options) {
      const window = new BrowserWindow({
        ...options,
        icon: path.join(__dirname, "..", "..", "assets", "noteworthy-app-icon.png"),
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          preload: path.join(__dirname, "preload.js"),
        },
      });
      return {
        window,
        loadFile(file) {
          return window.loadFile(file);
        },
      };
    },
  });
  mainWindow = shell.window;

  // A link can arrive before the renderer exists, so it waits for the load.
  shell.window.webContents.on("did-finish-load", () => {
    noteLinks?.markReady();
  });

  preferences = createPreferencesController({
    BrowserWindow,
    mainWindow: shell.window,
    file: path.join(__dirname, "..", "preferences", "preferences.html"),
    icon: path.join(__dirname, "..", "..", "assets", "noteworthy-app-icon.png"),
    preload: path.join(__dirname, "preload.js"),
  });
  registerPreferencesHandlers({
    ipcMain,
    preferences,
    allWindows: () => BrowserWindow.getAllWindows(),
    windowFromEvent: (event) => BrowserWindow.fromWebContents(event.sender),
  });

  return shell;
}

function closeStore() {
  if (store) {
    store.close();
    store = undefined;
  }
}

noteLinks = createNoteLinks({
  app,
  argv: process.argv,
  focusWindow: focusMainWindow,
  openNote: openNoteFromLink,
});
noteLinks.attach();

const singleInstance = app.requestSingleInstanceLock();

if (singleInstance) {
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    return openShell();
  });
} else {
  // The running instance already owns the database and receives the arguments
  // through `second-instance`.
  app.quit();
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", closeStore);

module.exports = { openShell };
