import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import type { Msg } from '../memory'
import App from '../App.vue'
import { appLocale } from '../i18n/app'

// The About dialog suite (17 Dec 2026, the owner's word "do it" on the About-dialog ask):
// the row lives in the View group (bar pins in menu-bar.test.ts), the dialog itself is
// AboutDialog.vue. This pins: the bar path opens a dialog that names the injected version
// and the license, Close shuts it, an outside tap shuts it, and the DRAWER's About row
// raises the SAME dialog -- one builder, both surfaces, the ask's mobile-reach claim.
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
// The drawer group header (slice 5 shape, same reading as menu-bar.test.ts).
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

describe('About dialog (View row, bar and drawer)', () => {
  beforeEach(() => {
    try { localStorage.clear() } catch {}
    appLocale.value = 'en_US'
  })

  it('the bar row opens a small dialog naming the injected version and license; Close shuts it', async () => {
    const w = mount(App)
    await openBarGroup(w, 'View')
    await pressBarRow(w, 'About')
    await flush()
    const dialog = w.find('.about-dialog')
    expect(dialog.exists()).toBe(true)
    // The version is injected from package.json (vitest.config define) -- 0.2.0 today;
    // the license line names the LICENSE file's term.
    expect(dialog.text()).toContain('0.2.0')
    expect(dialog.text()).toContain('BSD Zero-Clause')
    // The repo link + the copyright line (the owner's word "put a link to the github repo,
    // and the copyright notice"): href mirrors git origin; the notice is LICENSE line 1.
    const link = dialog.find('a')
    expect(link.exists()).toBe(true)
    expect(link.attributes('href')).toBe('https://github.com/boucaron/ScopedChat2')
    expect(dialog.text()).toContain('Copyright (c) 2026, ScopedChat contributors')
    // The logo (17 Dec 2026, the owner's asset integration): the dialog carries the
    // full-res public/logo.png at /logo.png; the alt is the brand constant, 0 i18n.
    // jsdom cannot decode the image -- the DOM pins are all jsdom can give (face owed
    // to the browser reading).
    const logo = dialog.find('img.about-logo')
    expect(logo.exists()).toBe(true)
    expect(logo.attributes('src')).toBe('/logo.png')
    expect(logo.attributes('alt')).toBe('ScopedChat2')
    const close = w.find('.about-foot button')
    expect((close.element.textContent ?? '').trim()).toBe('Close')
    await close.trigger('click')
    expect(w.find('.about-dialog').exists()).toBe(false)
  })

  it('an outside tap on the backdrop closes the dialog too', async () => {
    const w = mount(App)
    await openBarGroup(w, 'View')
    await pressBarRow(w, 'About')
    await flush()
    expect(w.find('.about-dialog').exists()).toBe(true)
    await w.find('.about-backdrop').trigger('click')
    expect(w.find('.about-dialog').exists()).toBe(false)
  })

  it('the drawer About row raises the SAME dialog (one builder, both surfaces)', async () => {
    const w = mount(App)
    await w.find('button.menu-drawer-toggle').trigger('click')
    await openDrawerGroup(w, 'View')
    expect(texts(w, '.menu-drawer-body .q-list--dense > .q-item').length).toBeGreaterThan(0)
    await pressDrawerLeaf(w, 'About')
    await flush()
    const dialog = w.find('.about-dialog')
    expect(dialog.exists()).toBe(true)
    expect(dialog.text()).toContain('0.2.0')
    // The dialog sits above the drawer (z band 4000 -- CSS, owed to the browser reading);
    // closing it here is the Close button's job.
    await w.find('.about-foot button').trigger('click')
    expect(w.find('.about-dialog').exists()).toBe(false)
    // The drawer itself stands open still -- the dialog never touched its flag.
    expect(w.find('aside.q-drawer').element.classList.contains('q-layout--prevent-focus')).toBe(false)
  })
})
