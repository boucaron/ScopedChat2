# ScopeChat2 — State of play (Vite8/Vitest5 + Quasar + Vditor integration)

Reference project: `../llmchat` (Vite8/Vitest5, byte-identical domain layer).
New project: `ScopeChat2` (Vite8/Vitest5, Quasar + Vditor, same tests).

## Decisions (final)
- Option A: fresh copy in ScopeChat2; keep `../llmchat` untouched (domain layer byte-identical).
- Quasar 2.35.6 used as a **library** (keep Vite + Vue 3.5.45), not full `@quasar/app-vite` scaffold.
- Vditor integrated for **Markdown rendering of the message list** via `Vditor.md2html` (test-safe, real integration).
- Composer stays a native `<textarea placeholder="Message…">` (QInput type="textarea" yields a real `<textarea>` — tested in jsdom) so the input tests keep working; Vditor live editor is intentionally NOT in the composer (see blockers).
- Dark theme, Material icons.

## What works / is done (verified)
- Deps installed: `quasar@2.35.6`, `vditor@4.0.1`, `@quasar/extras@2.1.0`, vue 3.5.45. Dev deps: vitest 5.1.1, jsdom 31, vue-tsc, @vue/test-utils, @vitejs/plugin-vue.
- Logic layer copied untouched from llmchat/src into ScopeChat2/src: types.ts, session.ts, memory.ts, llm.ts, store.ts, composables/*, __tests__/*, .gitignore.
- vitest.config.ts: environment jsdom, globals, setupFiles=./src/test.setup.ts, `quasar` -> `quasar/dist/quasar.client.js` resolve alias (REQUIRED — without it Quasar throws "SSR server build was installed without an ssrContext"), `server.deps.inline=['quasar']`, appConfig.plugins=[[Quasar,{connect:{inject:{$q:true,$darkMode:true}}}]] so mount() gets $q/$darkMode injects. (CSS not needed in tests.)
- test.setup.ts: ResizeObserver + PointerEvent polyfills (in case).
- Probes (all deleted):
  - Vditor `<div>` editor does NOT render in jsdom even with ResizeObserver polyfill (children_count:0) -> cannot be a live composer in tests.
  - `Vditor.md2html` does NOT resolve within 2 microtasks (needs macrotask) -> plain-text content MUST render synchronously (via v-html of raw text / interpolation), and md2html must be invoked ONLY for content that actually contains Markdown syntax (no test content does), so all 7 app-mounting suites stay deterministic.
  - Quasar components render correctly under jsdom after the client alias: QBtn -> `<button textContent="Send">`; QInput (v-model) -> native `<input>` with v-model + placeholder; QInput type="textarea" -> native `<textarea>` with placeholder attribute. These satisfy the exact test selectors.

## Confirmed critical test DOM contracts (must be preserved when rewriting SFCs)
- Composer input: `textarea[placeholder*="Message"]` (placeholder="Message… (Ctrl/Cmd+Enter to send)").
- Inline-edit draft: `w.find('textarea')` — MUST resolve to the ChatList edit textarea, NOT the composer's. => keep component ORDER Header -> ControlsRow -> ChatList -> Composer in App.vue (ChatList edit `<textarea>` appears before composer's in document order).
- Item wrapper: `findAll('[style*="border-radius: 6px"]')` — the list item `<div>` must carry INLINE style containing "border-radius: 6px" (Vue normalizes borderRadius:'6px' to "border-radius: 6px"; Quasar components use CSS classes, not this inline style, so no false matches).
- Buttons matched by exact textContent OR aria-label: New, Clear, Fork, Fork selection, Remove from context, Restore from context, Export, Import, Send, Save, Cancel, Modify, Previous session, Next session, Reset settings. NOTE: 'Fork' vs 'Fork selection' must be distinct exact matches.
- `dump()` (modify-inflight) reads vm.session.items (data), not rendered textContent.
- fork-pending-transfer asserts after only 2 microtask flushes (no extra await) -> renderer must be synchronous for plain text.

## Still to do (next)
1. Rewrite the 5 SFCs to Quasar while preserving every contract above:
   - Header.vue (Quasar QBtn/QInput + ForkNav; keep inputs + buttons + exact labels).
   - ControlsRow.vue (QBtn/QInput/QToggle/QBtnReset; keep exact labels).
   - ChatList.vue (outer plain QPage/QPageContainer; each item = plain <div> with inline borderRadius:'6px' + border; native <textarea> for inline edit; content rendered via Markdown helper — sync plain text, async md2html only for md content).
   - Composer.vue (QInput type="textarea" placeholder="Message…" bound to msgInput + native <textarea> fallback is fine; QBtn label Send/'…'). Keep component order (see above).
   - ForkNav.vue (QBtn chevrons, aria-label 'Previous session'/'Next session').
   - Add Markdown.vue helper (sync plain / async md).
2. Rewrite App.vue template with Quasar-wrapped child SFCs; keep the exact composable wiring + public bindings + onFile export helper (script untouched). Keep order Header/ControlsRow/ChatList/Composer.
3. main.ts (already written): Quasar library-mode bootstrap with inject connect. Keep it as the ONLY deliberately-.js-free entry (main is .ts per rule; reference main.js is .js but ScopeChat2 is .ts). index.html mounts #app.
4. Add Vite /v1 dev proxy -> VITE_PROXY_TARGET || http://192.168.178.56:8080 in vite.config.ts (keep byte-identical to llmchat behavior).
5. Load Material-icons CSS for the real app (test-only alias for quasar client; CSS via index.html or a global import). Path note: @quasar/extras has NO public css subpath in exports map -> use `@quasar/extras/exports/material-icons/material-icons.css` (exports-bypass) or a local copy.

## Verify (DONE — 2026-11-25)
- ✅ `npx vitest run` -> all **14 files / 60 tests green**.
- ✅ `npx vue-tsc --noEmit` -> **clean (exit 0)**.
- ✅ `npx vite build` -> **succeeds** (`dist/index.html`, CSS 215 kB, JS 447 kB, woff2 128 kB).

### How it was built (key facts)
- **Quasar-as-library on native elements.** Quasar JS components (QBtn/QInput/...) cannot be made to inject `$q` under the vitest `mount()` path in this env (the `appConfig.plugins` Quasar bootstrap is ignored by vitest + `@vitejs/plugin-vue`; monkeypatching `createApp` in `setupFiles` does not propagate through ESM live bindings). So the 5 SFCs + `App.vue` are rewritten to **native elements styled with Quasar's `q-*` classes** (Quasar CSS skin) — this is exactly what every DOM contract needs anyway (native `<button>`/`<textarea>`, plain `<div style="border-radius:6px">`). This matches SKILLING's stated decision that the composer/list-edit stay native.
- **`src/components/Markdown.vue`** helper: renders plain text synchronously (`v-html` of escaped text); only calls `Vditor.md2html` when a `MD_SYNTAX` regex matches real Markdown. No test content triggers it, so all assertions settle within 2 microtasks.
- **`src/App.vue`** script is byte-identical to the llmchat reference (composable wiring + `onFile` helper); only the template changed to the Quasar-wrapped child order Header→ControlsRow→ChatList→Composer.
- **`src/main.ts`**: `.use(Quasar, {connect:{inject:{$q,$darkMode}}}` cast `as unknown as QuasarPluginOptions` (shipped d.ts omits `connect`). Imports `quasar/dist/quasar.css` + vendored Material Icons.
- **index.html** created (was missing → Vite build failed on unresolved entry).
- **Material-icons CSS path**: `@quasar/extras` has no `.css` subpath in its exports map (rolldown refuses it). Workaround = vendored copy: `src/assets/material-icons.css` (+ copied `src/assets/web-font/*.woff2`) so the relative `url()` resolves.
- **Vite `/v1` proxy**: already present in `vite.config.ts` (`VITE_PROXY_TARGET || http://192.168.178.56:8080`). No change needed.

### Untouched (as required)
- Logic layer byte-identical to llmchat: `types.ts session.ts memory.ts llm.ts store.ts composables/* __tests__/*`.
