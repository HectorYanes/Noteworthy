const { NOTE_LINK_SCHEME, noteUriFromArgv, parseNoteUri } = require("../shared/note-link");

/**
 * Receive `noteworthy://note/<id>` links and hand the note id to the window.
 *
 * A link can arrive three ways: in the arguments of a cold start, through
 * `second-instance` while the app runs, or through `open-url` on macOS. All
 * three queue here and flush once the window says it is ready, so no link is
 * lost to a race with the renderer.
 *
 * @param {{
 *   app: any,
 *   argv?: string[],
 *   focusWindow?: () => void,
 *   openNote?: (id: string) => void,
 * }} options
 */
function createNoteLinks({ app, argv = [], focusWindow = () => {}, openNote = () => {} }) {
  const queue = [];
  let ready = false;

  function flush() {
    while (ready && queue.length > 0) {
      openNote(queue.shift());
    }
  }

  function push(id) {
    if (!id) {
      return false;
    }
    queue.push(id);
    flush();
    return true;
  }

  function attach() {
    const initial = noteUriFromArgv(argv);
    if (initial) {
      push(parseNoteUri(initial));
    }

    app.on("second-instance", (_event, commandLine = []) => {
      focusWindow();
      push(parseNoteUri(noteUriFromArgv(commandLine) ?? ""));
    });

    app.on("open-url", (event, url) => {
      event.preventDefault();
      focusWindow();
      push(parseNoteUri(url));
    });

    // A source run cannot own a URL scheme, so it stays silent instead of
    // failing every launch.
    if (app.isPackaged && !app.isDefaultProtocolClient(NOTE_LINK_SCHEME)) {
      app.setAsDefaultProtocolClient(NOTE_LINK_SCHEME);
    }
  }

  return {
    attach,
    /** The window is loaded and can receive an id. */
    markReady() {
      ready = true;
      flush();
    },
    pendingCount: () => queue.length,
  };
}

module.exports = { createNoteLinks };
