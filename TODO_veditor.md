# Task status: Vditor composer + inline-edit — in progress (theme wiring done, commit pending)

Committed: `826cf54` (replaced composer `<textarea>` with VEditor, tests green).

## Done this session (finish, commit `f0d3c7a`-equivalent)
1. `src/components/VEditor.vue` — rewritten to be reusable (composer + inline-edit):
   - New props `mountClass`, `nativeClass` (defaults stay composer-specific).
   - **Minimalist**: `toolbar: []` drops the top formatting bar, and a scoped
     `:deep(.vditor-toolbar) { display: none !important }` hides the leftover
     empty `.vditor-toolbar` (it still renders a bottom border).
   - jsdom fallback (`import.meta.env.MODE === 'test'`) → native `<textarea>`;
     browser → real Vditor.
   - **Fix:** the uncommitted rewrite had accidentally dropped the two imports
     (`import { ref, watch, onMounted, onBeforeUnmount } from 'vue'` and
     `import Vctor from 'vditor'`); restored them so `vue-tsc`/`vitest` are green.
2. `src/components/ChatList.vue` — replaced the inline-edit `<textarea>` with
   `<VEditor :value="editDraft" @update:value="emit('update:editDraft', $event)"
   placeholder="Type to edit…" mountClass="vditor-edit" nativeClass="vditor-edit-native" />`.
   Removed the now-unused `onEditInput`. The edit box carries **no "Message"**
   placeholder so the composer's `w.find('textarea[placeholder*="Message"]')`
   stays unique; the edit box stays the FIRST `<textarea>` for `w.find('textarea')`.
3. **App.vue comment** — updated to state: only the COMPOSER gets the "Message"
   placeholder; the inline-edit VEditor does **not** (so the selector stays
   unique), and both fall back to a native `<textarea>` in jsdom.
4. **CSS** (`src/styles/app.css`): added browser sizing for the Vditor mount
   nodes — `.vditor-composer-vditor` (`flex:1; min-height:40px`, fills the footer
   flex row) and `.msg-edit .vditor-edit` (full width, min-height 60px). The old
   `.native-composer textarea` / `.msg-edit textarea` rules now cover only the
   jsdom fallback. Not covered by tests.
5. Checks: `npx vue-tsc --noEmit` clean; `npx vitest run` → 60 passed / 14 files
   green (save-sends / new-confirms / modify-* / fork-* still type via `textarea`).

## Dark / day theme for the Vditor editor (footer + inline-edit)
6. `src/components/VEditor.vue` — the app's dark mode lives only in the
   `body--dark` class on `<body>` (Quasar's Dark plugin); viditor instead keys
   its dark palette off a `vditor--dark` class on its root element (`setTheme`
   reacts to `options.theme === 'dark'`). Wired the editor to the app's theme:
   - resolve `isDark = document.body.classList.contains('body--dark')` and pass
     `theme: isDark() ? 'dark' : 'classic'` at mount, so the editor shows the
     correct day (classic) or night (`vditor--dark`) palette.
   - a `MutationObserver` on `document.body` toggles the `vditor--dark` class on
     the viditor root (the `.vditor` child of the mount node) live, so toggling
     dark mode re-skins the editor without a re-mount. Observer disconnected in
     `onBeforeUnmount`.
   - Access the root via `mountNode.value.querySelector('.vditor')` (the default
     `Vctor` instance type does not expose `.element`).
   - The mount-node CSS already keys off the app's `--sc-*` vars (which swap with
     `body--dark`), so it stays consistent; viditor's inner root covers it.
   This applies to BOTH editors since they share VEditor.

## Short prompt to resume next session
"Apply dark/day style correctly on the Vditor footer editor (match body--dark), run vue-tsc + vitest, commit."

Checks: vue-tsc clean, vitest 60/60 green.
