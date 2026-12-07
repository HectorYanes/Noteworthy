const {
  DocumentValidationError,
  checkBoolean,
  checkDocumentId,
  checkEnum,
  checkNumber,
  checkString,
  checkStringArray,
  isPlainObject,
  requireFields,
  throwIfInvalid,
} = require("../shared/validation");

const NOTE_STATUSES = ["none", "active", "onHold", "completed", "dropped"];
const NOTE_SHARES = ["private", "public"];
const NOTE_DOCTYPES = ["markdown"];
const TRASH_BOOK_ID = "trash";
const TEMPLATE_BOOK_ID = "template";
const BOOK_ID_PATTERN = "^(book:|trash$|template$)";
const MAX_BODY_LENGTH = 1_048_576;

function validateNote(doc) {
  if (!isPlainObject(doc)) {
    throw new DocumentValidationError(undefined, ["document must be an object"]);
  }

  const errors = [];
  checkDocumentId(errors, doc, "note");
  checkString(errors, doc, "_rev");
  requireFields(errors, doc, [
    "_id",
    "bookId",
    "title",
    "doctype",
    "body",
    "updatedAt",
    "createdAt",
    "timestamp",
  ]);
  checkString(errors, doc, "bookId", {
    minLength: 5,
    maxLength: 128,
    pattern: BOOK_ID_PATTERN,
  });
  checkString(errors, doc, "title", { maxLength: 256 });
  checkEnum(errors, doc, "doctype", NOTE_DOCTYPES);
  checkString(errors, doc, "body", { maxLength: MAX_BODY_LENGTH });
  checkNumber(errors, doc, "updatedAt");
  checkNumber(errors, doc, "createdAt");
  checkNumber(errors, doc, "timestamp");
  checkNumber(errors, doc, "numOfTasks");
  checkNumber(errors, doc, "numOfCheckedTasks");
  checkStringArray(errors, doc, "tags");
  checkEnum(errors, doc, "status", NOTE_STATUSES);
  checkEnum(errors, doc, "share", NOTE_SHARES);
  checkBoolean(errors, doc, "pinned");
  checkString(errors, doc, "sourceTemplateId", { pattern: "^note:" });
  checkString(errors, doc, "migratedBy", { maxLength: 128 });
  checkStringArray(errors, doc, "_conflicts");

  throwIfInvalid(doc._id, errors);
  return doc;
}

module.exports = {
  BOOK_ID_PATTERN,
  MAX_BODY_LENGTH,
  NOTE_DOCTYPES,
  NOTE_SHARES,
  NOTE_STATUSES,
  TEMPLATE_BOOK_ID,
  TRASH_BOOK_ID,
  validateNote,
};
