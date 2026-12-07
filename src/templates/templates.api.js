(function (global) {
  "use strict";

  function bridge() {
    return global.noteworthy;
  }

  const api = {
    createNoteFromTemplate(templateId) {
      return bridge().createNoteFromTemplate(templateId);
    },
    applyTemplate(noteId, templateId) {
      return bridge().applyTemplate(noteId, templateId);
    },
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyTemplatesApi = api;
  }
})(typeof window !== "undefined" ? window : undefined);
