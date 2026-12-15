const os = require("node:os");

const { NOTE_STATUSES, NotesReader } = require("../notes/notes.reader");
const { parseNoteUri } = require("../shared/note-link");
const { openStore, resolveDatabasePath } = require("./database");
const { exportNote } = require("./export");

const VERSION = require("../../package.json").version;

const USAGE = `Usage: noteworthy <command> [options]

Read Noteworthy notes without opening the app. The database is opened
read-only and is never modified.

Commands:
  read <link|id> [--json]
      Print a note body as markdown; --json prints the full record.
  list [--book <id|name>] [--tag <id|name>] [--status <status>] [--json]
      Print one line per note; --json prints the compact records.
      <status> is one of none, active, onHold, completed, dropped.
  search <text> [--json]
      Match title and body, ignoring case; --json prints the compact records.
  export <link|id> --out <dir> [--force]
      Write <title>.md plus res/ with the images. An existing target is
      refused unless --force is given. An image reference that cannot be
      resolved is reported on stderr and exits 1, after the markdown is
      written.

Flags belong to a command: --json to read, list and search; --book, --tag
and --status to list; --out and --force to export. A flag outside its
command is a usage error. Every command also accepts --help and -h.
--version prints the version.

Control characters in a title (list, search) or body (read) are escaped as
\\xNN so a note cannot rewrite a terminal line; read keeps newline and tab
as markdown content. --json keeps JSON's own escaping.

A note is addressed as noteworthy://note/<id> or note:<uuid>.
Exit codes: 0 success, 1 runtime failure, 2 usage error.
`;

/**
 * One entry per command, and the single source of the known-command set:
 * adding a command, a flag, or an argument rule starts here.
 *
 * - `flags` maps every accepted flag to `false` when it stands alone (`--json`)
 *   or `true` when it consumes the next argument (`--book`, `--tag`,
 *   `--status`, `--out`). The parser reads the arity from this value.
 * - `target` is `"note"` (one note link or id, resolved before the database
 *   opens), `"text"` (one free string) or `"none"` (no positional argument).
 * - `targetLabel` completes "<command> needs …" and words the rejection when a
 *   command accepts no positional argument.
 * - `choices` maps a value-taking flag to the closed set of values it accepts,
 *   so an unknown value is a usage error instead of a silently empty result.
 *   The set is not retyped here: `--status` reads `NOTE_STATUSES`, the enum's
 *   only owner.
 * - `requires` lists flags the command cannot run without, each with the exact
 *   usage message to raise.
 *
 * `--help` and `-h` are accepted everywhere and are handled before this table
 * is read.
 */
const COMMANDS = {
  read: {
    flags: { "--json": false },
    target: "note",
    targetLabel: "a note link or id",
  },
  list: {
    flags: { "--json": false, "--book": true, "--tag": true, "--status": true },
    choices: { "--status": NOTE_STATUSES },
    target: "none",
    targetLabel: "list takes no argument; filter with --book, --tag or --status",
  },
  search: {
    flags: { "--json": false },
    target: "text",
    targetLabel: "text",
  },
  export: {
    flags: { "--out": true, "--force": false },
    target: "note",
    targetLabel: "a note link or id",
    requires: [{ flag: "--out", message: "export needs --out <dir>" }],
  },
};

class UsageError extends Error {}

function parseArgs(argv) {
  const args = Array.isArray(argv) ? argv.slice() : [];
  if (args.length === 0) {
    throw new UsageError("Usage: noteworthy <command> [options]");
  }

  const first = args.shift();
  if (first === "--help" || first === "-h" || first === "help") {
    return { command: "help" };
  }
  if (first === "--version" || first === "-v" || first === "version") {
    return { command: "version" };
  }
  if (!Object.hasOwn(COMMANDS, first)) {
    throw new UsageError(`Unknown command: ${first}. Run "noteworthy --help".`);
  }

  const spec = COMMANDS[first];
  /** @type {Record<string, string | boolean | undefined>} */
  const parsed = { command: first, json: false };

  while (args.length > 0) {
    const argument = args.shift();
    if (argument === "--help" || argument === "-h") {
      return { command: "help" };
    }
    if (argument.startsWith("-")) {
      if (!Object.hasOwn(spec.flags, argument)) {
        throw new UsageError(`${argument} is not an option for ${first}. Run "noteworthy --help".`);
      }
      if (spec.flags[argument] === false) {
        parsed[argument.slice(2)] = true;
        continue;
      }
      const value = args.shift();
      if (value === undefined || value.startsWith("--")) {
        throw new UsageError(`${argument} needs a value`);
      }
      parsed[argument.slice(2)] = value;
      continue;
    }
    if (parsed.target !== undefined) {
      throw new UsageError(`Unexpected argument: ${argument}`);
    }
    parsed.target = argument;
  }

  if (spec.target === "none" && parsed.target !== undefined) {
    throw new UsageError(spec.targetLabel);
  }
  if (spec.target !== "none" && parsed.target === undefined) {
    throw new UsageError(`${first} needs ${spec.targetLabel}`);
  }
  for (const [flag, allowed] of Object.entries(spec.choices ?? {})) {
    const value = parsed[flag.slice(2)];
    if (value !== undefined && !allowed.includes(value)) {
      throw new UsageError(`No ${flag.slice(2)} named ${value}; expected one of ${allowed.join(", ")}`);
    }
  }
  for (const requirement of spec.requires ?? []) {
    if (parsed[requirement.flag.slice(2)] === undefined) {
      throw new UsageError(requirement.message);
    }
  }

  return parsed;
}

/** A note id from a link or a bare id; anything else is refused. */
function resolveTarget(value) {
  const fromLink = parseNoteUri(value);
  if (fromLink) {
    return fromLink;
  }
  if (typeof value === "string" && value.startsWith("note:")) {
    return value;
  }
  throw new Error(`Not a note link: ${value}`);
}

function compact(note) {
  return {
    _id: note._id,
    title: note.title ?? "",
    bookId: note.bookId ?? "",
    updatedAt: note.updatedAt ?? 0,
  };
}

function full(note) {
  return {
    _id: note._id,
    title: note.title ?? "",
    bookId: note.bookId ?? "",
    status: note.status ?? "",
    tags: note.tags ?? [],
    pinned: Boolean(note.pinned),
    createdAt: note.createdAt ?? 0,
    updatedAt: note.updatedAt ?? 0,
    rev: note._rev ?? "",
    body: note.body ?? "",
  };
}

/**
 * Escape C0 control characters and DEL as `\xNN` so note text cannot rewrite
 * a terminal line or inject into an agent transcript. `allowed` names control
 * characters kept verbatim; `read` keeps newline and tab because the body is
 * markdown. `--json` never passes through here: JSON escapes on its own.
 */
function escapeControls(value, allowed = "") {
  return String(value ?? "").replace(/[\x00-\x1f\x7f]/g, (character) =>
    allowed.includes(character)
      ? character
      : `\\x${character.charCodeAt(0).toString(16).padStart(2, "0")}`,
  );
}

function line(note) {
  const title = escapeControls(note.title || "Untitled");
  return `${note._id}\t${new Date(note.updatedAt ?? 0).toISOString()}\t${title}\n`;
}

function writeJson(io, value) {
  io.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function run(argv, options = {}) {
  const io = options.io ?? process;
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const home = options.home ?? os.homedir();

  let store;

  try {
    const parsed = parseArgs(argv);

    if (parsed.command === "help") {
      io.stdout.write(USAGE);
      return 0;
    }
    if (parsed.command === "version") {
      io.stdout.write(`${VERSION}\n`);
      return 0;
    }

    // Resolve the target before touching the database, so a bad link fails
    // for the right reason even when no database exists.
    const needsTarget = COMMANDS[parsed.command].target === "note";
    const target = needsTarget ? resolveTarget(parsed.target) : undefined;

    store = openStore({ path: resolveDatabasePath({ platform, env, home }) });
    const reader = new NotesReader({ store });

    if (parsed.command === "read") {
      const note = reader.get(target);
      if (!note) {
        throw new Error(`No note ${target}`);
      }
      io.stdout.write(
        parsed.json
          ? `${JSON.stringify(full(note), null, 2)}\n`
          : `${escapeControls(note.body ?? "", "\n\t")}\n`,
      );
      return 0;
    }

    if (parsed.command === "list") {
      const bookId = parsed.book === undefined ? undefined : reader.bookId(parsed.book);
      if (parsed.book !== undefined && !bookId) {
        throw new UsageError(`No notebook named ${parsed.book}`);
      }
      const tagId = parsed.tag === undefined ? undefined : reader.tagId(parsed.tag);
      if (parsed.tag !== undefined && !tagId) {
        throw new UsageError(`No tag named ${parsed.tag}`);
      }
      const notes = reader.list({ bookId, tagId, status: parsed.status });
      if (parsed.json) {
        writeJson(io, notes.map(compact));
      } else {
        io.stdout.write(notes.map(line).join(""));
      }
      return 0;
    }

    if (parsed.command === "search") {
      const notes = reader.search(parsed.target);
      if (parsed.json) {
        writeJson(io, notes.map(compact));
      } else {
        io.stdout.write(notes.map(line).join(""));
      }
      return 0;
    }

    const note = reader.get(target);
    if (!note) {
      throw new Error(`No note ${target}`);
    }
    const written = exportNote({ note, out: parsed.out, store, force: parsed.force === true });
    for (const issue of written.incomplete) {
      io.stderr.write(`unresolved image reference ${issue.reference}: ${issue.reason}\n`);
    }
    io.stdout.write(`${written.path}\n`);
    return written.incomplete.length > 0 ? 1 : 0;
  } catch (error) {
    const code = error instanceof UsageError ? 2 : 1;
    io.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return code;
  } finally {
    try {
      store?.db.close();
    } catch {}
  }
}

module.exports = { USAGE, UsageError, parseArgs, resolveTarget, run };
