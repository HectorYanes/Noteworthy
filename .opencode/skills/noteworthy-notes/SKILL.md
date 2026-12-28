---
name: noteworthy-notes
description: "Trigger: read a Noteworthy note, noteworthy:// link, note:<uuid>, search notes. Read notes through the read-only CLI."
license: Apache-2.0
metadata:
  author: "HectorYanes"
  version: "1.0"
---

# Noteworthy Notes

## Activation Contract

Load this skill when the user asks to read, list, or search notes in Noteworthy, hands over a `noteworthy://note/<id>` link or a `note:<uuid>` id, or asks what a note says.

## Hard Rules

- The CLI is **read-only**. Never edit `documents.db`, never open it with `sqlite3`, and never write a note from here. Edits belong to the app.
- Never read `documents.db` directly. The `body` column holds JSON and images are base64; only the CLI decodes them.
- Never launch the app to answer a read. It needs a display, and the single-instance lock swallows the call.
- Pass the link or id **verbatim**. Do not strip the scheme or rebuild the UUID.
- Report the note's own words. Do not summarize a note when the user asked for its content.

## Decision Gates

| Need | Command |
| --- | --- |
| One note, known link or id | `read <link\|id>` |
| One note plus metadata | `read <link\|id> --json` |
| Which note do I mean | `list` — one line per note |
| Notes in a notebook, tag, or status | `list --book <id\|name> --tag <id\|name> --status <status>` — `<status>` is one of `none`, `active`, `onHold`, `completed`, `dropped` |
| Find by text | `search <text>` |
| Note plus real image files | `export <link\|id> --out <dir> [--force]` |

## Execution Steps

1. Run from the repository root: `node bin/noteworthy.js <command>`. If `noteworthy` is on `PATH` (`npm link`), call it directly.
2. Let the CLI resolve the database. It reads `NOTEWORTHY_DB`, else the per-platform user-data directory: `$XDG_CONFIG_HOME/noteworthy` or `~/.config/noteworthy` on Linux, `~/Library/Application Support/noteworthy` on macOS, `%APPDATA%/noteworthy` on Windows, always with `documents.db` inside.
3. Read the exit code: `0` success, `1` runtime failure (unknown id, malformed link, missing database, unreadable `--out`, an export that refuses to overwrite existing files, or an export with an image reference it cannot resolve), `2` usage error. On a non-zero exit, report the stderr lines as they are.
4. Use `export` only when the user needs the images as files; it writes `<title>.md` plus `res/` under `--out` and nothing else. It refuses to overwrite an existing `<title>.md` or `res/` file unless `--force` is given, and it exits `1` when an image reference cannot be resolved, after writing the markdown without that image. The note body is authoritative for images: `export` resolves every `noteworthy-file:///file:<id>` it names, even when the file record is associated with another note or none, because notes are trusted local content written by the user and their AI agent through the app, its templates, user-chosen imports, and the user's own plugins.

## Output Contract

Return the note body as markdown for `read`, the JSON array for `list --json` or `search --json`, and the written path for `export`. Never present a partial result as complete: a command that exits `1` produced no note, except `export`, which writes the markdown and then exits `1` when an image reference could not be resolved; report every unresolved reference it names on stderr.

Tabular `list` and `search` output escape every control character in a title as `\xNN` (lowercase two-digit hex), including tab; `read` escapes the same set except newline and tab, because the body is markdown. `--json` keeps JSON's own escaping.

## References

- `AGENTS.md` — repository conventions and the shortcut contract.
- `docs/plugins.md` — how Noteworthy stores and renders note content.
