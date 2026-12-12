const fs = require("node:fs");
const path = require("node:path");

const { fileIdFromUrl } = require("../files/file-url");

const EXTENSIONS = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/svg+xml": "svg",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heif",
};

/**
 * A `noteworthy-file:` reference as a body carries it. The id itself is
 * validated by `fileIdFromUrl`, so the URL contract has a single owner.
 */
const IMAGE_REFERENCE = /noteworthy-file:\/\/\/file:[0-9a-zA-Z-]+/g;

function extensionFor(contentType) {
  return EXTENSIONS[contentType] ?? "bin";
}

/** A file name that is safe on every platform and still readable. */
function slugFor(title) {
  const cleaned = String(title ?? "")
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned === "" ? "untitled" : cleaned;
}

/**
 * Write a note as markdown plus its images, rewriting the references so the
 * result opens in any editor. Returns the markdown path and the images written.
 */
function exportNote({ note, out, store }) {
  const images = new Map();

  const body = String(note.body ?? "").replace(IMAGE_REFERENCE, (match) => {
    const fileId = fileIdFromUrl(match);
    if (!fileId) {
      return match;
    }
    const image = store.get(fileId);
    if (!image) {
      return match;
    }
    const data = image._attachments?.index?.data;
    if (typeof data !== "string") {
      return match;
    }
    const name = `${fileId.slice("file:".length)}.${extensionFor(image.contentType)}`;
    images.set(name, data);
    return `res/${name}`;
  });

  fs.mkdirSync(out, { recursive: true });
  if (images.size > 0) {
    fs.mkdirSync(path.join(out, "res"), { recursive: true });
    for (const [name, data] of images) {
      fs.writeFileSync(path.join(out, "res", name), Buffer.from(data, "base64"));
    }
  }

  const file = path.join(out, `${slugFor(note.title)}.md`);
  fs.writeFileSync(file, body);
  return { path: file, images: Array.from(images.keys()) };
}

module.exports = { IMAGE_REFERENCE, exportNote, extensionFor, slugFor };
