const { isNotebookIcon } = require("./notebook.icon");

const INBOX_BOOK_ID = "book:inbox";
const MAX_NAME_LENGTH = 64;

class NotebooksService {
  constructor({ notebooks, notesService, now = Date.now } = {}) {
    this.notebooks = notebooks;
    this.notesService = notesService;
    this.now = now;
  }

  ensureDefaultNotebook() {
    const existing = this.notebooks.get(INBOX_BOOK_ID);
    if (existing) {
      return existing;
    }
    const now = this.now();
    return this.notebooks.put({
      _id: INBOX_BOOK_ID,
      name: "Inbox",
      updatedAt: now,
      createdAt: now,
    });
  }

  listNotebooks() {
    return this.notebooks
      .all()
      .sort(
        (left, right) =>
          (left.order ?? 0) - (right.order ?? 0) || left.name.localeCompare(right.name),
      );
  }

  defaultBookId() {
    const inbox = this.notebooks.get(INBOX_BOOK_ID);
    return inbox ? inbox._id : this.ensureDefaultNotebook()._id;
  }

  resolveBookId(name) {
    if (!name) {
      return this.defaultBookId();
    }
    const book = this.notebooks.all().find((item) => item.name === String(name));
    return book ? book._id : this.defaultBookId();
  }

  createNotebook({ name, parentBookId = null, icon } = {}) {
    const trimmed = this.#validateName(name);
    this.#assertUniqueName(trimmed);
    const parent = this.#validatedParent(parentBookId);
    const now = this.now();
    const siblings = this.notebooks
      .all()
      .filter((book) => (book.parentBookId ?? null) === parent);
    const order = (siblings.length > 0 ? Math.max(...siblings.map((book) => book.order ?? 0)) : 0) + 1;

    const doc = {
      _id: this.notebooks.newId(),
      name: trimmed,
      parentBookId: parent,
      order,
      updatedAt: now,
      createdAt: now,
    };
    if (icon !== undefined && icon !== null) {
      doc.icon = this.#validatedIcon(icon);
    }
    return this.notebooks.put(doc);
  }

  updateNotebook(id, changes = {}) {
    const current = this.#notebook(id);
    const next = { ...current };

    if (changes.name !== undefined) {
      const trimmed = this.#validateName(changes.name);
      this.#assertUniqueName(trimmed, id);
      next.name = trimmed;
    }
    if (changes.parentBookId !== undefined) {
      next.parentBookId = this.#validatedParent(changes.parentBookId, id);
    }
    if (changes.icon !== undefined) {
      if (changes.icon === null) {
        delete next.icon;
      } else {
        next.icon = this.#validatedIcon(changes.icon);
      }
    }

    return this.notebooks.put({ ...next, updatedAt: this.now() });
  }

  deleteNotebook(id) {
    const book = this.#notebook(id);
    if (id === INBOX_BOOK_ID) {
      throw new Error("Cannot delete the Inbox notebook");
    }

    const inboxId = this.defaultBookId();
    const noteIds = (this.notesService?.listNotes({ bookId: id }) ?? []).map((note) => note._id);
    if (noteIds.length > 0) {
      this.notesService.moveNotesToBook(noteIds, inboxId);
    }

    const parentBookId = book.parentBookId ?? null;
    const children = this.notebooks.all().filter((child) => child.parentBookId === id);
    for (const child of children) {
      this.notebooks.put({ ...child, parentBookId, updatedAt: this.now() });
    }

    this.notebooks.remove(id);
    return { movedNotes: noteIds.length, movedNotebooks: children.length };
  }

  #notebook(id) {
    const book = this.notebooks.get(id);
    if (!book) {
      throw new Error(`Notebook not found: ${id}`);
    }
    return book;
  }

  #validateName(name) {
    const trimmed = String(name ?? "").trim();
    if (trimmed === "") {
      throw new Error("notebook name is required");
    }
    if (trimmed.length > MAX_NAME_LENGTH) {
      throw new Error("notebook name is too long");
    }
    return trimmed;
  }

  #assertUniqueName(name, exceptId) {
    const key = name.toLowerCase();
    const clash = this.notebooks
      .all()
      .find((book) => book._id !== exceptId && String(book.name).toLowerCase() === key);
    if (clash) {
      throw new Error(`Notebook name already exists: ${name}`);
    }
  }

  #validatedParent(parentBookId, currentId) {
    if (parentBookId === null || parentBookId === undefined) {
      return null;
    }
    if (currentId && parentBookId === currentId) {
      throw new Error("A notebook cannot be its own parent");
    }
    if (!this.notebooks.get(parentBookId)) {
      throw new Error(`Notebook not found: ${parentBookId}`);
    }

    let cursor = parentBookId;
    const seen = new Set();
    while (cursor) {
      if (currentId && cursor === currentId) {
        throw new Error("A notebook cannot be moved inside itself");
      }
      if (seen.has(cursor)) {
        break;
      }
      seen.add(cursor);
      cursor = this.notebooks.get(cursor)?.parentBookId ?? null;
    }

    return parentBookId;
  }

  #validatedIcon(icon) {
    if (!isNotebookIcon(icon)) {
      throw new Error("invalid notebook icon");
    }
    return { type: "inline", svg: icon.svg };
  }
}

module.exports = { INBOX_BOOK_ID, MAX_NAME_LENGTH, NotebooksService };
