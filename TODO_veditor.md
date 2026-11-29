# Task status: Vditor composer + inline-edit — state summary

Composer + inline-edit use `src/components/VEditor.vue` (real Vditor in the
browser, native `<textarea>` fallback under `import.meta.env.MODE === 'test'`).
Read-only messages now render through the SAME `VEditor` instance (read-only,
`disabled`), in `src/components/Markdown.vue`. `vue-tsc --noEmit` clean;
`vitest run` → 60 passed / 14 files throughout.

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
3. **Read-only rendering via shared Vditor instance** (`40ce623`, `Markdown.vue`)
   — replaced the async `md2html` + `.vditor-reset`/`.md-content` path. `Markdown`
   now mounts `<VEditor :value :busy:true :mountClass:'vditor-readonly'>` in the
   browser, so edit and read-only both go through the same Vditor (classic,
   `disabled`). Under `import.meta.env.MODE === 'test'` it falls back to the
   synchronous plain-text `<span>` (test contract: no test content is Markdown,
   so no Vditor instance mounts in the suite). `app.css` gained
   `.vditor-readonly` rules (no composer flex/border leakage; headings/code/pre/
   blockquote/links keyed off `--sc-*`).
4. **Copy button on each message** (`ba75520`, `ChatList.vue`) — a `Copy` button
   in the `.msg-role` row for BOTH user and assistant messages; copies the
   message's raw markdown (`it.content`) to the clipboard (async Clipboard API,
   execCommand fallback). Transient `Copied` label keyed on `seq`. Inert in the
   suite (no test clicks it; `findBtn`/`dump` match exact text / reactive data).
5. **Inline button layout** (`4496802`, `app.css`) — `.msg-content { flex: 1 1
   auto }` so the message body fills the role row instead of wrapping the
   Copy/Modify buttons onto their own line beneath the editor.
6. **Copy button in edit mode** (`43396a4`, `ChatList.vue`) — a `Copy` button in
   the `msg-edit` box alongside `Save`/`Cancel` that copies the live `editDraft`
   (not `it.content`). `copyContent(text, seq?)` takes text + optional seq,
   keeps the transient `Copied` label, and is wired into both the read-only
   role-row button (`copyContent(it.content, it.seq)`) and the edit-mode button
   (`copyContent(editDraft, it.seq)`); same async-clipboard + execCommand
   fallback. Inert in jsdom.
7. **Dev proxy / CORS wiring** (`vite.config.ts` `resolveProxyTarget` + `llm.ts`
   `PROXY_ORIGIN`/`resolveEndpoint`, `.env.example`) — a single `VITE_ENDPOINT`
   (full endpoint incl. `/v1`, default `http://localhost:8080/v1`, matching
   useSession `DEFAULT_ENDPOINT`) drives both the proxy target origin
   (`127.0.0.1:8080`) and the app default. Loopback endpoints route through the
   same-origin dev proxy (CORS-free); any REMOTE endpoint hits directly and must
   send CORS for the dev origin. Verified defaults match; typecheck + vitest
   clean.

## Known issue (resolved)
- Read-only Vditor instance styling now follows app dark mode. The `.vditor-readonly`
  surface (headings / code / pre / blockquote / links / hr / tables / kbd) is keyed
  to the app `--sc-*` vars, so dark mode falls out via `body.body--dark`. Admonition
  (Vditor `.callout`) surfaces were added too — their leaked hard-coded greys and
  `::before` marker are keyed to `--sc-*`. (The composer/editor live dark-mode sync
  is still deferred.)

## Not done (next)
- **Dev proxy / CORS — DECIDED: keep-proxy for loopback, go-direct for remote.**
  User confirmed the inference server is reached at the default loopback
  (`localhost:8080`), so it routes through the same-origin dev proxy and needs
  **no** CORS headers (see Done item 7). Caveat: if you ever point session
  settings at a **remote / non-loopback** host, that request goes direct and the
  server MUST send `Access-Control-Allow-Origin` for the dev origin (or be served
  same-origin). Only that case needs a CORS config change.
- **Composer/editor live dark-mode sync** — still deferred (see Known issue).

## Short prompt to resume next session
"Composer/editor live dark-mode sync: the read-only `.vditor-readonly` surface and
the editor both still use Vditor's own light theme even in body--dark. Sync
Vditor's classic theme (or the read-only surface) to body--dark. Run vue-tsc +
vitest."
