const { createHash, randomUUID } = require("node:crypto");
const { openDatabase } = require("./db");

const DOCUMENT_TYPES = ["note", "book", "tag", "file"];

class RevisionConflictError extends Error {
  constructor(id, currentRev) {
    super(`Revision conflict for ${id}`);
    this.name = "RevisionConflictError";
    this.id = id;
    this.currentRev = currentRev;
  }
}

class DocumentNotFoundError extends Error {
  constructor(id) {
    super(`Document not found: ${id}`);
    this.name = "DocumentNotFoundError";
    this.id = id;
  }
}

function nextRevision(doc, previousRev) {
  const generation = previousRev
    ? Number.parseInt(previousRev.split("-")[0], 10) + 1
    : 1;
  const { _rev, ...rest } = doc;
  const digest = createHash("sha256")
    .update(JSON.stringify(rest))
    .digest("hex")
    .slice(0, 16);
  return `${generation}-${digest}`;
}

function newDocumentId(type) {
  if (!DOCUMENT_TYPES.includes(type)) {
    throw new Error(`unsupported document type: ${type}`);
  }
  return `${type}:${randomUUID()}`;
}

class DocumentStore {
  constructor({ path: databasePath = ":memory:", readOnly = false } = {}) {
    this.db = openDatabase(databasePath, { readOnly });
    this.selectDocument = this.db.prepare(
      "SELECT id, type, body, rev, deleted FROM documents WHERE id = ?",
    );
    this.selectByType = this.db.prepare(
      "SELECT body FROM documents WHERE type = ? AND deleted = 0 ORDER BY id",
    );
    this.insertDocument = this.db.prepare(
      "INSERT INTO documents (id, type, body, rev, deleted) VALUES (?, ?, ?, ?, ?)",
    );
    this.updateDocument = this.db.prepare(
      "UPDATE documents SET body = ?, rev = ?, deleted = ? WHERE id = ?",
    );
    this.insertChange = this.db.prepare(
      "INSERT INTO changes (id, rev, deleted) VALUES (?, ?, ?)",
    );
    this.selectChanges = this.db.prepare(
      "SELECT seq, id, rev, deleted FROM changes WHERE seq > ? ORDER BY seq ASC LIMIT ?",
    );
  }

  _row(id) {
    const row = this.selectDocument.get(id);
    if (!row) {
      return undefined;
    }
    return { ...row, deleted: Boolean(row.deleted) };
  }

  _write(id, type, body, rev, deleted) {
    this.db.exec("BEGIN");
    try {
      if (type === null) {
        this.updateDocument.run(body, rev, deleted ? 1 : 0, id);
      } else {
        this.insertDocument.run(id, type, body, rev, deleted ? 1 : 0);
      }
      this.insertChange.run(id, rev, deleted ? 1 : 0);
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  put(doc) {
    const id = doc._id;
    const type = id.slice(0, id.indexOf(":"));
    const existing = this._row(id);

    if (existing) {
      if (doc._rev !== existing.rev) {
        throw new RevisionConflictError(id, existing.rev);
      }
    } else if (doc._rev !== undefined) {
      throw new RevisionConflictError(id, undefined);
    }

    const stored = { ...doc, _rev: nextRevision(doc, existing?.rev) };
    this._write(id, existing ? null : type, JSON.stringify(stored), stored._rev, false);
    return stored;
  }

  get(id, { includeDeleted = false } = {}) {
    const row = this._row(id);
    if (!row || (row.deleted && !includeDeleted)) {
      return undefined;
    }
    return JSON.parse(row.body);
  }

  remove(id, { rev } = {}) {
    const row = this._row(id);
    if (!row || row.deleted) {
      throw new DocumentNotFoundError(id);
    }
    if (rev !== undefined && rev !== row.rev) {
      throw new RevisionConflictError(id, row.rev);
    }
    const doc = JSON.parse(row.body);
    const tombstone = { ...doc, _deleted: true };
    const nextRev = nextRevision(tombstone, row.rev);
    const stored = { ...tombstone, _rev: nextRev };
    this._write(id, null, JSON.stringify(stored), nextRev, true);
    return stored;
  }

  all(type) {
    if (!DOCUMENT_TYPES.includes(type)) {
      throw new Error(`unsupported document type: ${type}`);
    }
    return this.selectByType.all(type).map((row) => JSON.parse(row.body));
  }

  changes({ since = 0, limit } = {}) {
    const rows = this.selectChanges.all(since, limit ?? -1);
    const results = rows.map((row) => ({
      seq: row.seq,
      id: row.id,
      changes: [{ rev: row.rev }],
      ...(row.deleted ? { deleted: true } : {}),
    }));
    return {
      results,
      last_seq: results.length > 0 ? results[results.length - 1].seq : since,
    };
  }

  close() {
    this.db.close();
  }
}

module.exports = {
  DocumentStore,
  DocumentNotFoundError,
  RevisionConflictError,
  DOCUMENT_TYPES,
  newDocumentId,
};
