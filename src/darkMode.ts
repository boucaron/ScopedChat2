// Day/night at boot -- the NoteNode practice reused (ported 2026-12-16 from
// NoteNode's `useLayoutPanels.ts` `prefersDarkAtBoot` and `vditorConfig.ts`
// `editorTheme`). The app asks the browser ONE question at page load:
// does the OS report `prefers-color-scheme: dark`? If YES, the app boots in
// its night face (Quasar's `body--dark` + Vditor `theme: 'dark'`, which is
// what makes mermaid render with its dark palette). If NO -- no reader, a
// throw, a non-boolean answer -- the answer is FALSE, the light face: the
// decision fails safe to the same state a node/SSR run sees. Follow is at
// BOOT only (NoteNode's own ruling): an OS that flips mid-session is not
// chased -- a reload moves the app.
//
// ONE OWNER OF ONE FACT (the NoteNode uiStore pattern, condensed): `isDark`
// below is the single day/night flag. `main.ts` seeds it once at boot; the
// header toggle moves it through the two writers below (`setDayMode` /
// `setNightMode` -- mirrors of NoteNode's menu handlers), and each writer
// moves Quasar's Dark plugin with it, so the `body--dark` class is never
// hand-pushed alongside the plugin (the shape NoteNode wrote its store to
// end). `VEditor.vue` watches the flag and re-themes live Vditor instances.
//
// 17 Dec 2026 (row A slice 2): the "header toggle" above became a PAIR of View
// rows in the menu bar (Day Mode / Night Mode, src/ui/menuGroups.ts). The flag,
// the two writers and everything they move stand exactly as written here --
// only the surface that presses them changed.

import { ref } from 'vue'
import { Dark } from 'quasar'

/** The single day/night flag. False is the shipped default face. */
export const isDark = ref(false)

/** Night writer: flag + Quasar's Dark plugin move together. */
export function setNightMode(): void {
  isDark.value = true
  Dark.set(true)
}

/** Day writer: the mirror. */
export function setDayMode(): void {
  isDark.value = false
  Dark.set(false)
}

/** The query Quasar's own Dark plugin asks. Copied as a VALUE, not reached
 *  through a framework call (NoteNode copies the same value from
 *  quasar/src/plugins/dark/Dark.js). */
export const PREFERS_DARK_QUERY = '(prefers-color-scheme: dark)'

/** A reader for that query, handed in so a test can answer YES, NO, NOTHING
 *  or BROKEN without a browser. */
export type PreferredDarkReader = () => { matches: boolean }

/** TRUE only when a reader exists, answers, and its `matches` is exactly
 *  true. Everything else answers FALSE. */
export function prefersDarkAtBoot(readPreferredDark?: PreferredDarkReader): boolean {
  if (typeof readPreferredDark !== 'function') {
    return false
  }

  try {
    return readPreferredDark().matches === true
  } catch {
    return false
  }
}

/** Vditor's theme for the flag -- the mapping NoteNode runs for its editor. */
export function editorTheme(isDark: boolean): 'dark' | 'classic' {
  return isDark ? 'dark' : 'classic'
}
