import type { AppKey } from '../i18n/app'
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
// The 8 rows keep the labels, icons and handlers Header.vue carried: the move changes the
// SURFACE only, and the en strings (and so the suites that match them verbatim) are untouched.

export interface MenuHandlers {
  newNow: () => void
  clearSession: () => void
  fork: (isSel?: boolean) => void
  remove: () => void
  restore: () => void
  exportAll: () => void
  /** The Import row is an opening, not a press: this clicks the hidden file input. */
  importNow: () => void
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
  ]
  const context: MenuItem[] = [
    { label: t('removeFromContext'), icon: 'remove_circle', command: h.remove },
    { label: t('restoreFromContext'), icon: 'undo', command: h.restore },
  ]
  const view: MenuItem[] = [
    { label: t('exportAll'), icon: 'download', command: h.exportAll },
    { label: t('importSession'), icon: 'upload', command: h.importNow },
  ]
  return [
    { label: t('sessionGroup'), icon: 'account_circle', items: session },
    { label: t('contextGroup'), icon: 'layers', items: context },
    { label: t('viewGroup'), icon: 'visibility', items: view },
  ]
}
