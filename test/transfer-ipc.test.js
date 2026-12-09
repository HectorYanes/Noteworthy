const assert = require("node:assert/strict");
const test = require("node:test");

const { TRANSFER_CHANNELS, registerTransferHandlers } = require("../src/transfer/transfer.ipc");
const { createWiredService } = require("./support/service");
const { FilesRepository } = require("../src/files/files.repository");
const { FilesService } = require("../src/files/files.service");

function createHarness({ filesService: override } = {}) {
  const handlers = new Map();
  const ipcMain = {
    handle(channel, handler) {
      handlers.set(channel, handler);
    },
  };

  const dialogCalls = [];
  const dialogResults = [];
  const dialog = {
    async showOpenDialog(options) {
      dialogCalls.push({ kind: "open", options });
      return dialogResults.shift() ?? { canceled: true, filePaths: [] };
    },
    async showSaveDialog(options) {
      dialogCalls.push({ kind: "save", options });
      return dialogResults.shift() ?? { canceled: true };
    },
  };

  const files = new Map();
  const links = new Map();
  const directories = new Map();
  const unreadable = new Set();
  const fileSystem = {
    async readdir(directory) {
      if (unreadable.has(directory)) {
        throw new Error(`EACCES: ${directory}`);
      }
      return directories.get(directory) ?? [];
    },
    async realpath(filePath) {
      return links.get(filePath) ?? filePath;
    },
    async readFile(filePath) {
      if (!files.has(filePath)) {
        throw new Error(`ENOENT: ${filePath}`);
      }
      return files.get(filePath);
    },
    async writeFile(filePath, content) {
      files.set(filePath, content);
    },
  };

  const printerCalls = [];
  const printer = {
    async exportPdf(html, filePath) {
      printerCalls.push({ kind: "pdf", html, filePath });
    },
    async print(html) {
      printerCalls.push({ kind: "print", html });
      return { success: true };
    },
  };

  const { store, service, notebooksService, tagsService } = createWiredService({ now: () => 1_000 });
  notebooksService.ensureDefaultNotebook();
  const filesService =
    override ??
    new FilesService({
      files: new FilesRepository({ store }),
      now: () => 1_000,
    });

  registerTransferHandlers({
    ipcMain,
    service,
    filesService,
    dialog,
    printer,
    fileSystem,
    notebooksService,
    tagsService,
  });

  return {
    channels: [...handlers.keys()].sort(),
    dialogCalls,
    dialogResults,
    directories,
    files,
    links,
    filesService,
    notebooksService,
    printerCalls,
    service,
    store,
    tagsService,
    unreadable,
    invoke(channel, ...args) {
      const handler = handlers.get(channel);
      if (!handler) {
        throw new Error(`No handler registered for ${channel}`);
      }
      return handler({}, ...args);
    },
  };
}

test("registers every transfer channel", () => {
  const harness = createHarness();
  assert.deepEqual(harness.channels, [...TRANSFER_CHANNELS].sort());
});

function entry(name, { directory = false } = {}) {
  return { name, isDirectory: () => directory };
}

test("imports markdown files into the chosen notebook", async () => {
  const harness = createHarness();
  harness.files.set("/tmp/one.md", "# Imported\n\nBody");
  harness.files.set("/tmp/two.md", "no heading here");
  harness.dialogResults.push({
    canceled: false,
    filePaths: ["/tmp/one.md", "/tmp/two.md"],
  });

  const notes = await harness.invoke("transfer:import-markdown", { bookId: "book:inbox" });

  assert.deepEqual(
    notes.map((note) => [note.title, note.body, note.bookId]),
    [
      ["Imported", "# Imported\n\nBody", "book:inbox"],
      ["two", "no heading here", "book:inbox"],
    ],
  );
  assert.deepEqual(
    harness.service.listNotes({ bookId: "book:inbox" }).map((note) => note.title).sort(),
    ["Imported", "two"],
  );
});

test("imports html files by converting them to markdown", async () => {
  const harness = createHarness();
  harness.files.set(
    "/tmp/page.html",
    "<title>Page</title><body><h1>Heading</h1><p>Hello <strong>bold</strong></p></body>",
  );
  harness.dialogResults.push({ canceled: false, filePaths: ["/tmp/page.html"] });

  const [note] = await harness.invoke("transfer:import-html");

  assert.equal(note.title, "Page");
  assert.equal(note.body, "# Heading\n\nHello **bold**");
});

test("returns an empty list when import is canceled", async () => {
  const harness = createHarness();
  harness.dialogResults.push({ canceled: true, filePaths: [] });

  assert.deepEqual(await harness.invoke("transfer:import-markdown"), []);
});

test("exports a note as markdown with a sanitized default name", async () => {
  const harness = createHarness();
  const note = harness.service.createNote({ title: "A/B", body: "# Hi" });
  harness.dialogResults.push({ canceled: false, filePath: "/tmp/out.md" });

  const result = await harness.invoke("transfer:export-markdown", { noteId: note._id });

  assert.deepEqual(result, { saved: true, filePath: "/tmp/out.md" });
  assert.equal(harness.files.get("/tmp/out.md"), "# Hi\n");
  const saveCall = harness.dialogCalls.find((call) => call.kind === "save");
  assert.equal(saveCall.options.defaultPath, "A-B.md");
});

test("exports a note as html with the rendered body", async () => {
  const harness = createHarness();
  const note = harness.service.createNote({ title: "Doc", body: "**bold**" });
  harness.dialogResults.push({ canceled: false, filePath: "/tmp/out.html" });

  const result = await harness.invoke("transfer:export-html", { noteId: note._id });

  assert.equal(result.saved, true);
  const html = harness.files.get("/tmp/out.html");
  assert.match(html, /<title>Doc<\/title>/);
  assert.match(html, /<strong>bold<\/strong>/);
});

test("does not write when export is canceled", async () => {
  const harness = createHarness();
  const note = harness.service.createNote({ title: "Doc" });
  harness.dialogResults.push({ canceled: true });

  const result = await harness.invoke("transfer:export-markdown", { noteId: note._id });

  assert.deepEqual(result, { saved: false });
  assert.equal(harness.files.size, 0);
});

test("exports a note as pdf through the printer adapter", async () => {
  const harness = createHarness();
  const note = harness.service.createNote({ title: "Report", body: "# Report" });
  harness.dialogResults.push({ canceled: false, filePath: "/tmp/out.pdf" });

  const result = await harness.invoke("transfer:export-pdf", { noteId: note._id });

  assert.deepEqual(result, { saved: true, filePath: "/tmp/out.pdf" });
  assert.equal(harness.printerCalls.length, 1);
  assert.equal(harness.printerCalls[0].kind, "pdf");
  assert.equal(harness.printerCalls[0].filePath, "/tmp/out.pdf");
  assert.match(harness.printerCalls[0].html, /<h1>Report<\/h1>/);
  const saveCall = harness.dialogCalls.find((call) => call.kind === "save");
  assert.equal(saveCall.options.defaultPath, "Report.pdf");
});

test("prints a note through the printer adapter", async () => {
  const harness = createHarness();
  const note = harness.service.createNote({ title: "Print me" });

  const result = await harness.invoke("transfer:print-note", { noteId: note._id });

  assert.deepEqual(result, { printed: true, failureReason: undefined });
  assert.equal(harness.printerCalls[0].kind, "print");
});

test("rejects exports for a missing note", async () => {
  const harness = createHarness();
  await assert.rejects(
    () => harness.invoke("transfer:export-markdown", { noteId: "note:missing" }),
    /Note not found/,
  );
});

test("imports markdown images into storage and rewrites the body", async () => {
  const harness = createHarness();
  harness.files.set("/docs/cat.png", Buffer.from("iVBORw0KGgo=", "base64"));
  harness.files.set("/docs/note.md", "Cat\n\n![a cat](cat.png)\n");
  harness.dialogResults.push({ canceled: false, filePaths: ["/docs/note.md"] });

  const [note] = await harness.invoke("transfer:import-markdown", { bookId: "book:inbox" });
  const match = note.body.match(/!\[a cat\]\(noteworthy-file:\/\/\/(file:[0-9a-f-]{36})\)/);
  assert.ok(match, `the body carries a stored image url: ${note.body}`);

  const stored = harness.filesService.readImage(match[1]);
  assert.equal(stored.contentType, "image/png");
  assert.equal(Buffer.from(stored.data, "base64").toString("base64"), "iVBORw0KGgo=");
});

test("keeps an image reference it cannot resolve, without failing the import", async () => {
  const harness = createHarness();
  harness.files.set("/docs/note.md", "Note\n\n![gone](gone.png)\n");
  harness.dialogResults.push({ canceled: false, filePaths: ["/docs/note.md"] });

  const [note] = await harness.invoke("transfer:import-markdown", { bookId: "book:inbox" });
  assert.match(note.body, /!\[gone\]\(gone\.png\)/);
});

test("imports html images into storage as well", async () => {
  const harness = createHarness();
  harness.files.set("/docs/pic.gif", Buffer.from("R0lGODlh", "base64"));
  harness.files.set(
    "/docs/page.html",
    '<html><body><p>Hi</p><img src="pic.gif" alt="a gif"></body></html>',
  );
  harness.dialogResults.push({ canceled: false, filePaths: ["/docs/page.html"] });

  const [note] = await harness.invoke("transfer:import-html", { bookId: "book:inbox" });
  assert.match(note.body, /!\[a gif\]\(noteworthy-file:\/\/\/file:[0-9a-f-]{36}\)/);
});

test("never reads an image from outside the imported file's folder", async () => {
  const harness = createHarness();
  harness.files.set("/secret.png", Buffer.from("iVBORw0KGgo=", "base64"));
  harness.files.set("/docs/note.md", "Note\n\n![leak](../../secret.png)\n");
  harness.dialogResults.push({ canceled: false, filePaths: ["/docs/note.md"] });

  const [note] = await harness.invoke("transfer:import-markdown", { bookId: "book:inbox" });
  assert.match(note.body, /!\[leak\]\(\.\.\/\.\.\/secret\.png\)/);
  assert.equal(note.body.includes("noteworthy-file"), false);
});

test("never follows a link that points outside the imported folder", async () => {
  const harness = createHarness();
  harness.files.set("/secret.png", Buffer.from("iVBORw0KGgo=", "base64"));
  harness.links.set("/docs/photo.png", "/secret.png");
  harness.files.set("/docs/note.md", "Note\n\n![leak](photo.png)\n");
  harness.dialogResults.push({ canceled: false, filePaths: ["/docs/note.md"] });

  const [note] = await harness.invoke("transfer:import-markdown", { bookId: "book:inbox" });
  assert.match(note.body, /!\[leak\]\(photo\.png\)/);
  assert.equal(note.body.includes("noteworthy-file"), false);
});

test("fails the import when an image cannot be stored instead of dropping it", async () => {
  const harness = createHarness({
    filesService: {
      saveImage() {
        throw new Error("image exceeds 10485760 bytes");
      },
      readImage() {
        return null;
      },
    },
  });
  harness.files.set("/docs/cat.png", Buffer.from("iVBORw0KGgo=", "base64"));
  harness.files.set("/docs/note.md", "Cat\n\n![cat](cat.png)\n");
  harness.dialogResults.push({ canceled: false, filePaths: ["/docs/note.md"] });

  await assert.rejects(
    () => harness.invoke("transfer:import-markdown", { bookId: "book:inbox" }),
    /cat\.png.*10485760/,
  );
});

test("imports a folder tree into one notebook per folder", async () => {
  const harness = createHarness();
  harness.files.set("/tree/index.md", "# Index\n\nRoot note");
  harness.files.set("/tree/guides/setup.md", "# Setup");
  harness.directories.set("/tree", [entry("index.md"), entry("guides", { directory: true })]);
  harness.directories.set("/tree/guides", [entry("setup.md")]);
  harness.dialogResults.push({ canceled: false, filePaths: ["/tree"] });

  const result = await harness.invoke("transfer:import-folder", { bookId: "book:inbox" });

  const [rootBook, childBook] = result.notebooks;
  assert.equal(rootBook.name, "tree");
  assert.equal(rootBook.parentBookId ?? null, null);
  assert.equal(childBook.name, "guides");
  assert.equal(childBook.parentBookId, rootBook._id);
  assert.deepEqual(
    Object.fromEntries(result.notes.map((note) => [note.title, note.bookId])),
    { Index: rootBook._id, Setup: childBook._id },
  );
  assert.deepEqual(result.skipped, []);
  assert.deepEqual(
    harness.service.listNotes({ bookId: childBook._id }).map((note) => note.title),
    ["Setup"],
  );
});

test("reuses existing notebooks when the same tree is imported twice", async () => {
  const harness = createHarness();
  harness.files.set("/tree/index.md", "# Index");
  harness.files.set("/tree/guides/setup.md", "# Setup");
  harness.directories.set("/tree", [entry("index.md"), entry("guides", { directory: true })]);
  harness.directories.set("/tree/guides", [entry("setup.md")]);
  harness.dialogResults.push(
    { canceled: false, filePaths: ["/tree"] },
    { canceled: false, filePaths: ["/tree"] },
  );

  const first = await harness.invoke("transfer:import-folder");
  const second = await harness.invoke("transfer:import-folder");

  assert.deepEqual(
    second.notebooks.map((notebook) => notebook._id),
    first.notebooks.map((notebook) => notebook._id),
  );
  assert.equal(
    harness.notebooksService.listNotebooks().filter((book) => book.name === "tree").length,
    1,
  );
});

test("maps frontmatter tags and status onto the imported note", async () => {
  const harness = createHarness();
  harness.files.set(
    "/tree/note.md",
    "---\ntags: [work, idea]\nstatus: active\n---\n# Plan\n\nBody",
  );
  harness.directories.set("/tree", [entry("note.md")]);
  harness.dialogResults.push({ canceled: false, filePaths: ["/tree"] });

  const result = await harness.invoke("transfer:import-folder");
  const [note] = result.notes;

  assert.equal(note.title, "Plan");
  assert.equal(note.body, "# Plan\n\nBody");
  assert.equal(note.status, "active");
  assert.deepEqual(
    harness.tagsService.listTags().map((tag) => tag.name),
    ["idea", "work"],
  );
  assert.deepEqual(
    note.tags.slice().sort(),
    harness.tagsService.listTags().map((tag) => tag._id).sort(),
  );
});

test("ignores a status the note model does not know", async () => {
  const harness = createHarness();
  harness.files.set("/tree/note.md", "---\nstatus: archived\n---\n# Odd");
  harness.directories.set("/tree", [entry("note.md")]);
  harness.dialogResults.push({ canceled: false, filePaths: ["/tree"] });

  const [note] = (await harness.invoke("transfer:import-folder")).notes;

  assert.equal(note.status, "none");
});

test("honours a notebook override from the frontmatter", async () => {
  const harness = createHarness();
  harness.files.set("/tree/note.md", "---\nnotebook: Archive\n---\n# Moved");
  harness.directories.set("/tree", [entry("note.md")]);
  harness.dialogResults.push({ canceled: false, filePaths: ["/tree"] });

  const result = await harness.invoke("transfer:import-folder");
  const archive = harness.notebooksService.listNotebooks().find((book) => book.name === "Archive");

  assert.ok(archive, "the override notebook exists");
  assert.equal(archive.parentBookId ?? null, null);
  assert.equal(result.notes[0].bookId, archive._id);
  assert.ok(result.notebooks.some((notebook) => notebook._id === archive._id));
});

test("rewrites a referenced image to a stored file url", async () => {
  const harness = createHarness();
  harness.files.set("/tree/note.md", "# Pic\n\n![cat](cat.png)\n");
  harness.files.set("/tree/cat.png", Buffer.from("iVBORw0KGgo=", "base64"));
  harness.directories.set("/tree", [entry("note.md"), entry("cat.png")]);
  harness.dialogResults.push({ canceled: false, filePaths: ["/tree"] });

  const [note] = (await harness.invoke("transfer:import-folder")).notes;
  const match = note.body.match(/!\[cat\]\(noteworthy-file:\/\/\/(file:[0-9a-f-]{36})\)/);

  assert.ok(match, `the body carries a stored image url: ${note.body}`);
  const stored = harness.filesService.readImage(match[1]);
  assert.equal(stored.contentType, "image/png");
});

test("ignores an image nothing references, without counting it as skipped", async () => {
  const harness = createHarness();
  harness.files.set("/tree/note.md", "# Plain");
  harness.files.set("/tree/lonely.png", Buffer.from("iVBORw0KGgo=", "base64"));
  harness.directories.set("/tree", [entry("note.md"), entry("lonely.png")]);
  harness.dialogResults.push({ canceled: false, filePaths: ["/tree"] });

  const result = await harness.invoke("transfer:import-folder");

  assert.equal(result.notes.length, 1);
  assert.deepEqual(result.skipped, []);
  assert.deepEqual(harness.store.all("file"), []);
});

test("skips a file that is neither a note nor an image", async () => {
  const harness = createHarness();
  harness.files.set("/tree/note.md", "# Note");
  harness.files.set("/tree/readme.txt", "text");
  harness.directories.set("/tree", [entry("note.md"), entry("readme.txt")]);
  harness.dialogResults.push({ canceled: false, filePaths: ["/tree"] });

  const result = await harness.invoke("transfer:import-folder");

  assert.deepEqual(result.skipped, [{ path: "readme.txt", reason: "not a note or image" }]);
});

test("skips a note it cannot read and keeps importing the rest", async () => {
  const harness = createHarness();
  harness.files.set("/tree/ok.md", "# Ok");
  harness.directories.set("/tree", [entry("broken.md"), entry("ok.md")]);
  harness.dialogResults.push({ canceled: false, filePaths: ["/tree"] });

  const result = await harness.invoke("transfer:import-folder");

  assert.deepEqual(result.skipped, [{ path: "broken.md", reason: "could not be read" }]);
  assert.deepEqual(result.notes.map((note) => note.title), ["Ok"]);
});

test("returns a canceled result when the folder dialog is dismissed", async () => {
  const harness = createHarness();
  harness.dialogResults.push({ canceled: true, filePaths: [] });

  const result = await harness.invoke("transfer:import-folder");

  assert.deepEqual(result, { canceled: true });
  assert.equal(harness.notebooksService.listNotebooks().length, 1);
});

test("creates no notebook when the tree holds no markdown files", async () => {
  const harness = createHarness();
  harness.files.set("/tree/photo.png", Buffer.from("iVBORw0KGgo=", "base64"));
  harness.files.set("/tree/readme.txt", "text");
  harness.directories.set("/tree", [entry("photo.png"), entry("readme.txt")]);
  harness.dialogResults.push({ canceled: false, filePaths: ["/tree"] });

  const result = await harness.invoke("transfer:import-folder");

  assert.deepEqual(result, {
    notes: [],
    notebooks: [],
    skipped: [{ path: "readme.txt", reason: "not a note or image" }],
  });
  assert.equal(harness.notebooksService.listNotebooks().length, 1);
});

test("asks the dialog for exactly one directory", async () => {
  const harness = createHarness();
  harness.dialogResults.push({ canceled: false, filePaths: ["/tree"] });
  harness.directories.set("/tree", []);

  await harness.invoke("transfer:import-folder");

  const openCall = harness.dialogCalls.find((call) => call.kind === "open");
  assert.deepEqual(openCall.options.properties, ["openDirectory"]);
});

test("import html still returns an empty list when canceled", async () => {
  const harness = createHarness();
  harness.dialogResults.push({ canceled: true, filePaths: [] });

  assert.deepEqual(await harness.invoke("transfer:import-html"), []);
});

test("reuses an existing notebook whose name differs only by case", async () => {
  const harness = createHarness();
  const projects = harness.notebooksService.createNotebook({ name: "Projects" });
  harness.files.set("/projects/note.md", "# Note");
  harness.directories.set("/projects", [entry("note.md")]);
  harness.dialogResults.push({ canceled: false, filePaths: ["/projects"] });

  const result = await harness.invoke("transfer:import-folder");

  assert.equal(result.notes.length, 1);
  assert.equal(result.notes[0].bookId, projects._id);
  assert.deepEqual(result.notebooks.map((book) => book._id), [projects._id]);
});

test("imports into the default Inbox when a folder differs from it only by case", async () => {
  const harness = createHarness();
  harness.files.set("/inbox/note.md", "# Note");
  harness.directories.set("/inbox", [entry("note.md")]);
  harness.dialogResults.push({ canceled: false, filePaths: ["/inbox"] });

  const result = await harness.invoke("transfer:import-folder");

  assert.equal(result.notes.length, 1);
  assert.equal(result.notes[0].bookId, "book:inbox");
});

test("clamps an over-long folder name to a notebook the model accepts", async () => {
  const harness = createHarness();
  const longName = "x".repeat(70);
  harness.files.set(`/${longName}/note.md`, "# Note");
  harness.directories.set(`/${longName}`, [entry("note.md")]);
  harness.dialogResults.push({ canceled: false, filePaths: [`/${longName}`] });

  const result = await harness.invoke("transfer:import-folder");

  assert.equal(result.notes.length, 1);
  assert.equal(result.notebooks[0].name.length, 64);
});

test("falls back to the given book when a notebook cannot be created", async () => {
  const harness = createHarness();
  harness.notebooksService.createNotebook = () => {
    throw new Error("notebook name is too long");
  };
  harness.files.set("/tree/note.md", "# Note");
  harness.directories.set("/tree", [entry("note.md")]);
  harness.dialogResults.push({ canceled: false, filePaths: ["/tree"] });

  const result = await harness.invoke("transfer:import-folder", { bookId: "book:inbox" });

  assert.equal(result.notes.length, 1);
  assert.equal(result.notes[0].bookId, "book:inbox");
  assert.deepEqual(result.notebooks, []);
  assert.deepEqual(result.skipped, []);
});

test("counts an unreadable directory as a skip and keeps importing", async () => {
  const harness = createHarness();
  harness.files.set("/tree/ok.md", "# Ok");
  harness.directories.set("/tree", [entry("ok.md"), entry("locked", { directory: true })]);
  harness.unreadable.add("/tree/locked");
  harness.dialogResults.push({ canceled: false, filePaths: ["/tree"] });

  const result = await harness.invoke("transfer:import-folder");

  assert.deepEqual(result.skipped, [{ path: "locked", reason: "could not be read" }]);
  assert.deepEqual(result.notes.map((note) => note.title), ["Ok"]);
});
