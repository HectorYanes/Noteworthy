# AGENTS.md

Noteworthy is an original Electron notebook reconstructed from the installed Inkdrop app's observable behavior. Feature history and specs live in `odd/tasks/inkdrop-reconstruction.md`; the plugin contract lives in `docs/plugins.md`.

## Ground rules

- Keep product code original. Never copy the UNLICENSED Inkdrop bundles, UI assets, or `asar-extracted/` into `src/`.
- Technical artifacts, comments, UI copy, tests, and commit messages are English.
- Use Conventional Commits with no AI attribution.
- The renderer stays `contextIsolation: true` and `nodeIntegration: false`; main-process access goes through `src/app/preload.js`.
- The app id is `noteworthy`. On startup, `documents.db` and `plugins/` are copied from the legacy `my-ink-drop` user-data directory when the new one is empty. Legacy `myinkdrop-*` localStorage keys are read once and rewritten under `noteworthy-*`.
- Add no dependency without asking. The local store is `node:sqlite`.

## Delegation loop (mandatory)

Delegate everything that can be delegated. Work inline only for state checks, one-line answers, and edits whose whole surface the parent already holds; when in doubt, delegate.

1. **Explorer first.** Before any writer, launch a read-only explorer and ask for a `path:line` handoff: what exists, which functions are dead, who calls what, which tests pin the behaviour, and where the spec contradicts the code. Skip the explorer only when the exact set of files the worker will touch is already known — a previous handoff listed them, or the parent just wrote them. "I think I know" is not that.
2. **Worker second.** Hand the worker the spec by reference, the explorer handoff verbatim, the exact allowed edit surfaces, and an explicit statement of which checks are test-first (expected RED) and which are characterization (green on first run). The worker never commits; the parent owns git.
3. **Verify third.** Every worker result goes to an independent verifier before delivery. Give it the baseline commit, the spec, and the probe areas. It builds its own harness and treats the worker's evidence as a claim, not proof.
4. **Repeat worker → verify until clean.** Blockers go back to a worker, then to the verifier again; the cycle repeats until the verifier reports no blockers. Each correction is scoped to the reported blockers, and a newly discovered defect starts its own cycle. Advisories are the parent's decision to accept or schedule, never a silent fix.
5. **Close.** Only after a clean verify: the parent runs the focused test, the full suite and `npm run typecheck` as a spot check, commits the work unit, and reports. Push, pull request and merge stay the user's decision.

## Commands

- `npm test` runs the full `node --test` suite.
- `npm run typecheck` runs `tsc --noEmit`; with `checkJs: false`, only files marked `// @ts-check` are checked.
- `npm start` launches the app.
- `node bin/noteworthy.js <command>` reads notes without Electron: `read <link|id> [--json]`, `list [--book|--tag|--status] [--json]`, `search <text> [--json]`, `export <link|id> --out <dir> [--force]`. It opens `documents.db` read-only and never writes to it.

## Agent skill

`.opencode/skills/noteworthy-notes/SKILL.md` teaches an agent when to use the read-only CLI and how to resolve the database on each platform. Keep it in sync with `src/cli/` when commands or flags change.

## Keyboard shortcuts (mandatory)

Keyboard shortcuts are part of the product contract. Every change to editor modes, layout, or key handling leaves this table true:

| Shortcut | macOS | Windows/Linux | Action |
| --- | --- | --- | --- |
| Toggle editor/preview | Cmd+E | Ctrl+E | `edit` ↔ `view`; from `split` it goes to `edit` |
| Split view | Cmd+P | Ctrl+P | Switches to `split` |
| Distraction-free | Cmd+Shift+D | Ctrl+Shift+D | Hides the sidebar and note list; the same shortcut restores them |
| Toggle sidebar | Cmd+/ | Ctrl+/ | Hides or restores the sidebar; the note list stays visible |
| Choose template | Cmd+T | Ctrl+T | Focuses the template picker when the open note is empty |
| Toggle palette | Cmd+K | Ctrl+K | Opens the palette on the notes source (global search); the command, notebook, and tag sources are menu-only |

- "Mod" means Cmd on macOS and Ctrl elsewhere. The other platform's modifier and `Alt` never trigger a shortcut.
- Inside the palette, the keymap mirrors the reference `.telescope-bar` map: arrows, Home, and End move; Enter with any modifier selects; Escape cancels and restores focus.
- Source of truth: `src/shortcuts/shortcuts.js` (`ACTIONS`, `resolveShortcut`) plus `test/shortcuts.test.js`. Mode arithmetic lives in `src/editor/editor-mode.js`; the handler is wired in `src/app/renderer.js`.
- Before finishing any change that touches shortcuts, modes, or layout: update `src/shortcuts/shortcuts.js` and its tests in the same commit, keep this table accurate, and run `npm test`.
