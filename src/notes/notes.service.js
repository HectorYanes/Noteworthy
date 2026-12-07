const { TRASH_BOOK_ID } = require("./note.model");

class NotesService {
  constructor({ notes, now = Date.now } = {}) {
    this.notes = notes;
    this.now = now;
  }

  listNotes({ bookId } = {}) {
    return this.notes
      .all()
      .filter((note) => !bookId || note.bookId === bookId)
      .sort(
        (left, right) =>
          Number(right.pinned ?? false) - Number(left.pinned ?? false) ||
          right.updatedAt - left.updatedAt,
      );
  }

  getNote(id) {
    const note = this.notes.get(id);
    if (!note) {
      throw new Error(`Note not found: ${id}`);
    }
    return note;
  }

  createNote({
    bookId = "book:inbox",
    title = "Untitled",
    body = "",
    tags = [],
    status = "none",
    sourceTemplateId,
  } = {}) {
    const now = this.now();
    return this.notes.put({
      _id: this.notes.newId(),
      bookId,
      title,
      doctype: "markdown",
      body,
      updatedAt: now,
      createdAt: now,
      timestamp: now,
      tags,
      pinned: false,
      status,
      share: "private",
      ...(sourceTemplateId ? { sourceTemplateId } : {}),
    });
  }

  saveNote(note) {
    const now = this.now();
    return this.notes.put({
      ...note,
      updatedAt: now,
      timestamp: now,
    });
  }

  setPinned(id, pinned) {
    return this.saveNote({ ...this.getNote(id), pinned: Boolean(pinned) });
  }

  setStatus(id, status) {
    return this.saveNote({ ...this.getNote(id), status });
  }

  trashNotes(ids = []) {
    const trashed = [];
    for (const id of ids) {
      const note = this.getNote(id);
      if (note.bookId === TRASH_BOOK_ID) {
        this.notes.remove(id);
      } else {
        trashed.push(this.saveNote({ ...note, bookId: TRASH_BOOK_ID }));
      }
    }
    return trashed;
  }

  emptyTrash() {
    const trashedIds = this.notes
      .all()
      .filter((note) => note.bookId === TRASH_BOOK_ID)
      .map((note) => note._id);
    for (const id of trashedIds) {
      this.notes.remove(id);
    }
    return trashedIds.length;
  }

  moveNotesToBook(ids = [], bookId) {
    return ids.map((id) => this.saveNote({ ...this.getNote(id), bookId }));
  }

  duplicateNote(id) {
    const note = this.getNote(id);
    if (note.bookId === TRASH_BOOK_ID) {
      throw new Error("Cannot duplicate a trashed note");
    }

    const now = this.now();
    const title = String(note.title ?? "").trim();
    return this.notes.put({
      _id: this.notes.newId(),
      bookId: note.bookId,
      title: title === "" ? "Untitled (copy)" : `${title} (copy)`,
      doctype: note.doctype ?? "markdown",
      body: note.body ?? "",
      updatedAt: now,
      createdAt: now,
      timestamp: now,
      tags: [...(note.tags ?? [])],
      pinned: false,
      status: note.status ?? "none",
      share: note.share ?? "private",
      ...(note.sourceTemplateId ? { sourceTemplateId: note.sourceTemplateId } : {}),
    });
  }
}

module.exports = { NotesService };
