# Task status: Vditor composer + inline-edit — COMPLETED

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

## Short prompt to resume next session
"Finish the Vditor inline-edit work: update the App.vue comment, add `.vditor-composer-vditor` + `.msg-edit .vditor-edit` CSS, then run `npx vue-tsc --noEmit` and `npx vitest run` and commit."
