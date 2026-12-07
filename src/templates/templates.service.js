const { createEngine, renderTemplate } = require("./template.render");

const TEMPLATE_BOOK_ID = "template";
const TRASH_BOOK_ID = "trash";

class TemplatesService {
  constructor({
    notesService,
    tagsService,
    notebooksService,
    uuid = () => globalThis.crypto.randomUUID(),
  } = {}) {
    this.notesService = notesService;
    this.tagsService = tagsService;
    this.notebooksService = notebooksService;
    this.engine = createEngine({ uuid });
  }

  ensureTags(names) {
    return names.map((name) => this.tagsService.ensureTag(name)._id);
  }

  resolveBookId(name) {
    return this.notebooksService.resolveBookId(name);
  }

  async render(template) {
    return renderTemplate(template, {
      engine: this.engine,
      ensureTags: (names) => this.ensureTags(names),
      resolveBookId: (name) => this.resolveBookId(name),
    });
  }

  async createNoteFromTemplate(templateId) {
    const template = this.notesService.getNote(templateId);
    if (template.bookId !== TEMPLATE_BOOK_ID) {
      throw new Error(`Not a template: ${templateId}`);
    }

    const rendered = await this.render(template);
    return this.notesService.createNote({
      bookId: rendered.bookId ?? this.notebooksService.defaultBookId(),
      title: rendered.title,
      body: rendered.body,
      tags: rendered.tags,
      status: rendered.status,
      sourceTemplateId: template._id,
    });
  }

  async applyTemplate(noteId, templateId) {
    const note = this.notesService.getNote(noteId);
    if (note.bookId === TEMPLATE_BOOK_ID) {
      throw new Error("Cannot apply a template to a template note");
    }
    if (note.bookId === TRASH_BOOK_ID) {
      throw new Error("Cannot apply a template to a trashed note");
    }
    if (String(note.body ?? "") !== "") {
      throw new Error("Template can only be applied to an empty note");
    }

    const template = this.notesService.getNote(templateId);
    if (template.bookId !== TEMPLATE_BOOK_ID) {
      throw new Error(`Not a template: ${templateId}`);
    }

    const rendered = await this.render(template);
    const merged = {
      ...note,
      title: note.title || rendered.title,
      body: rendered.body,
      tags: Array.from(new Set([...(note.tags ?? []), ...rendered.tags])),
      status: note.status === "none" ? rendered.status : note.status,
      sourceTemplateId: template._id,
    };
    if (rendered.bookId) {
      merged.bookId = rendered.bookId;
    }
    return this.notesService.saveNote(merged);
  }
}

module.exports = { TemplatesService };
