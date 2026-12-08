const { IMAGE_TYPES, MAX_FILE_LENGTH } = require("./file.model");
const { FILE_ID_PATTERN, fileUrl } = require("./file-url");

const MAX_FILE_MESSAGE = `image exceeds ${MAX_FILE_LENGTH} bytes`;

function base64ByteLength(data) {
  const value = String(data ?? "").replace(/\s+/g, "");
  if (value === "") {
    return 0;
  }
  const padding = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;
  return Math.floor((value.length * 3) / 4) - padding;
}

class FilesService {
  constructor({ files, now = () => Date.now() }) {
    this.files = files;
    this.now = now;
  }

  saveImage({ name, contentType, data }) {
    if (!IMAGE_TYPES.includes(contentType)) {
      throw new Error(`unsupported image type: ${contentType}`);
    }
    const base64 = typeof data === "string" ? data.trim() : "";
    if (base64 === "") {
      throw new Error("image data is empty");
    }
    const contentLength = base64ByteLength(base64);
    if (contentLength > MAX_FILE_LENGTH) {
      throw new Error(MAX_FILE_MESSAGE);
    }

    const id = this.files.newId();
    this.files.put({
      _id: id,
      name,
      createdAt: this.now(),
      contentType,
      contentLength,
      publicIn: [],
      _attachments: { index: { content_type: contentType, data: base64 } },
    });

    return { id, url: fileUrl(id), contentType, contentLength };
  }

  readImage(id) {
    if (typeof id !== "string" || !FILE_ID_PATTERN.test(id)) {
      return null;
    }
    const doc = this.files.get(id);
    if (!doc || !IMAGE_TYPES.includes(doc.contentType)) {
      return null;
    }
    const index = doc._attachments && doc._attachments.index;
    if (!index || typeof index.data !== "string") {
      return null;
    }
    return { id: doc._id, name: doc.name, contentType: doc.contentType, data: index.data };
  }
}

module.exports = { MAX_FILE_MESSAGE, FilesService, base64ByteLength };
