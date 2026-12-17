import { describe, it, expect, beforeEach, vi } from 'vitest'
import { ref, reactive } from 'vue'
import type { UseForkDeps } from '../composables/useFork'
import { useFork } from '../composables/useFork'
import type { SessionItem } from '../types'

let _s: Record<string, string> = {}
const mem = {
  getItem: (k: string) => k in _s ? _s[k] : null,
  setItem: (k: string, v: unknown) => { _s[k] = String(v) },
  removeItem: (k: string) => { delete _s[k] },
  clear: () => { _s = {} },
}
Object.defineProperty(globalThis, 'localStorage', { value: mem, configurable: true })

// Tab-model deps (17 Dec 2026): Fork = an in-store copy via createSession;
// New = createSession(null, ''). The fork-window family (forkMode, setForkActive,
// createForkSession, forkSessionList, forkIndex) is gone from the interface.
const deps = (): UseForkDeps => ({
  session: ref(reactive({
    id: 's1', parent_id: null, system: 'sys',
    items: [{ seq: 1, role: 'user' as const, content: 'a', hidden: false }],
  })),
  selected: ref(new Set<number>()),
  createSession: vi.fn((_p: string | null, _sys: string, items: SessionItem[] = []) =>
    ({ id: 'new', parent_id: _p, system: _sys, items })),
}) as unknown as UseForkDeps

describe('useFork (one-page tab model)', () => {
  beforeEach(() => { _s = {} })

  it('fork(false) creates an in-store copy session: parent = source, items detached', () => {
    const d = deps()
    const fk = useFork(d)
    fk.fork(false)
    const call = (d.createSession as ReturnType<typeof vi.fn>).mock.calls[0]
    expect(call[0]).toBe('s1')                    // parent_id points at the source
    expect(call[1]).toBe('sys')
    expect((call[2] as SessionItem[])[0].content).toBe('a')
    expect((call[2] as SessionItem[])[0]).not.toBe(d.session.value.items[0])  // detached copy
    // 0 window, 0 cross-tab payload.
    expect(_s['fcp_fork_pending']).toBeUndefined()
  })

  it('fork(true) with an empty selection alerts and creates nothing', () => {
    const alertSpy = vi.fn()
    const origAlert = globalThis.alert
    globalThis.alert = alertSpy
    const d = deps()
    d.selected.value = new Set<number>()
    const fk = useFork(d)
    fk.fork(true)
    expect(alertSpy).toHaveBeenCalledWith('Select items first')
    expect(d.createSession).not.toHaveBeenCalled()
    globalThis.alert = origAlert
  })

  it('fork(true) keeps ONLY the selected turns in the copy', () => {
    const d = deps()
    d.session.value.items = [
      { seq: 1, role: 'user' as const, content: 'a', hidden: false },
      { seq: 2, role: 'user' as const, content: 'b', hidden: false },
    ]
    d.selected.value = new Set([2])
    const fk = useFork(d)
    fk.fork(true)
    const call = (d.createSession as ReturnType<typeof vi.fn>).mock.calls[0]
    const items = call[2] as SessionItem[]
    expect(items.map(i => i.content)).toEqual(['b'])
  })

  it('remove() hides the selected items and clears selection', () => {
    const d = deps()
    d.selected.value = new Set([1])
    const fk = useFork(d)
    fk.remove()
    expect(d.session.value.items[0].hidden).toBe(true)
    expect([...d.selected.value]).toEqual([])
  })

  it('restore() un-hides the selected items', () => {
    const d = deps()
    d.session.value.items[0].hidden = true
    d.selected.value = new Set([1])
    const fk = useFork(d)
    fk.restore()
    expect(d.session.value.items[0].hidden).toBe(false)
  })

  // Selection pair (17 Dec 2026, owner's ordered ask, option A in the menu's Context group).
  it('selectAll() ticks every item of the session, hidden ones included', () => {
    const d = deps()
    d.session.value.items.push({ seq: 2, role: 'assistant' as const, content: 'b', hidden: true })
    const fk = useFork(d)
    fk.selectAll()
    expect([...d.selected.value].sort()).toEqual([1, 2])
  })

  it('unselectAll() empties the selection and moves 0 item flag', () => {
    const d = deps()
    d.selected.value = new Set([1])
    const fk = useFork(d)
    fk.unselectAll()
    expect(d.selected.value.size).toBe(0)
    expect(d.session.value.items[0].hidden).toBe(false)
  })

  it('newNow() creates one empty session with 0 confirm and 0 window.open', () => {
    const confirmSpy = vi.fn(() => true)
    const confirmOrig = globalThis.confirm
    globalThis.confirm = confirmSpy
    const openSpy = vi.fn()
    const openOrig = window.open
    window.open = openSpy as unknown as typeof window.open

    const d = deps()
    const fk = useFork(d)
    fk.newNow()
    expect(d.createSession).toHaveBeenCalledWith(null, '')
    expect(confirmSpy).not.toHaveBeenCalled()
    expect(openSpy).not.toHaveBeenCalled()

    globalThis.confirm = confirmOrig
    window.open = openOrig
  })

  it('clearSession() wipes items; confirms first when there is content', () => {
    const confirmSpy = vi.fn(() => true)
    const confirmOrig = globalThis.confirm
    globalThis.confirm = confirmSpy
    const d = deps()
    const fk = useFork(d)
    fk.clearSession()
    expect(d.session.value.items).toEqual([])
    expect(confirmSpy).toHaveBeenCalledTimes(1)
    globalThis.confirm = confirmOrig
  })

  it('the back/forward API is gone from the returned object', () => {
    const fk = useFork(deps())
    expect((fk as any).prevForkSession).toBeUndefined()
    expect((fk as any).nextForkSession).toBeUndefined()
    expect((fk as any).switchForkSession).toBeUndefined()
  })
})
