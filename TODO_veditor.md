# Task status: Vditor composer + inline-edit — state summary

Composer + inline-edit use `src/components/VEditor.vue` (real Vditor in the
browser, native `<textarea>` fallback under `import.meta.env.MODE === 'test'`).
The read-only message list renders markdown via `src/components/Markdown.vue`.
`vue-tsc --noEmit` clean; `vitest run` → 60 passed / 14 files throughout.

## Done
1. **Drop viditor day/night theme wiring** (`649da4f`, `VEditor.vue`) — removed
   the `isDark()` helper, the `darkObserver` MutationObserver toggling
   `vditor--dark`, and the `theme: 'dark'/'classic'` option. Viditor now renders
   its own default; app dark-mode (`body--dark`) sync for the EDITOR is deferred.
2. **Cursor jump fix** (`2bbb40e`, `VEditor.vue`) — the composer/inline-edit
   binding looped `input` → parent value update → `editor.setValue()`, which
   re-rendered the contenteditable and reset the caret on every keystroke. Added
   a `fromUser` guard set true during the `input` emit and cleared on
   `nextTick`, so `setValue` only runs for external value changes. Both editors
   share this fix.
3. **Read-only rendering** (`131a0f0`, `Markdown.vue`) — the read-only message
   list renders markdown through viditor's own `md2html` converter (was: bare
   `<span v-html>`). Plain text still renders synchronously in a `<span>`
   (unchanged test contract — no test content is markdown, so the async path is
   never hit in the suite); markdown renders in a `.vditor-reset` div.

## Known issue (todo)
- Read-only markdown does **not** match the app theme. The standalone
  `.vditor-reset` div in `Markdown.vue` inherits viditor's own CSS, which
  hardcodes light-mode colors (`--textarea-text-color: #24292e`,
  `--blockquote-text-color: #5f6368`, `--border-color: #d1d5da`, …) that are
  **undefined** on our div (no `.vditor` root defines them → fallbacks apply).
  Result: text is `#24292e` regardless of `--sc-fg`, and it is broken in dark
  mode (dark text on a dark background). Fix path: style the read-only surface
  with the app's own `--sc-*` vars under a non-viditor class (rename
  `vditor-reset` → e.g. `md-content` in `Markdown.vue` so viditor's hardcoded
  rules don't leak, then add scoped `.md-content` CSS for headings / code /
  `pre` / `blockquote` / lists / tables / links / hr, all keyed off
  `--sc-fg` / `--sc-muted` / `--sc-border` / `--sc-accent` — dark mode falls
  out automatically since those vars flip under `body.body--dark`). Keep the
  synchronous plain-text `<span>` path untouched (test contract).

## Short prompt to resume next session
"Fix the read-only message rendering in Markdown.vue so it matches the app
theme: rename the `.vditor-reset` wrapper to a non-viditor class (e.g.
`md-content`), then add app.css rules scoped to that class styling headings,
code/pre, blockquote, lists, tables and links using the app --sc-* vars
(--sc-fg/--sc-muted/--sc-border/--sc-accent), so it also works in dark mode.
Do not change the synchronous plain-text <span> path. Run vue-tsc + vitest."
