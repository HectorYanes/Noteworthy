const { TRASH_BOOK_ID } = require("./note.model");
const { sameContent } = require("./note-revisions.service");

class NotesService {
  constructor({ notes, revisions, now = Date.now } = {}) {
    this.notes = notes;
    this.revisions = revisions;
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

  /**
   * Write a note and snapshot the state it replaces.
   * @param {*} note
   * @param {{ forceSnapshot?: boolean }} [options]
   */
  saveNote(note, { forceSnapshot = false } = {}) {
    const now = this.now();
    const previous = note?._id ? this.notes.get(note._id) : undefined;
    const stored = this.notes.put({
      ...note,
      updatedAt: now,
      timestamp: now,
    });
    if (previous && this.revisions) {
      if (forceSnapshot) {
        this.revisions.recordForced(previous);
      } else {
        this.revisions.record(previous, note);
      }
    }
    return stored;
  }

  /**
   * Write a stored snapshot back onto its note, keeping the state it replaces.
   * @param {string} revisionId
   */
  restoreRevision(revisionId) {
    if (!this.revisions) {
      throw new Error(`Revision not found: ${revisionId}`);
    }
    const revision = this.revisions.get(revisionId);
    const current = this.getNote(revision.noteId);
    if (sameContent(current, revision)) {
      return current;
    }
    return this.saveNote(
      {
        ...current,
        title: revision.title,
        body: revision.body,
        status: revision.status,
        tags: [...revision.tags],
      },
      { forceSnapshot: true },
    );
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
