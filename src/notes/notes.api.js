(function (global) {
  "use strict";

  function bridge() {
    return global.noteworthy;
  }

  const api = {
    createNote(options) {
      return bridge().createNote(options);
    },
    getNote(id) {
      return bridge().getNote(id);
    },
    listNotes(options) {
      return bridge().listNotes(options);
    },
    saveNote(note) {
      return bridge().saveNote(note);
    },
    setPinned(id, pinned) {
      return bridge().setPinned(id, pinned);
    },
    setStatus(id, status) {
      return bridge().setStatus(id, status);
    },
    trashNotes(ids) {
      return bridge().trashNotes(ids);
    },
    emptyTrash() {
      return bridge().emptyTrash();
    },
    moveNotesToBook(ids, bookId) {
      return bridge().moveNotesToBook(ids, bookId);
    },
    duplicateNote(id) {
      return bridge().duplicateNote(id);
    },
    listRevisions(noteId) {
      return bridge().listRevisions(noteId);
    },
    getRevision(id) {
      return bridge().getRevision(id);
    },
    restoreRevision(id) {
      return bridge().restoreRevision(id);
    },
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyNotesApi = api;
  }
})(typeof window !== "undefined" ? window : undefined);
