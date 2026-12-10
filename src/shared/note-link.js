// @ts-check

(function (/** @type {Window & { noteworthyNoteLink?: object } | undefined} */ global) {
  "use strict";

  /** The scheme is a contract: other tools and shortcuts may carry it. */
  const NOTE_LINK_SCHEME = "noteworthy";
  const NOTE_LINK_HOST = "note";
  const NOTE_ID_PREFIX = "note:";

  /**
   * The URI that opens a note.
   * @param {string} noteId
   * @returns {string}
   */
  function noteUri(noteId) {
    if (typeof noteId !== "string" || !noteId.startsWith(NOTE_ID_PREFIX)) {
      throw new Error(`Not a note id: ${String(noteId)}`);
    }
    const segment = encodeURIComponent(noteId).replace(/%3A/gi, ":");
    return `${NOTE_LINK_SCHEME}://${NOTE_LINK_HOST}/${segment}`;
  }

  /**
   * Read the note id out of a link, or `null` when the link is not ours.
   * Malformed input never throws: a bad link is data from outside.
   * @param {string} value
   * @returns {string | null}
   */
  function parseNoteUri(value) {
    if (typeof value !== "string") {
      return null;
    }
    let url;
    try {
      url = new URL(value.trim());
    } catch {
      return null;
    }
    if (url.protocol !== `${NOTE_LINK_SCHEME}:`) {
      return null;
    }
    if (url.hostname !== NOTE_LINK_HOST || url.port || url.search || url.hash) {
      return null;
    }
    // `noteworthy://user:pw@note/<id>` is not one of our links.
    if (url.username || url.password) {
      return null;
    }
    const segment = url.pathname.replace(/^\/+/, "").replace(/\/+$/, "");
    if (!segment) {
      return null;
    }
    let id;
    try {
      id = decodeURIComponent(segment);
    } catch {
      return null;
    }
    if (!id.startsWith(NOTE_ID_PREFIX) || id.length <= NOTE_ID_PREFIX.length) {
      return null;
    }
    if (/\s/.test(id)) {
      return null;
    }
    return id;
  }

  /**
   * The first note URI among process arguments, or `null`.
   * Flags are skipped so an Electron switch that only looks like a link cannot
   * win: the scan starts after the executable and ignores `-`/`--` entries.
   * @param {string[]} argv
   * @returns {string | null}
   */
  function noteUriFromArgv(argv) {
    if (!Array.isArray(argv)) {
      return null;
    }
    for (const argument of argv.slice(1)) {
      if (typeof argument !== "string" || argument.startsWith("-")) {
        continue;
      }
      if (parseNoteUri(argument)) {
        return argument.trim();
      }
    }
    return null;
  }

  const api = {
    NOTE_LINK_SCHEME,
    noteUri,
    parseNoteUri,
    noteUriFromArgv,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (global) {
    global.noteworthyNoteLink = api;
  }
})(typeof window !== "undefined" ? window : undefined);
