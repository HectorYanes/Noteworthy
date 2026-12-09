(function (global) {
  "use strict";

  function bridge() {
    return global.noteworthy;
  }

  const api = {
    addTag(noteId, name) {
      return bridge().addTag(noteId, name);
    },
    listTags() {
      return bridge().listTags();
    },
    removeTag(noteId, tagId) {
      return bridge().removeTag(noteId, tagId);
    },
    setTagColor(tagId, color) {
      return bridge().setTagColor(tagId, color);
    },
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyTagsApi = api;
  }
})(typeof window !== "undefined" ? window : undefined);
