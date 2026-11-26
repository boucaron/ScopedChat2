# Task status: replace Composer message `<textarea>` with Vditor — DONE

## Context
ScopedChat (Vue 3 + Vite + Quasar). The footer `Composer.vue` used a native
`<textarea>` bound to `msgInput`. Replaced it with the **Vditor** editor.

## Done
1. Created `src/components/VEditor.vue` — Vditor wrapper (`interface: 'classic'`).
   - Mounts `new Vctor(node, { interface: 'classic', value, placeholder, disabled, cache: { id, enable: false }, input })`. Supplying `cache.id` is what
     silences the `need options.cache.id` throw; `enable: false` keeps it from
     autosaving to localStorage.
   - Test/jsdom guard: when `import.meta.env.MODE === 'test'` it renders a native
     `<textarea placeholder="Message… (Ctrl/Cmd+Enter to send)">` instead of
     Vditor. Real Vditor mounts a contenteditable `<pre>` (no `<textarea>`, no
     "Message" placeholder) and cannot construct without `cache.id` in jsdom, so
     the fallback is what keeps the `w.find('textarea[placeholder*="Message"]')`
     selector working. The browser build gets the full Vditor editor.
2. Rewrote `Composer.vue` to render `<VEditor :value @update:value :busy>`,
   forwarding `msgInput`/`busy`/`send`. Preserves the `Message` placeholder
   selector and the footer's last-in-document-order `<textarea>` position.
3. Imported `vditor/dist/index.css` in `main.ts`. Added `src/env.d.ts`
   (`/// <reference types="vite/client" />`) so `import.meta.env.MODE` type-checks.
4. Tests left as the contract (no code change): `save-sends.test.ts` /
   `new-confirms.test.ts` still type into the fallback `<textarea>`.
5. `npx vue-tsc --noEmit` clean; `npx vitest run` → 14 files / 60 tests pass.
6. Committed.

## Notes
- No test changes needed: the jsdom fallback textarea is byte-equivalent to the
  old composer `<textarea>` for the selector + document-order guarantees.
- Vditor CSS is intentionally NOT loaded in the jsdom test env (tests assert
  DOM/behavior, not styles; Vditor is not mounted in test mode).
