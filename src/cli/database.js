const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { DocumentStore } = require("../shared/document-store");

const APP_DIRECTORY = "noteworthy";
const DATABASE_FILE = "documents.db";
const BUSY_TIMEOUT_MS = 2_000;

/**
 * Where the app keeps its database, as a pure function of the environment.
 * `NOTEWORTHY_DB` wins so a caller can point at a copy.
 */
function resolveDatabasePath({ platform = process.platform, env = process.env, home = os.homedir() } = {}) {
  if (env.NOTEWORTHY_DB) {
    return path.resolve(env.NOTEWORTHY_DB);
  }
  if (platform === "win32") {
    const roaming = env.APPDATA || path.join(home, "AppData", "Roaming");
    return path.join(roaming, APP_DIRECTORY, DATABASE_FILE);
  }
  if (platform === "darwin") {
    return path.join(home, "Library", "Application Support", APP_DIRECTORY, DATABASE_FILE);
  }
  const config = env.XDG_CONFIG_HOME || path.join(home, ".config");
  return path.join(config, APP_DIRECTORY, DATABASE_FILE);
}

function assertExists(databasePath) {
  if (!fs.existsSync(databasePath)) {
    throw new Error(
      `No Noteworthy database at ${databasePath}. Open the app once, or set NOTEWORTHY_DB.`,
    );
  }
}

/** A raw read-only connection. The caller closes it. */
function openNotesDatabase({ path: databasePath }) {
  assertExists(databasePath);
  const db = new (require("node:sqlite").DatabaseSync)(databasePath, { readOnly: true });
  db.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
  return db;
}

/** The document store the reader needs, opened read-only. */
function openStore({ path: databasePath }) {
  assertExists(databasePath);
  const store = new DocumentStore({ path: databasePath, readOnly: true });
  store.db.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
  return store;
}

module.exports = {
  BUSY_TIMEOUT_MS,
  openNotesDatabase,
  openStore,
  resolveDatabasePath,
};
