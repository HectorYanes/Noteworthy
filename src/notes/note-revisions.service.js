// @ts-check
const { excerpt } = require("../shared/note-view");

/** How many snapshots one note keeps. */
const RETENTION_LIMIT = 50;
/** Minimum gap between two snapshots of the same note, in milliseconds. */
const THROTTLE_MS = 60 * 1000;
/** The title a note carries before anyone renames it. */
const PRISTINE_TITLE = "Untitled";

/**
 * A stored snapshot of one note.
 * @typedef {object} RevisionRow
 * @property {string} id
 * @property {string} noteId
 * @property {string} title
 * @property {string} body
 * @property {string} status
 * @property {string[]} tags
 * @property {number} createdAt
 */

/**
 * The subset of the repository this service uses.
 * @typedef {object} RevisionStore
 * @property {(noteId: string) => RevisionRow | undefined} newest
 * @property {(noteId: string) => RevisionRow[]} list
 * @property {(id: string) => RevisionRow | undefined} get
 * @property {(revision: { noteId: string, title: string, body: string, status: string, tags: string[], createdAt: number }) => RevisionRow} insert
 * @property {(noteId: string, limit: number) => number} prune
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
 * The note fields a snapshot stores.
 * @typedef {object} NoteContent
 * @property {string} title
 * @property {string} body
 * @property {string} [status]
 * @property {string[]} [tags]
 */

/**
 * @param {NoteContent} left
 * @param {NoteContent} right
 * @returns {boolean}
 */
function sameContent(left, right) {
  return (
    String(left.title ?? "") === String(right.title ?? "") &&
    String(left.body ?? "") === String(right.body ?? "") &&
    String(left.status ?? "") === String(right.status ?? "") &&
    tagKey(left.tags) === tagKey(right.tags)
  );
}

/**
 * @param {string[] | undefined} tags
 * @returns {string}
 */
function tagKey(tags) {
  return [...(tags ?? [])].map(String).sort().join("\u0000");
}

/**
 * A note nobody has touched yet has nothing to keep.
 * @param {NoteContent} note
 * @returns {boolean}
 */
function isPristine(note) {
  return String(note.title ?? "") === PRISTINE_TITLE && String(note.body ?? "") === "";
}

class NoteRevisionsService {
  /**
   * @param {{ revisions: RevisionStore, now?: () => number }} options
   */
  constructor({ revisions, now = Date.now }) {
    this.revisions = revisions;
    this.now = now;
  }

  /**
   * Snapshot the version a save is about to replace.
   * @param {NoteContent & { _id: string }} previous The state currently stored.
   * @param {NoteContent} next The state being written.
   * @returns {RevisionRow | undefined}
   */
  record(previous, next) {
    if (!previous || !previous._id) {
      return undefined;
    }
    if (isPristine(previous) || sameContent(previous, next)) {
      return undefined;
    }
    const newest = this.revisions.newest(previous._id);
    if (newest && sameContent(newest, previous)) {
      return undefined;
    }
    if (newest && this.now() - newest.createdAt < THROTTLE_MS) {
      return undefined;
    }
    return this.insert(previous);
  }

  /**
   * Snapshot a state even inside the throttle window, used before a restore.
   * @param {NoteContent & { _id: string }} state
   * @returns {RevisionRow | undefined}
   */
  recordForced(state) {
    if (!state || !state._id || isPristine(state)) {
      return undefined;
    }
    const newest = this.revisions.newest(state._id);
    if (newest && sameContent(newest, state)) {
      return undefined;
    }
    return this.insert(state);
  }

  /**
   * @param {string} noteId
   * @returns {NoteRevisionSummary[]} Newest first.
   */
  list(noteId) {
    return this.revisions.list(noteId).map((revision) => ({
      id: revision.id,
      noteId: revision.noteId,
      title: revision.title,
      excerpt: excerpt(revision.body, 120),
      createdAt: revision.createdAt,
    }));
  }

  /**
   * @param {string} id
   * @returns {RevisionRow}
   */
  get(id) {
    const revision = this.revisions.get(id);
    if (!revision) {
      throw new Error(`Revision not found: ${id}`);
    }
    return revision;
  }

  /**
   * @param {NoteContent & { _id: string }} note
   * @returns {RevisionRow}
   */
  insert(note) {
    const stored = this.revisions.insert({
      noteId: note._id,
      title: String(note.title ?? ""),
      body: String(note.body ?? ""),
      status: String(note.status ?? "none"),
      tags: [...(note.tags ?? [])],
      createdAt: this.now(),
    });
    this.revisions.prune(note._id, RETENTION_LIMIT);
    return stored;
  }
}

module.exports = {
  NoteRevisionsService,
  RETENTION_LIMIT,
  THROTTLE_MS,
  isPristine,
  sameContent,
};
