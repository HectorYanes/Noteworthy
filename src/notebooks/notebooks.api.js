(function (global) {
  "use strict";

  function bridge() {
    return global.noteworthy;
  }

  const api = {
    listNotebooks() {
      return bridge().listNotebooks();
    },
    createNotebook(options) {
      return bridge().createNotebook(options);
    },
    updateNotebook(id, changes) {
      return bridge().updateNotebook(id, changes);
    },
    deleteNotebook(id) {
      return bridge().deleteNotebook(id);
    },
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyNotebooksApi = api;
  }
})(typeof window !== "undefined" ? window : undefined);
