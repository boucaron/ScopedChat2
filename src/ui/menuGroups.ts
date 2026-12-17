import { LOCALE_NAMES, useAppLocale } from '../i18n/app'
import type { AppKey, AppLocale } from '../i18n/app'
import { setDayMode, setNightMode } from '../darkMode'
import type { MenuGroup, MenuItem } from './menuModel'

// The grouping, NoteNode's habit (its builders live in src/features/ui/menuGroups.ts and
// menuGroupsScreenAndSession.ts there): named groups, each a fixed-order list of rows, each
// row a label + an icon + a command -- and a suite pins the order (there: useMenu.test.ts;
// here: src/__tests__/menu-bar.test.ts).
//
// WHICH ROW SITS IN WHICH GROUP is this hand's ruling, 17 Dec 2026 -- row A arrived as a
// recommended shape with the groups named (Session / Context / View) but the rows unmoved
// into them, so the split is written here and open to the owner's restack:
//   Session -- what a session IS: New, Clear, Fork, Fork selection.
//   Context -- what goes into the prompt: Remove from context, Restore from context.
//   View -- what you do with the session AS SEEN DATA: Export and Import today; Day/Night
//     and the language picker join them in slice 2, as NoteNode's own View group holds
//     dayMode / nightMode / language (measured at menuGroupsScreenAndSession.ts:109-157).
// Group icons follow NoteNode's where it has the group: 'account_circle' for Session (its
// menuGroupsScreenAndSession.ts:326), 'visibility' for View (:110). Context has no NoteNode
// counterpart (it is this app's own group), so 'layers' is this hand's pick.
//
// SLICE 2 LANDED THE SAME DAY (17 Dec 2026): Day Mode / Night Mode rows and the Language
// opening (its nine children) joined View, and LanguageSwitch.vue was taken out of the tree
// with them -- the native names below are the ones that select carried. The two flip commands
// call the darkMode.ts writers directly, the way NoteNode writes its language commands in
// this file rather than as handler members (its ruling: the i18n/locale module owns the
// locale fact; here that module is src/i18n/app.ts).
//
// The 8 rows keep the labels, icons and handlers Header.vue carried: the move changes the
// SURFACE only, and the en strings (and so the suites that match them verbatim) are untouched.

// Native name order, copied from LanguageSwitch.vue before it was taken out:
// German first, Chinese last.
const LOCALE_ORDER: AppLocale[] = [
  'de_DE',
  'en_US',
  'es_ES',
  'fr_FR',
  'ja_JP',
  'ko_KR',
  'pt_BR',
  'ru_RU',
  'zh_CN',
]

export interface MenuHandlers {
  newNow: () => void
  clearSession: () => void
  fork: (isSel?: boolean) => void
  remove: () => void
  restore: () => void
  /** THE SELECTION PAIR (17 Dec 2026, owner's ordered ask "let's add a Select All/
   *  Unselect All", the hand's option A at his "Your pick is right"): fill / empty the
   *  checkbox set the two context rows above consume. */
  selectAll: () => void
  unselectAll: () => void
  exportAll: () => void
  /** The Import row is an opening, not a press: this clicks the hidden file input. */
  importNow: () => void
  /** The About row (17 Dec 2026, the owner's word "do it" on the About-dialog ask): this
   *  raises the App.vue dialog flag -- the row itself shows nothing but the dialog. */
  aboutNow: () => void
  /** The Close tab row (17 Dec 2026, the owner's word "...add a menu entry, with a
   *  validation dialog"): raises the App.vue Close-tab flag; the removal itself waits
   *  for the dialog's confirm (CloseTabDialog.vue -> useSession.closeSession). */
  closeTabNow: () => void
}

export function buildMenuGroups(
  t: (key: AppKey) => string,
  h: MenuHandlers,
): MenuGroup[] {
  const session: MenuItem[] = [
    { label: t('newSession'), icon: 'add', command: h.newNow },
    { label: t('clearSession'), icon: 'delete', command: h.clearSession },
    { label: t('forkSession'), icon: 'fork_right', command: () => h.fork(false) },
    { label: t('forkSelection'), icon: 'fork_right', command: () => h.fork(true) },
    // THE CLOSE TAB ROW (17 Dec 2026, the owner's word "What is missing now is a close on
    // a session for a given tab, add a menu entry, with a validation dialog"): last in
    // Session -- the group that owns what a session IS also owns its end. The row itself
    // only raises the validation dialog; 0 store work happens here.
    { label: t('closeTab'), icon: 'close', command: h.closeTabNow },
  ]
  const context: MenuItem[] = [
    { label: t('removeFromContext'), icon: 'remove_circle', command: h.remove },
    { label: t('restoreFromContext'), icon: 'undo', command: h.restore },
    // THE SELECTION PAIR, last in Context (owner's word, option A: beside the rows that
    // consume the selection -- menus are transient, so 0 screen height is spent).
    { label: t('selectAll'), icon: 'select_all', command: h.selectAll },
    { label: t('unselectAll'), icon: 'deselect', command: h.unselectAll },
  ]
  const { setLocale } = useAppLocale()
  const view: MenuItem[] = [
    { label: t('exportAll'), icon: 'download', command: h.exportAll },
    { label: t('importSession'), icon: 'upload', command: h.importNow },
    // The Day/Night PAIR, not a toggle -- the shape NoteNode's View group holds
    // (menuGroupsScreenAndSession.ts:130-141: 'light_mode' + 'dark_mode', no grey-out,
    // commands through handlers). Here the writers are module-level, so the commands reach
    // for them directly; the flag, the Dark plugin move and the live Vditor re-theme all
    // stand in src/darkMode.ts untouched (16 Dec port).
    { label: t('dayMode'), icon: 'light_mode', command: () => setDayMode() },
    { label: t('nightMode'), icon: 'dark_mode', command: () => setNightMode() },
    // THE LANGUAGE ROW IS AN OPENING, NOT A PRESS (NoteNode R8.3, the owner's word there:
    // "Ok I want a submenu for the languages and you move all inside"): items, no command,
    // the 'translate' glyph, no grey-out -- all four traits measured there (:142-190).
    // Child labels are each language's OWN name, spelled the same whatever language the
    // screen answers in (NoteNode's ruling, and this app's LOCALE_NAMES already obey it);
    // the commands call setLocale here, per the same ownership note as the flip rows.
    {
      label: t('language'),
      icon: 'translate',
      items: LOCALE_ORDER.map((l) => ({
        label: LOCALE_NAMES[l],
        icon: 'translate',
        command: () => setLocale(l),
      })),
    },
    // THE ABOUT ROW (17 Dec 2026, the owner's word "do it" on the About-dialog ask): a leaf,
    // last in View, the 'info' glyph; the command raises the App.vue flag and the dialog
    // itself lives in AboutDialog.vue. One row, both surfaces -- the bar and the drawer
    // render this same builder. NoteNode's precedent measured this day: its About opens
    // from a menu thunk (showAboutDialog) into a small titled dialog with a version line
    // and a Close (AboutDialog.vue:1-22 there).
    { label: t('about'), icon: 'info', command: h.aboutNow },
  ]
  return [
    { label: t('sessionGroup'), icon: 'account_circle', items: session },
    { label: t('contextGroup'), icon: 'layers', items: context },
    { label: t('viewGroup'), icon: 'visibility', items: view },
  ]
}
