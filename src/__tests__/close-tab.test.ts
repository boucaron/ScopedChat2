import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import type { Msg } from '../memory'
import App from '../App.vue'
import { appLocale } from '../i18n/app'

// The Close-tab suite (17 Dec 2026, the owner's word "What is missing now is a close on
// a session for a given tab, add a menu entry, with a validation dialog"): the Session
// group's Close tab row raises CloseTabDialog.vue BEFORE anything leaves the store.
// This pins: the row exists and raises the dialog naming the ACTIVE tab with the pill's
// own label; Cancel changes 0 byte; CONFIRM removes the session from localStorage, drops
// the tab, and moves the active tab to its NEIGHBOR; closing the LAST tab lands on one
// fresh empty tab (the boot state); and the DRAWER's row raises the SAME dialog (one
// builder, both surfaces -- the About habit).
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

const flush = async () => { await Promise.resolve(); await Promise.resolve() }

const texts = (w: VueWrapper, selector: string): string[] =>
  w.findAll(selector).map((n) => (n.element.textContent ?? '').trim())

const seed = (sessions: Record<string, unknown>, active: string) => {
  mem.setItem('fcp_sessions', JSON.stringify(sessions))
  mem.setItem('fcp_active', active)
}
const seededTwo = () => seed({
  s_1: { id: 's_1', parent_id: null, system: '', title: 'First Session', items: [] },
  s_2: { id: 's_2', parent_id: null, system: '', title: 'Second Session', items: [] },
}, 's_2')
const seededOne = () => seed({
  s_1: { id: 's_1', parent_id: null, system: '', title: 'Only Session', items: [] },
}, 's_1')

const openBarGroup = async (w: VueWrapper, label: string) => {
  const gb = w.findAll('.menu-bar button.menu-group-btn').find((n) => (n.element.textContent ?? '').trim() === label)
  if (!gb) throw new Error('no bar group: ' + label)
  await gb.trigger('click')
}
const pressBarRow = async (w: VueWrapper, label: string) => {
  const row = w.findAll('.menu-bar [role="menuitem"]').find((n) => (n.element.textContent ?? '').trim() === label)
  if (!row) throw new Error('no bar row: ' + label)
  await row.trigger('click')
}
const openDrawerGroup = async (w: VueWrapper, label: string) => {
  const head = w.findAll('.menu-drawer-body > .q-expansion-item > div > .q-item')
    .find((n) => (n.find('.q-item__label').text() ?? '').trim() === label)
  if (!head) throw new Error('no drawer group: ' + label)
  await head.trigger('click')
}
const pressDrawerLeaf = async (w: VueWrapper, label: string) => {
  const row = w.findAll('.menu-drawer-body .q-list--dense > .q-item')
    .find((n) => (n.element.querySelector('.q-item__section--main')?.textContent ?? '').trim() === label)
  if (!row) throw new Error('no drawer leaf: ' + label)
  await row.trigger('click')
}

const storedIds = (): string[] => Object.keys(JSON.parse(mem.getItem('fcp_sessions') || '{}'))

describe('Close tab (Session row + validation dialog)', () => {
  beforeEach(() => {
    try { localStorage.clear() } catch {}
    appLocale.value = 'en_US'
  })

  it('the row raises the dialog, and the dialog names the active tab with the pill label', async () => {
    seededTwo()
    const w = mount(App)
    await openBarGroup(w, 'Session')
    await pressBarRow(w, 'Close tab')
    await flush()
    const dialog = w.find('.closetab-dialog')
    expect(dialog.exists()).toBe(true)
    // Active tab is s_2 -- the dialog spells its stored title, the same words the pill wears.
    expect(texts(w, '.closetab-name')[0]).toBe('Second Session')
    // The store stands UNTOUCHED while the dialog is open -- the act waits for confirm.
    expect(storedIds()).toEqual(['s_1', 's_2'])
    await w.find('.closetab-cancel').trigger('click')
  })

  it('Cancel shuts the dialog and changes 0 byte: both tabs, both sessions, same active', async () => {
    seededTwo()
    const w = mount(App)
    await openBarGroup(w, 'Session')
    await pressBarRow(w, 'Close tab')
    await flush()
    await w.find('.closetab-cancel').trigger('click')
    expect(w.find('.closetab-dialog').exists()).toBe(false)
    expect(w.findAll('.tab-strip [role="tab"]').length).toBe(2)
    expect(storedIds()).toEqual(['s_1', 's_2'])
    expect(mem.getItem('fcp_active')).toBe('s_2')
  })

  it('an outside tap on the backdrop cancels too (the About habit)', async () => {
    seededTwo()
    const w = mount(App)
    await openBarGroup(w, 'Session')
    await pressBarRow(w, 'Close tab')
    await flush()
    await w.find('.closetab-backdrop').trigger('click')
    expect(w.find('.closetab-dialog').exists()).toBe(false)
    expect(storedIds()).toEqual(['s_1', 's_2'])
  })

  it('CONFIRM removes the session for good, drops the tab, and the active tab lands on its neighbor', async () => {
    seededTwo()
    const w = mount(App)
    await openBarGroup(w, 'Session')
    await pressBarRow(w, 'Close tab')
    await flush()
    await w.find('.closetab-confirm').trigger('click')
    await flush()
    expect(w.find('.closetab-dialog').exists()).toBe(false)
    // Store proof: s_2 is gone; the active pointer moved to its neighbor, s_1.
    expect(storedIds()).toEqual(['s_1'])
    expect(mem.getItem('fcp_active')).toBe('s_1')
    // TabBar proof: one tab left, wearing the FIRST session's label, aria-selected.
    const tabs = w.findAll('.tab-strip [role="tab"]')
    expect(tabs.length).toBe(1)
    expect(tabs[0].text().trim()).toBe('First Session')
    expect(tabs[0].attributes('aria-selected')).toBe('true')
  })

  it('closing the LAST standing tab lands on the boot state: exactly one fresh empty tab', async () => {
    seededOne()
    const w = mount(App)
    await openBarGroup(w, 'Session')
    await pressBarRow(w, 'Close tab')
    await flush()
    await w.find('.closetab-confirm').trigger('click')
    await flush()
    // The seeded session is gone; ensure() created exactly one NEW one (different id).
    const ids = storedIds()
    expect(ids.length).toBe(1)
    expect(ids[0]).not.toBe('s_1')
    expect(mem.getItem('fcp_active')).toBe(ids[0])
    const tabs = w.findAll('.tab-strip [role="tab"]')
    expect(tabs.length).toBe(1)
    expect(tabs[0].text().trim()).toBe('Session 1')
  })

  it('the DRAWER Close tab row raises the SAME dialog (one builder, both surfaces)', async () => {
    seededTwo()
    const w = mount(App)
    await w.find('button.menu-drawer-toggle').trigger('click')
    await openDrawerGroup(w, 'Session')
    await pressDrawerLeaf(w, 'Close tab')
    await flush()
    expect(w.find('.closetab-dialog').exists()).toBe(true)
    expect(texts(w, '.closetab-name')[0]).toBe('Second Session')
    await w.find('.closetab-cancel').trigger('click')
    expect(w.find('.closetab-dialog').exists()).toBe(false)
    expect(storedIds()).toEqual(['s_1', 's_2'])
  })
})
