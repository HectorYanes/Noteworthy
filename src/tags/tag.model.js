const {
  DocumentValidationError,
  checkDocumentId,
  checkEnum,
  checkNumber,
  checkString,
  isPlainObject,
  requireFields,
  throwIfInvalid,
} = require("../shared/validation");

const { TAG_COLORS } = require("../shared/tag-colors");

function validateTag(doc) {
  if (!isPlainObject(doc)) {
    throw new DocumentValidationError(undefined, ["document must be an object"]);
  }

  const errors = [];
  checkDocumentId(errors, doc, "tag");
  checkString(errors, doc, "_rev");
  requireFields(errors, doc, ["_id", "name", "updatedAt", "createdAt"]);
  checkString(errors, doc, "name", { maxLength: 64 });
  checkEnum(errors, doc, "color", TAG_COLORS);
  checkNumber(errors, doc, "updatedAt");
  checkNumber(errors, doc, "createdAt");

  throwIfInvalid(doc._id, errors);
  return doc;
}

module.exports = { TAG_COLORS, validateTag };
