import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import type { Msg } from '../memory'
import App from '../App.vue'

// Row A slice 1 pin. NoteNode pins its bar by group order and row content
// (frontend/notenode-app/src/features/ui/useMenu.test.ts); this pins the same claims
// about the native bar, in this app's simpler case: three groups in the fixed order
// Session / Context / View, fixed rows per group, 0 more than one group open at a time,
// aria-expanded tracks the open group, and Escape closes it. 0 command is pressed here --
// the bar is tested as a surface; the commands it forwards (New / Fork) are pressed by
// fork-session-switch / new-confirms / fork-carries-whole-session, which click through it.
vi.mock('../llm', () => ({
  streamChat: vi.fn(async (_ep: string, _msgs: Msg[], onDelta: (d: string) => void) => { onDelta('reply') }),
}))

let _store: Record<string, string> = {}
const mem = {
  getItem: (k: string) => k in _store ? _store[k] : null,
  setItem: (k: string, v: unknown) => { _store[k] = String(v) },
  removeItem: (k: string) => { delete _store[k] },
  clear: () => { _store = {} },
  key: (i: number) => Object.keys(_store)[i] || null,
  length: 0,
}
Object.defineProperty(globalThis, 'localStorage', { value: mem, configurable: true })

const texts = (w: VueWrapper, selector: string): string[] =>
  w.findAll(selector).map((n) => (n.element.textContent ?? '').trim())

const openGroup = async (w: VueWrapper, label: string) => {
  const gb = w.findAll('button.menu-group-btn').find((n) => (n.element.textContent ?? '').trim() === label)
  if (!gb) throw new Error('no group button: ' + label)
  await gb.trigger('click')
}

const expanded = (w: VueWrapper): (string | null)[] =>
  w.findAll('button.menu-group-btn').map((n) => n.element.getAttribute('aria-expanded'))

describe('Menu bar (row A slice 1): groups, rows, disclosure', () => {
  beforeEach(() => { try { localStorage.clear() } catch {} })

  it('carries the three groups in the order Session / Context / View', () => {
    const w = mount(App)
    expect(texts(w, 'button.menu-group-btn')).toEqual(['Session', 'Context', 'View'])
    expect(w.find('nav[aria-label="Menu"]').exists()).toBe(true)
    // Every group starts shut.
    expect(expanded(w)).toEqual(['false', 'false', 'false'])
  })

  it('Session holds New / Clear / Fork / Fork selection, Context the context pair, View Export / Import', async () => {
    const w = mount(App)
    await openGroup(w, 'Session')
    expect(texts(w, '[role="menuitem"]')).toEqual(['New', 'Clear', 'Fork', 'Fork selection'])
    await openGroup(w, 'Context')
    expect(texts(w, '[role="menuitem"]')).toEqual(['Remove from context', 'Restore from context'])
    await openGroup(w, 'View')
    expect(texts(w, '[role="menuitem"]')).toEqual(['Export', 'Import'])
  })

  it('opens one group at a time, and aria-expanded says which one is open', async () => {
    const w = mount(App)
    await openGroup(w, 'Session')
    expect(expanded(w)).toEqual(['true', 'false', 'false'])
    // Pressing another group moves the open one (the panel is v-if, so shut means absent).
    await openGroup(w, 'Context')
    expect(expanded(w)).toEqual(['false', 'true', 'false'])
    expect(w.findAll('[role="menuitem"]').length).toBe(2)
    // Pressing the open group again closes it.
    await openGroup(w, 'Context')
    expect(expanded(w)).toEqual(['false', 'false', 'false'])
    expect(w.findAll('[role="menuitem"]').length).toBe(0)
  })

  it('Escape closes the open group', async () => {
    const w = mount(App)
    await openGroup(w, 'Session')
    expect(w.findAll('[role="menuitem"]').length).toBe(4)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await new Promise((r) => setTimeout(r, 0))
    expect(w.findAll('[role="menuitem"]').length).toBe(0)
    expect(expanded(w)).toEqual(['false', 'false', 'false'])
  })
})
