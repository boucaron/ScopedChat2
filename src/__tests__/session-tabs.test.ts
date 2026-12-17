import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import type { Msg } from '../memory'
import App from '../App.vue'

// The session mechanism is ONE PAGE + TABS (17 Dec 2026, session-mechanic act):
// one tab per stored session, click = switch, 0 extra windows. This suite
// replaces fork-session-switch.test.ts (the Previous/Next buttons are gone) and
// new-confirms.test.ts (New asks nothing -- the current session survives as a
// tab of its own).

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
interface TestW {
  find(sel: string): any
  findAll(sel: string): any[]
}
const items = (w: TestW) => w.findAll('[style*="border-radius: 6px"]').map((d: any) => d.element.textContent.trim())
const clickText = async (w: TestW, text: string) => {
  const node = [...w.findAll('button')].find((b: any) => b.element.textContent.trim() === text)
  await node.trigger('click'); await flush()
}
const clickMenu = async (w: TestW, group: string, item: string) => {
  const gb = [...w.findAll('button')].find((b) => b.element.textContent.trim() === group)
  await gb.trigger('click'); await flush()
  const mi = [...w.findAll('[role="menuitem"]')].find((b) => b.element.textContent.trim() === item)
  await mi.trigger('click'); await flush()
}
const tabs = (w: TestW) => w.findAll('[role="tab"]')
const clickAria = async (w: TestW, label: string) => {
  const node = [...w.findAll('button')].find((b: any) => b.element.getAttribute('aria-label') === label)
  await node.trigger('click'); await flush()
}
const clickTab = async (w: TestW, label: string) => {
  const t = tabs(w).find((t: any) => t.element.textContent.trim() === label)
  await t.trigger('click'); await flush()
}

describe('session tabs (one page, click to switch)', () => {
  beforeEach(() => { try { localStorage.clear() } catch {} })

  it('one tab per session: New adds a tab, clicking a tab restores its content', async () => {
    const w = mount(App)
    await w.find('textarea[placeholder*="Message"]').setValue('session A')
    await clickText(w, 'Send')
    expect(items(w).join('|')).toContain('session A')
    expect(tabs(w)).toHaveLength(1)
    expect(tabs(w)[0].text().trim()).toBe('session A')
    expect(tabs(w)[0].attributes('aria-selected')).toBe('true')

    // New: a fresh empty session, as a SECOND tab on the same page.
    await clickMenu(w, 'Session', 'New')
    expect(tabs(w)).toHaveLength(2)
    expect(tabs(w)[1].text().trim()).toBe('Session 2')
    expect(tabs(w)[1].attributes('aria-selected')).toBe('true')
    expect(tabs(w)[0].attributes('aria-selected')).toBe('false')
    expect(items(w).join('|')).not.toContain('session A')

    // Click back: the first tab's content is exactly where it was.
    await clickTab(w, 'session A')
    expect(items(w).join('|')).toContain('session A')
    expect(tabs(w)[0].attributes('aria-selected')).toBe('true')
  })

  it('New stays on the page: 0 window.open, 0 confirm, and the old session lives on', async () => {
    const openSpy = vi.fn()
    const openOrig = window.open
    window.open = openSpy as unknown as typeof window.open
    const confirmSpy = vi.fn(() => true)
    const confirmOrig = window.confirm
    window.confirm = confirmSpy

    const w = mount(App)
    await w.find('textarea[placeholder*="Message"]').setValue('keep me')
    await clickText(w, 'Send')
    await clickMenu(w, 'Session', 'New')

    expect(openSpy).not.toHaveBeenCalled()
    expect(confirmSpy).not.toHaveBeenCalled()
    const store = JSON.parse(localStorage.getItem('fcp_sessions') as string) as Record<string, { items: Array<{ content: string }> }>
    expect(Object.keys(store)).toHaveLength(2)
    expect(Object.values(store).some(s => s.items.some(i => i.content === 'keep me'))).toBe(true)

    window.open = openOrig
    window.confirm = confirmOrig
  })

  it('rename lands on the tab, persists in the store, and survives new messages', async () => {
    const w = mount(App)
    await w.find('textarea[placeholder*="Message"]').setValue('session A')
    await clickText(w, 'Send')

    // Double-click the tab -> inline input; type + Enter saves.
    await tabs(w)[0].trigger('dblclick')
    await flush()
    const input = w.find('.tab-rename-input')
    expect(input.exists()).toBe(true)
    await input.setValue('My title')
    await input.trigger('keydown.enter')
    await flush()
    expect(tabs(w)[0].text().trim()).toBe('My title')
    const activeId = mem.getItem('fcp_active') as string
    const store = JSON.parse(localStorage.getItem('fcp_sessions') as string) as Record<string, { title?: string }>
    expect(store[activeId].title).toBe('My title')

    // A later message must not wipe the title (the deep save carries it).
    await w.find('textarea[placeholder*="Message"]').setValue('more')
    await clickText(w, 'Send')
    expect(tabs(w)[0].text().trim()).toBe('My title')
  })

  it('the pencil renames the active tab; Esc cancels; clearing falls back to the derived label', async () => {
    const w = mount(App)
    await w.find('textarea[placeholder*="Message"]').setValue('session A')
    await clickText(w, 'Send')

    // Pencil (aria-label) opens the rename on the active tab; Esc closes it.
    await clickAria(w, 'Rename tab')
    expect(w.find('.tab-rename-input').exists()).toBe(true)
    await w.find('.tab-rename-input').trigger('keydown.esc')
    await flush()
    expect(w.find('.tab-rename-input').exists()).toBe(false)
    expect(tabs(w)[0].text().trim()).toBe('session A')

    // Open again, clear the text, Enter: the title is gone, the derived label is back.
    await clickAria(w, 'Rename tab')
    await w.find('.tab-rename-input').setValue('')
    await w.find('.tab-rename-input').trigger('keydown.enter')
    await flush()
    expect(tabs(w)[0].text().trim()).toBe('session A')
    const activeId = mem.getItem('fcp_active') as string
    const store = JSON.parse(localStorage.getItem('fcp_sessions') as string) as Record<string, { title?: string }>
    expect(store[activeId].title).toBeUndefined()
  })

  it('the active tab is asked into view when it moves (the mobile focus assist)', async () => {
    // jsdom ships no scrollIntoView -- TabBar.vue's guard makes the ask 0 work there.
    // Stub the method on the prototype, RECORD the asks, restore after: the stub proves
    // the ask happens; the scrolling itself is owed to the owner's browser reading.
    const asked: string[] = []
    const orig = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function (this: Element) { asked.push((this.textContent ?? '').trim()) }
    try {
      const w = mount(App)
      await w.find('textarea[placeholder*="Message"]').setValue('session A')
      await clickText(w, 'Send')
      // Second tab through the bar's Session > New: the active tab moves.
      await clickMenu(w, 'Session', 'New')
      // Click back to the first tab: another move, recorded too.
      await clickTab(w, 'session A')
      expect(asked).toContain('session A')
    } finally {
      Element.prototype.scrollIntoView = orig
    }
  })

  it('the strip arrows move the tabs through the scroll API and the pencil stands outside the strip', async () => {
    // jsdom measures 0 everywhere -- give the strip real widths, stub scrollBy, and drive
    // the arrow state through the strip's own scroll event. Restore after: 0 leakage.
    const steps: number[] = []
    const byOrig = Element.prototype.scrollBy
    Element.prototype.scrollBy = function (this: Element, arg?: ScrollToOptions | number) {
      steps.push(typeof arg === 'object' && arg !== null ? Number(arg.left ?? 0) : 0)
    }
    try {
      const w = mount(App)
      await w.find('textarea[placeholder*="Message"]').setValue('session A')
      await clickText(w, 'Send')
      await clickMenu(w, 'Session', 'New')
      const strip = w.find('.tab-strip')
      expect(strip.exists()).toBe(true)
      const el = strip.element as HTMLElement
      Object.defineProperty(el, 'clientWidth', { value: 300, configurable: true })
      Object.defineProperty(el, 'scrollWidth', { value: 900, configurable: true })
      Object.defineProperty(el, 'scrollLeft', { value: 0, configurable: true })
      // The pencil is a SIBLING of the strip, not inside it: visible at any scroll position.
      expect(w.find('.tab-bar > .tab-rename-btn').exists()).toBe(true)
      expect(w.find('.tab-strip > .tab-rename-btn').exists()).toBe(false)
      await strip.trigger('scroll'); await flush()
      const left = w.find('button.tab-scroll-left')
      const right = w.find('button.tab-scroll-right')
      expect(left.attributes('disabled')).toBeDefined()      // 0 scrollLeft -- shut at the start
      expect(right.attributes('disabled')).toBeUndefined()   // 900 > 300 -- room to go right
      await right.trigger('click')
      expect(steps.length).toBe(1)
      expect(steps[0]).toBeGreaterThan(0)
      // Park at the far end (scrollWidth 900 - clientWidth 300): right shut, left awake.
      Object.defineProperty(el, 'scrollLeft', { value: 600, configurable: true })
      await strip.trigger('scroll'); await flush()
      expect(right.attributes('disabled')).toBeDefined()
      expect(left.attributes('disabled')).toBeUndefined()
      await left.trigger('click')
      expect(steps.length).toBe(2)
      expect(steps[1]).toBeLessThan(0)
    } finally {
      Element.prototype.scrollBy = byOrig
    }
  })

  it('a tab carries its FULL name in the title attribute (the long-name tooltip)', async () => {
    const w = mount(App)
    await w.find('textarea[placeholder*="Message"]').setValue('session A')
    await clickText(w, 'Send')
    await tabs(w)[0].trigger('dblclick')
    await flush()
    const long = 'A very long session name that goes well past the old twenty-four character cut'
    await w.find('.tab-rename-input').setValue(long)
    await w.find('.tab-rename-input').trigger('keydown.enter')
    await flush()
    const tab = tabs(w)[0]
    // The tooltip payload is the WHOLE name (title attr), and 0 JS clip is left -- the
    // pill's CSS ellipsis does the visual clipping in the browser only.
    expect(tab.attributes('title')).toBe(long)
    expect(tab.text().trim()).toBe(long)
    expect(tab.text()).not.toContain('...')
  })

  it('the bar carries the logo pinned at its left end, before the strip (17 Dec 2026, owner\'s word)', () => {
    const w = mount(App)
    const bar = w.find('nav.tab-bar').element
    const logo = bar.querySelector('img.tab-logo')
    const strip = bar.querySelector('.tab-strip')
    expect(logo).not.toBeNull()
    expect(strip).not.toBeNull()
    // Same derived 48px copy as the header; alt is the brand constant, 0 i18n.
    expect(logo!.getAttribute('src')).toBe('/icons/logo-48.png')
    expect(logo!.getAttribute('alt')).toBe('ScopedChat2')
    // Document order: the logo stands BEFORE the strip -- pinned outside the scroll area,
    // the pencil's twin at the other end (both variants: the bar carries one shape).
    expect(logo!.compareDocumentPosition(strip!) & 4).toBeTruthy()
  })

  it('0 Previous/Next session buttons survive anywhere', () => {
    const w = mount(App)
    const labels = [...w.findAll('button')].map((b: any) => b.element.getAttribute('aria-label'))
    expect(labels).not.toContain('Previous session')
    expect(labels).not.toContain('Next session')
  })
})
