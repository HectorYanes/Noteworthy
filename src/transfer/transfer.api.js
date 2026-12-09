(function (global) {
  "use strict";

  function bridge() {
    return global.noteworthy;
  }

  const api = {
    exportHtml(noteId) {
      return bridge().exportHtml(noteId);
    },
    exportMarkdown(noteId) {
      return bridge().exportMarkdown(noteId);
    },
    exportPdf(noteId) {
      return bridge().exportPdf(noteId);
    },
    importFolder(options) {
      return bridge().importFolder(options);
    },
    importHtml(options) {
      return bridge().importHtml(options);
    },
    importMarkdown(options) {
      return bridge().importMarkdown(options);
    },
    printNote(noteId) {
      return bridge().printNote(noteId);
    },
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyTransferApi = api;
  }
})(typeof window !== "undefined" ? window : undefined);
