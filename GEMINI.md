# quick_journal — Project Rules

This repository holds the BC team's offline-first daily journal workbench (`index.html`), served via GitHub Pages and also opened directly from disk (`file://`).

## Hard Rules

- **Public repository — zero private data.** Never commit real client names, ERP URLs, colleague Excel files, real journals, or client-specific shoe size charts. All examples, defaults, and test fixtures must use made-up data only.
- **No build step, no external runtime dependencies.** Keep everything plain HTML, CSS, and JavaScript loaded in fixed order by `index.html` (shared global scope). Opening `index.html` directly from disk must keep working offline in Chrome/Edge.
- **Old-ERP bookmarks live in `erp/` and `erp.html`.** No build step: `erp.html` loads `erp/erp_*.js` directly and encodes them into `javascript:` links on page load. When editing a bookmarklet, bump its `UPDATED` date and the `?v=YYYYMMDD` query string in `erp.html`.
- **Never lose a to-do task on Excel export.** Any change touching `js/todo.js` or `js/xlsx.js` must preserve the round-trip verification (`checkNoTaskLost`), cell/row formatting, comments, and `02新增统计` rules documented in `README.md`.

## Where Rules Live

- **Saved state schema (`S.v`):** When changing the shape of persisted `localStorage` data, bump `DATA_VERSION` and add a migration step in `upgrade()` in `js/journal.js`. Never mutate data shape inside `render()`.
- **Date parsing (`MMDD`):** Use the three named helpers in `js/dates.js` (`nearestDay`, `dayOnOrBefore`, `dayOnOrAfter`) rather than ad-hoc year math.
- **To-do record lines (`进展备注`):** Read task state through `readNotes()` in `js/todo.js`.

## Verification & Release

- Run the Playwright + `openpyxl` test suite before releasing to `main`:
  - `.venv/bin/python tests/run.py` (or `--preview` when staging in `preview/`)
  - Add or update tests in `tests/` whenever fixing a bug or changing a rule.
- **Command execution in this repo:** Run `git add` / `git commit` / `git push` (`.git/` is read-only and network is disabled in the sandbox) and `.venv/bin/python tests/run.py` (Chromium needs system fonts for visibility checks) directly with `BypassSandbox: true` without trying them sandboxed first. Keep read-only commands (`git status`, `git diff`, `grep`, etc.) sandboxed.
- When releasing changes in `index.html`, `style.css`, `js/`, `erp.html`, or `erp/` to `main`, update the `?v=YYYYMMDD` cache-busting query string on `<link>` and every `<script>` tag in `index.html` / `erp.html`.
- Update `README.md` with dated owner decisions whenever user-facing behavior or format rules change.
