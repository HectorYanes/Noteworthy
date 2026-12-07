const assert = require("node:assert/strict");
const test = require("node:test");

const { createWiredService } = require("../support/service");

function createService() {
  const wired = createWiredService({ now: () => 1_000 });
  wired.notebooksService.ensureDefaultNotebook();
  return wired;
}

function templateBody({ title = "Weekly", notebook = "", status = "" } = {}) {
  const lines = ["---", `title: ${title}`];
  if (notebook) {
    lines.push(`notebook: ${notebook}`);
  }
  if (status) {
    lines.push(`status: ${status}`);
  }
  lines.push("tags: [work]", "---", "Body for {% uuid %}");
  return lines.join("\n");
}

test("creates a note from a template with rendered metadata", async () => {
  const { service, notebooksService, tagsService, templatesService } = createService();
  notebooksService.ensureDefaultNotebook();
  const journal = notebooksService.listNotebooks()[0];
  const template = service.createNote({
    bookId: "template",
    title: "Weekly",
    body: templateBody({ title: "Weekly Review", notebook: journal.name, status: "active" }),
  });

  const note = await templatesService.createNoteFromTemplate(template._id);

  assert.equal(note.bookId, journal._id);
  assert.equal(note.title, "Weekly Review");
  assert.equal(note.status, "active");
  assert.equal(note.sourceTemplateId, template._id);
  assert.match(note.body, /^Body for [0-9a-f-]{36}$/);
  const tags = tagsService.listTags();
  assert.deepEqual(tags.map((tag) => tag.name), ["work"]);
  assert.deepEqual(note.tags, [tags[0]._id]);
});

test("creates a note in the default notebook when the template names none", async () => {
  const { service, notebooksService, templatesService } = createService();
  const inbox = notebooksService.ensureDefaultNotebook();
  const template = service.createNote({
    bookId: "template",
    title: "Simple",
    body: "Just text",
  });

  const note = await templatesService.createNoteFromTemplate(template._id);

  assert.equal(note.bookId, inbox._id);
  assert.equal(note.title, "");
  assert.equal(note.body, "Just text");
  assert.equal(note.status, "none");
});

test("applies a template to an empty note merging title, tags, and status", async () => {
  const { service, tagsService, templatesService } = createService();
  const existing = tagsService.addTag(
    service.createNote({ bookId: "book:inbox", title: "" })._id,
    "home",
  );
  const note = service.getNote(existing._id);
  const template = service.createNote({
    bookId: "template",
    title: "Template",
    body: ["---", "title: Rendered Title", "tags: [work]", "status: completed", "---", "Hello"].join(
      "\n",
    ),
  });

  const applied = await templatesService.applyTemplate(note._id, template._id);

  assert.equal(applied.title, "Rendered Title");
  assert.equal(applied.body, "Hello");
  assert.equal(applied.status, "completed");
  assert.equal(applied.sourceTemplateId, template._id);
  const names = applied.tags.map((id) => tagsService.listTags().find((tag) => tag._id === id).name);
  assert.deepEqual(names.sort(), ["home", "work"]);
});

test("keeps the current title and status when applying", async () => {
  const { service, templatesService } = createService();
  const note = service.createNote({ bookId: "book:inbox", title: "Mine", body: "" });
  service.setStatus(note._id, "onHold");
  const template = service.createNote({
    bookId: "template",
    title: "Template",
    body: ["---", "title: Rendered", "status: completed", "---", "Body"].join("\n"),
  });

  const applied = await templatesService.applyTemplate(note._id, template._id);

  assert.equal(applied.title, "Mine");
  assert.equal(applied.status, "onHold");
});

test("refuses to apply a template to a template, a trashed note, or a non-empty note", async () => {
  const { service, templatesService } = createService();
  const template = service.createNote({ bookId: "template", title: "Template", body: "Body" });
  const otherTemplate = service.createNote({ bookId: "template", title: "Other", body: "Body" });
  const filled = service.createNote({ bookId: "book:inbox", title: "Filled", body: "Text" });
  const trashed = service.createNote({ bookId: "book:inbox", title: "Gone" });
  service.trashNotes([trashed._id]);

  await assert.rejects(
    templatesService.applyTemplate(otherTemplate._id, template._id),
    /template note/,
  );
  await assert.rejects(templatesService.applyTemplate(trashed._id, template._id), /trashed/);
  await assert.rejects(templatesService.applyTemplate(filled._id, template._id), /empty note/);
});
