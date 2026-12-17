import { ref, computed, watch, onMounted, reactive } from 'vue'
import { newSession } from '../session'
import { loadActive, setActive, getSession, saveSession, listSessions, deleteSession } from '../store'
import type { Ref, ComputedRef } from 'vue'
import type { Session, SessionItem } from '../types'

// Session state: the foundational composable. Owns the header inputs, the reactive
// `session` computed, persistence + ephemeral resets -- and, since 17 Dec 2026 (the
// session-mechanic act, the owner's word "start" on the tab plan), the ONE-PAGE
// model: every session lives in the shared store, every session is a tab of the
// TabBar, and moving between sessions is a tab click on this same page.
// What this act REMOVED, named so the record is complete: the fork-window world --
// `window.open` popups with `#fork=1` / `#new=1` hashes, the isolated `forkStore`
// localStorage namespace (`fcp_fork_store` / `fcp_fork_active`), the one-time
// cross-tab payload (`fcp_fork_pending`), `forkMode` / `forkSig` / `forkActiveId`,
// the in-window create/list/index/setActive family, and the back/forward stepping
// (ForkNav's Previous/Next buttons). Fork became an in-store copy-session whose
// parent_id points at its source; New became a new empty session = a new tab.

export interface UseSessionReturn {
  endpoint: Ref<string>
  sysInput: Ref<string>
  msgInput: Ref<string>
  busy: Ref<boolean>
  activeId: Ref<string | null>
  selected: Ref<Set<number>>
  keyInput: Ref<string>
  modelInput: Ref<string>
  sessionsSig: Ref<number>
  session: ComputedRef<Session>
  ensure(): void
  onModelInput(e: Event): void
  setModel(v: string): void
  onKeyInput(e: Event): void
  clearKey(): void
  clearModel(): void
  createSession(parentId: string | null, system: string, items?: SessionItem[]): Session
  renameSession(id: string, title: string): void
  closeSession(id: string): void
  sessionList(): Session[]
  notifySessions(): void
  resetEphemeral(): void
  sel(seq: number): boolean
  toggle(seq: number): void
}

export function useSession(): UseSessionReturn {
  // VITE_ENDPOINT is only defined at build time (Vite); at runtime in tests it
  // is undefined, so the fallback default is used. import.meta.env is untyped
  // here (vite/client types not included in tsconfig), hence the cast.
  // Portable endpoint: persisted so the built app can point at whatever llama.cpp
  // you have. Precedence: VITE_ENDPOINT (build-time default) > your last-used
  // endpoint > the localhost default. This keeps build-time config meaningful
  // while remembering the user's connection across runs.
  const ENDPOINT_KEY = 'fcp_endpoint'
  const DEFAULT_ENDPOINT = 'http://localhost:8080/v1'
  const envEndpoint = ((import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_ENDPOINT || '').trim()
  const persistedEndpoint = (localStorage.getItem(ENDPOINT_KEY) || '').trim()
  const endpoint = ref(envEndpoint || persistedEndpoint || DEFAULT_ENDPOINT)
  // Persist the endpoint whenever it changes. Trims it, and refills the default
  // when cleared, so the app always has a usable, whitespace-free connection.
  watch(endpoint, (v) => {
    const trimmed = (v || '').trim()
    const next = trimmed || DEFAULT_ENDPOINT
    if (next !== (v || '')) endpoint.value = next   // normalize whitespace / refill default
    localStorage.setItem(ENDPOINT_KEY, endpoint.value)
  })
  const sysInput = ref('')
  const msgInput = ref('')
  const busy = ref(false)
  const activeId = ref(loadActive())
  const selected = ref(new Set<number>())
  const keyInput = ref((localStorage.getItem('apiKey') || '').trim())
  const modelInput = ref((localStorage.getItem('model') || 'Tiel-Coder-35B-A3B-UD-IQ3_XXS').trim())

  // Bumped whenever the stored session SET changes (a session is created, the
  // set is imported). sessionList() reads it, so any caller that calls it inside
  // a computed or a render tracks the set -- that is what re-renders the TabBar.
  const sessionsSig = ref(0)

  function resetEphemeral() { selected.value = new Set<number>() }

  // --- header / key / model inputs ------------------------------------------
  function setModel(v: string) {
    modelInput.value = v
    if (v) localStorage.setItem('model', v)
    else localStorage.removeItem('model')
  }
  function onModelInput(e: Event) {
    setModel((e.target as HTMLInputElement).value)
  }
  function onKeyInput(e: Event) {
    const v = (e.target as HTMLInputElement).value
    keyInput.value = v
    if (v) localStorage.setItem('apiKey', v)
    else localStorage.removeItem('apiKey')
  }
  // Clear a stored value only if it's already filled in (guard against wiping the default).
  function clearKey() {
    if (keyInput.value && !window.confirm('Clear the stored API key?')) return
    keyInput.value = ''
    localStorage.removeItem('apiKey')
  }
  function clearModel() {
    if (modelInput.value && !window.confirm('Clear the stored model?')) return
    modelInput.value = ''
    localStorage.removeItem('model')
  }

  const session = computed<Session>(() => reactive(getSession(activeId.value) || newSession()))

  // item selection helpers (template bindings).
  function sel(seq: number) { return selected.value.has(seq) }
  function toggle(seq: number) {
    if (selected.value.has(seq)) selected.value.delete(seq)
    else selected.value.add(seq)
  }

  function ensure() {
    if (!getSession(activeId.value)) {
      const s = newSession(null, sysInput.value)
      saveSession(s); setActive(s.id); activeId.value = s.id; sessionsSig.value++
    }
    sysInput.value = session.value.system || ''
  }

  /** Create + persist + activate ONE session -- a new tab on the same page.
   *  `parentId` carries lineage (Fork copies point at their source); `items`
   *  arrive already detached (the caller copied), so nothing aliases another
   *  session's array. */
  function createSession(parentId: string | null, system: string, items: SessionItem[] = []): Session {
    const s = newSession(parentId, system)
    s.items = items
    saveSession(s)
    setActive(s.id)
    activeId.value = s.id
    sessionsSig.value++
    return s
  }

  /** Close one tab: its session leaves the store for good (the Close-tab menu row,
   *  17 Dec 2026, the owner's word "add a menu entry, with a validation dialog" -- the
   *  dialog lives in App.vue/CloseTabDialog.vue; this is only the confirmed act).
   *  The active tab moves to its NEIGHBOR in store order (the tab before the closed
   *  one, or the next when the first tab closes). Closing the LAST standing tab lands
   *  on the same state boot sees with 0 sessions: ensure() creates one fresh tab. */
  function closeSession(id: string): void {
    if (!getSession(id)) return
    const idx = listSessions().findIndex((s) => s.id === id)
    deleteSession(id)
    if (id === activeId.value) {
      const rest = listSessions()
      const neighbor = rest.length ? rest[Math.min(Math.max(idx - 1, 0), rest.length - 1)] : null
      if (neighbor) { setActive(neighbor.id); activeId.value = neighbor.id }
      else { activeId.value = null; ensure() }
    }
    sessionsSig.value++
  }

  /** All stored sessions, in store order -- which IS tab order. */
  function sessionList(): Session[] {
    void sessionsSig.value
    return listSessions()
  }

  /** Set (or clear) a tab title. Empty text falls back to the derived label.
   *  When the renamed session is the ACTIVE one, the mutation lands on the
   *  reactive `session` object itself: the deep save-watch ships that object
   *  whole, so writing only the store copy would be overwritten by the next
   *  save of the stale object. */
  function renameSession(id: string, title: string): void {
    const t = title.trim()
    const target = id === activeId.value ? session.value : getSession(id)
    if (!target) return
    if (t) target.title = t
    else delete target.title
    saveSession(target)
    sessionsSig.value++
  }

  /** Tell the TabBar the set changed without creating anything (import). */
  function notifySessions() { sessionsSig.value++ }

  onMounted(() => { ensure() })

  // On active-session switch (a tab click), reset ephemeral UI state (editing
  // reset lives in useEditing, same watch).
  watch(activeId, () => {
    selected.value = new Set<number>(); sysInput.value = session.value.system || ''
  })
  watch(() => session.value.system, v => sysInput.value = v || '')
  watch(sysInput, v => { session.value.system = v })
  watch(session, s => {
    if (!s) return
    saveSession(s)
    // Same signal as a created session: content of a tab can change (first user
    // message -> tab label), so the TabBar recomputes on save too.
    sessionsSig.value++
  }, { deep: true })

  return {
    endpoint, sysInput, msgInput, busy, activeId, selected, keyInput, modelInput,
    sessionsSig, session,
    ensure, onModelInput, setModel, onKeyInput, clearKey, clearModel,
    createSession, renameSession, closeSession, sessionList, notifySessions, resetEphemeral,
    sel, toggle
  }
}
