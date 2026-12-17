import type { Ref } from 'vue'
import type { Session, SessionItem } from '../types'
import { hideItems } from '../session'

/** Fork / remove-restore / New / Clear deps (one-page tab model, 17 Dec 2026). */
export interface UseForkDeps {
  session: Ref<Session>
  selected: Ref<Set<number>>
  createSession: (parentId: string | null, system: string, items?: SessionItem[]) => Session
}

export interface UseForkReturn {
  fork(isSel?: boolean): void
  remove(): void
  restore(): void
  selectAll(): void
  unselectAll(): void
  newNow(): void
  clearSession(): void
}

export function useFork(deps: UseForkDeps): UseForkReturn {
  const { session, selected, createSession } = deps

  // Fork became an IN-STORE COPY (17 Dec 2026 tab act, the owner's word "start"):
  // the copy is a NEW session -- a new tab -- whose parent_id points at its
  // source. No window opens and no payload crosses tabs any more. Fork still
  // copies the WHOLE session (hidden/restorable turns included) so nothing is
  // lost across the branch; hidden stay hidden, excluded via projection.
  // "Fork selection" keeps only the checked turns.
  function fork(isSel: boolean = false) {
    const src = session.value
    const items = src.items.filter(
      it => !isSel || selected.value.has(it.seq)
    ).map(it => ({ ...it }))
    if (isSel && !items.length) { alert('Select items first'); return }
    createSession(src.id, src.system, items)
  }

  function remove() {
    if (!selected.value.size) { alert('Select items first') ; return }
    session.value.items = hideItems(session.value.items, [...selected.value])
    selected.value = new Set<number>()
  }
  // Restore previously removed (hidden) items back into context.
  function restore() {
    if (!selected.value.size) { alert('Select items first') ; return }
    session.value.items = session.value.items.map(it =>
      selected.value.has(it.seq) ? { ...it, hidden: false } : it
    )
    selected.value = new Set<number>()
  }

  // (17 Dec 2026, owner's ordered ask, the hand's option A): the selection pair for
  // the menu's Context group. Select all ticks EVERY item of the active session --
  // hidden ones included: their checkboxes stand enabled in the list today, and
  // 'Restore into context' can only un-hide what is checked. Unselect all empties the
  // set. Selection surface only: 0 item flag moves, 0 wire change.
  function selectAll() {
    selected.value = new Set(session.value.items.map(it => it.seq))
  }
  function unselectAll() {
    selected.value = new Set<number>()
  }

  // New = a fresh empty session = a new tab on the SAME page. 0 confirm: the
  // current session is not lost -- it stays one tab click away (the old confirm
  // guarded a switch that could lose the view; tabs make that moot). 0 window:
  // this is the one page.
  function newNow() { createSession(null, '') }

  function clearSession() {
    if (session.value.items.length && !window.confirm('Clear all messages from the current session?')) return
    session.value.items = []; selected.value = new Set<number>()
  }

  return { fork, remove, restore, selectAll, unselectAll, newNow, clearSession }
}
