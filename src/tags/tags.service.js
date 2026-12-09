class TagsService {
  constructor({ notes, tags, now = Date.now } = {}) {
    this.notes = notes;
    this.tags = tags;
    this.now = now;
  }

  listTags() {
    return this.tags
      .all()
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  addTag(noteId, name) {
    const note = this.#note(noteId);
    const tag = this.ensureTag(name);

    if (note.tags.includes(tag._id)) {
      return note;
    }
    return this.#save(note, { tags: [...note.tags, tag._id] });
  }

  ensureTag(name) {
    const trimmed = String(name ?? "").trim();
    if (!trimmed) {
      throw new Error("tag name is required");
    }

    const existing = this.tags.all().find((candidate) => candidate.name === trimmed);
    if (existing) {
      return existing;
    }

    const now = this.now();
    return this.tags.put({
      _id: this.tags.newId(),
      name: trimmed,
      color: "default",
      updatedAt: now,
      createdAt: now,
    });
  }

  // The repository validates the colour against the palette, so an unknown
  // value fails before anything is written.
  setColor(tagId, color) {
    const tag = this.tags.get(tagId);
    if (!tag) {
      throw new Error(`Tag not found: ${tagId}`);
    }
    return this.tags.put({ ...tag, color, updatedAt: this.now() });
  }

  removeTag(noteId, tagId) {
    const note = this.#note(noteId);
    return this.#save(note, { tags: note.tags.filter((id) => id !== tagId) });
  }

  #note(id) {
    const note = this.notes.get(id);
    if (!note) {
      throw new Error(`Note not found: ${id}`);
    }
    return note;
  }

  #save(note, changes) {
    const now = this.now();
    return this.notes.put({ ...note, ...changes, updatedAt: now, timestamp: now });
  }
}

module.exports = { TagsService };
