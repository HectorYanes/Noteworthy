// @ts-check
const { randomUUID } = require("node:crypto");

/**
 * A stored snapshot of one note.
 * @typedef {object} NoteRevision
 * @property {string} id
 * @property {string} noteId
 * @property {string} title
 * @property {string} body
 * @property {string} status
 * @property {string[]} tags
 * @property {number} createdAt
 */

/**
 * A snapshot reduced to what the history list shows.
 * @typedef {object} NoteRevisionSummary
 * @property {string} id
 * @property {string} noteId
 * @property {string} title
 * @property {string} excerpt
 * @property {number} createdAt
 */

/**
 * The slice of the document store this repository needs.
 * @typedef {{ db: any }} StoreLike
 */

const SELECT_COLUMNS = "id, note_id, title, body, status, tags, created_at";

class NoteRevisionsRepository {
  /**
   * @param {{ store: StoreLike }} options
   */
  constructor({ store }) {
    this.db = store.db;
    this.insertRow = this.db.prepare(
      `INSERT INTO note_revisions (${SELECT_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    this.selectOne = this.db.prepare(`SELECT ${SELECT_COLUMNS} FROM note_revisions WHERE id = ?`);
    this.selectForNote = this.db.prepare(
      `SELECT ${SELECT_COLUMNS} FROM note_revisions
       WHERE note_id = ? ORDER BY created_at DESC, rowid DESC`,
    );
    this.countForNote = this.db.prepare(
      "SELECT COUNT(*) AS total FROM note_revisions WHERE note_id = ?",
    );
    this.deleteBeyond = this.db.prepare(
      `DELETE FROM note_revisions WHERE note_id = ? AND id NOT IN (
         SELECT id FROM note_revisions WHERE note_id = ?
         ORDER BY created_at DESC, rowid DESC LIMIT ?
       )`,
    );
  }

  /**
   * @param {string} noteId
   * @returns {NoteRevision | undefined}
   */
  newest(noteId) {
    return this.list(noteId)[0];
  }

  /**
   * @param {string} noteId
   * @returns {NoteRevision[]} Newest first.
   */
  list(noteId) {
    return this.selectForNote.all(noteId).map(rowToRevision);
  }

  /**
   * @param {string} id
   * @returns {NoteRevision | undefined}
   */
  get(id) {
    const row = this.selectOne.get(id);
    return row ? rowToRevision(row) : undefined;
  }

  /**
   * @param {string} noteId
   * @returns {number}
   */
  count(noteId) {
    return Number(this.countForNote.get(noteId)?.total ?? 0);
  }

  /**
   * @param {{ noteId: string, title: string, body: string, status: string, tags: string[], createdAt: number }} revision
   * @returns {NoteRevision}
   */
  insert({ noteId, title, body, status, tags, createdAt }) {
    const id = `revision:${randomUUID()}`;
    this.insertRow.run(id, noteId, title, body, status, JSON.stringify(tags ?? []), createdAt);
    return { id, noteId, title, body, status, tags: [...(tags ?? [])], createdAt };
  }

  /**
   * Keep the newest `limit` snapshots of one note.
   * @param {string} noteId
   * @param {number} limit
   * @returns {number} Rows removed.
   */
  prune(noteId, limit) {
    return Number(this.deleteBeyond.run(noteId, noteId, limit).changes ?? 0);
  }
}

/**
 * @param {Record<string, unknown>} row
 * @returns {NoteRevision}
 */
function rowToRevision(row) {
  return {
    id: String(row.id),
    noteId: String(row.note_id),
    title: String(row.title),
    body: String(row.body),
    status: String(row.status),
    tags: JSON.parse(String(row.tags)),
    createdAt: Number(row.created_at),
  };
}

module.exports = { NoteRevisionsRepository };
