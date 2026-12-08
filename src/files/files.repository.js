const { newDocumentId } = require("../shared/document-store");
const { validateFile } = require("./file.model");

class FilesRepository {
  constructor({ store }) {
    this.store = store;
  }

  newId() {
    return newDocumentId("file");
  }

  put(doc) {
    validateFile(doc);
    return this.store.put(doc);
  }

  get(id) {
    return this.store.get(id);
  }

  remove(id, options) {
    return this.store.remove(id, options);
  }
}

module.exports = { FilesRepository };
