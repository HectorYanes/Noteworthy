const { DocumentStore } = require("../../src/shared/document-store");
const { NotesService } = require("../../src/notes/notes.service");
const { NotebooksService } = require("../../src/notebooks/notebooks.service");
const { TagsService } = require("../../src/tags/tags.service");
const { TemplatesService } = require("../../src/templates/templates.service");
const { NotesRepository } = require("../../src/notes/notes.repository");
const { NotebooksRepository } = require("../../src/notebooks/notebooks.repository");
const { TagsRepository } = require("../../src/tags/tags.repository");
const { NoteRevisionsRepository } = require("../../src/notes/note-revisions.repository");
const { NoteRevisionsService } = require("../../src/notes/note-revisions.service");

function createWiredService({ store = new DocumentStore(), now = () => 1_000 } = {}) {
  const notes = new NotesRepository({ store });
  const notebooks = new NotebooksRepository({ store });
  const tags = new TagsRepository({ store });
  const revisions = new NoteRevisionsRepository({ store });
  const revisionsService = new NoteRevisionsService({ revisions, now });
  const service = new NotesService({ notes, revisions: revisionsService, now });
  const notebooksService = new NotebooksService({ notebooks, notesService: service, now });
  const tagsService = new TagsService({ notes, tags, now });
  const templatesService = new TemplatesService({
    notesService: service,
    tagsService,
    notebooksService,
  });
  return { store, service, notebooksService, tagsService, templatesService, revisionsService };
}

module.exports = { createWiredService };
