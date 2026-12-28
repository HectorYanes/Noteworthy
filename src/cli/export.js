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

/** A base64 payload Node can decode without guessing at the input. */
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

const STAGING_PREFIX = ".noteworthy-export-";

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
 * A base64 payload Node can decode. Wrapped payloads are accepted: line breaks
 * inside base64 are legal in transport, and refusing them would reject notes
 * this app exported and re-imported. Everything else is refused rather than
 * decoded leniently, because a silently wrong image is worse than a report.
 */
function base64Payload(data) {
  const compact = data.replace(/\s+/g, "");
  return compact.length % 4 === 0 && BASE64.test(compact) ? compact : null;
}

/**
 * Remove one path this run wrote. Cleanup is best effort: the original error
 * is what the caller must see, not a cleanup error on top of it.
 */
function discard(target) {
  try {
    fs.rmSync(target, { recursive: true, force: true });
  } catch {}
}

/**
 * Put a target this run replaced back the way it was, from its staged copy.
 * Best effort for the same reason `discard` is: the caller must see the error
 * that caused the rollback, not a second one on top of it.
 */
function restore(backup, target) {
  try {
    fs.renameSync(backup, target);
  } catch {}
}

/**
 * Write a note as markdown plus its images, rewriting the references so the
 * result opens in any editor.
 *
 * Every target path is resolved before anything is written: the markdown
 * `<title>.md` and each `res/<file>`. An existing target refuses the whole
 * export unless `force` is set, and the refusal is a runtime error rather than
 * a usage error. A reference that cannot become a file is reported in
 * `incomplete` (one `{ reference, reason }` per reference) and left in the
 * markdown untouched, so the caller can still exit non-zero after the write.
 *
 * The content is staged in a temporary directory inside `out` and moved into
 * place, so a failure removes everything this run created and leaves a
 * pre-existing `out` directory, with any files it already held, in place. A
 * pre-existing target that the moves replace is copied into the staging
 * directory first and put back when the run fails: a rollback that only knew
 * paths to remove could not undo what `rename` had already overwritten.
 *
 * Returns the markdown path, the image names written and the incomplete
 * references (empty on a complete export).
 */
function exportNote({ note, out, store, force = false }) {
  const images = new Map();
  const incomplete = [];

  const body = String(note.body ?? "").replace(IMAGE_REFERENCE, (reference) => {
    const fileId = fileIdFromUrl(reference);
    if (!fileId) {
      incomplete.push({ reference, reason: "invalid file reference" });
      return reference;
    }
    // The body is authoritative for attachment resolution (issue #45): notes
    // are trusted local content, so any stored file id is resolved without an
    // ownership or `publicIn` check against this note.
    const image = store.get(fileId);
    if (!image) {
      incomplete.push({ reference, reason: "no file record" });
      return reference;
    }
    const data = image._attachments?.index?.data;
    if (typeof data !== "string") {
      incomplete.push({ reference, reason: "no image data" });
      return reference;
    }
    const payload = base64Payload(data);
    if (!payload) {
      incomplete.push({ reference, reason: "not valid base64" });
      return reference;
    }
    const name = `${fileId.slice("file:".length)}.${extensionFor(image.contentType)}`;
    images.set(name, payload);
    return `res/${name}`;
  });

  if (fs.existsSync(out) && !fs.statSync(out).isDirectory()) {
    throw new Error(`--out is not a directory: ${out}`);
  }

  const markdownPath = path.join(out, `${slugFor(note.title)}.md`);
  const resPath = path.join(out, "res");
  const imagePaths = Array.from(images.keys(), (name) => path.join(resPath, name));

  if (!force) {
    const existing = [markdownPath, ...imagePaths].filter((target) => fs.existsSync(target));
    if (existing.length > 0) {
      throw new Error(
        [
          "refusing to overwrite existing paths (use --force):",
          ...existing.map((target) => `  ${target}`),
        ].join("\n"),
      );
    }
  }

  const outExisted = fs.existsSync(out);
  const resExisted = images.size > 0 && fs.existsSync(resPath);
  fs.mkdirSync(out, { recursive: true });

  let staging;
  try {
    staging = fs.mkdtempSync(path.join(out, STAGING_PREFIX));
  } catch (error) {
    if (!outExisted) {
      discard(out);
    }
    throw error;
  }

  const moved = [];
  const backups = [];
  try {
    fs.writeFileSync(path.join(staging, "note.md"), body);
    if (images.size > 0) {
      fs.mkdirSync(path.join(staging, "res"));
      for (const [name, data] of images) {
        fs.writeFileSync(path.join(staging, "res", name), Buffer.from(data, "base64"));
      }
      fs.mkdirSync(resPath, { recursive: true });
    }

    // A rename replaces its target, so every existing file target is copied
    // into the staging directory before the moves. Copying rather than moving
    // keeps a blocking directory in place, and leaves the previous export
    // untouched until the replacement actually lands.
    for (const target of [...imagePaths, markdownPath]) {
      if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
        continue;
      }
      const backup = path.join(staging, "backup", `${backups.length}-${path.basename(target)}`);
      fs.mkdirSync(path.dirname(backup), { recursive: true });
      fs.copyFileSync(target, backup);
      backups.push({ target, backup });
    }

    for (const name of images.keys()) {
      const target = path.join(resPath, name);
      fs.renameSync(path.join(staging, "res", name), target);
      moved.push(target);
    }
    fs.renameSync(path.join(staging, "note.md"), markdownPath);
    moved.push(markdownPath);
  } catch (error) {
    const replaced = new Set(moved);
    for (const target of moved.reverse()) {
      discard(target);
    }
    for (const { target, backup } of backups) {
      if (replaced.has(target)) {
        restore(backup, target);
      }
    }
    if (images.size > 0 && !resExisted) {
      discard(resPath);
    }
    if (!outExisted) {
      discard(out);
    }
    throw error;
  } finally {
    discard(staging);
  }

  return { path: markdownPath, images: Array.from(images.keys()), incomplete };
}

module.exports = { IMAGE_REFERENCE, exportNote, extensionFor, slugFor };
