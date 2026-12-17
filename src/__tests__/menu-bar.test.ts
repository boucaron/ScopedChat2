import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import type { Msg } from '../memory'
import App from '../App.vue'
import { appLocale } from '../i18n/app'

// Row A slice 1 pin. NoteNode pins its bar by group order and row content
// (frontend/notenode-app/src/features/ui/useMenu.test.ts); this pins the same claims
// about the native bar, in this app's simpler case: three groups in the fixed order
// Session / Context / View, fixed rows per group, 0 more than one group open at a time,
// aria-expanded tracks the open group, and Escape closes it. 0 command is pressed here --
// the bar is tested as a surface; the commands it forwards (New / Fork) are pressed by
// fork-session-switch / new-confirms / fork-carries-whole-session, which click through it.
//
// Slice 2 adds two more pins: the Language row is an OPENING that carries the nine native
// names as children (and Escape shuts the deepest level first), and one child press moves
// the whole app's language -- the locale singleton, its storage and every bar label.
//
// Slice 3 adds the second surface: the drawer. Its pins -- the toggle starts shut and opens
// a role=dialog drawer carrying the SAME three groups; inside the drawer groups open
// INDEPENDENTLY (the q-expansion-item habit) while the bar stays one-at-a-time; Escape
// shuts the drawer's menus but not the drawer itself (Quasar's drawer answers no key);
// the backdrop and the toggle close the drawer. jsdom reads no CSS, so the 1024px swap of
// bar-for-drawer is NOT testable here -- it is pinned by the built stylesheet (see the
// ledger section) and owed to the owner's browser reading.
//
// Slice 4 (17 Dec 2026, the owner's mobile-menu word "...use it as guideline...") re-pins
// the drawer tests to Quasar's OWN q-drawer: the aside mounts ONCE -- shut it parks at
// translateX(-260px) carrying q-layout--prevent-focus, open it reads translateX(0px) without
// the marker. The role=dialog pin is GONE (NoteNode passes 0 role to its drawer; Quasar's
// aside IS the landmark). The backdrop test clicks Quasar's own div.q-drawer__backdrop. The
// bar helpers scope to .menu-bar: the shut drawer's group-button twin now stands in the DOM.
//
// Slice 5 (17 Dec 2026, the owner's word "Not ok, does not behave like the NoteNode one,
// style issue to be fixed, review and adapt") re-pins the drawer CONTENT tests to the
// QExpansionItem markup MenuBar.vue now renders for the drawer (NoteNode's shape): headers
// are .q-item rows carrying role=button + aria-expanded, open state is the
// q-expansion-item--expanded class on the expansion root, leaf rows are the direct .q-item
// children of the dense q-list, labels sit in .q-item__label. Two behavior pins follow
// NoteNode: a LEAF press runs its command and leaves every expansion OPEN (the bar still
// shuts whole), and Escape answers NOTHING to the drawer's expansions (it still shuts the
// bar -- Quasar's expansion items answer no keys).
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
  const gb = w.findAll('.menu-bar button.menu-group-btn').find((n) => (n.element.textContent ?? '').trim() === label)
  if (!gb) throw new Error('no group button: ' + label)
  await gb.trigger('click')
}

const expanded = (w: VueWrapper): (string | null)[] =>
  w.findAll('.menu-bar button.menu-group-btn').map((n) => n.element.getAttribute('aria-expanded'))

// The shut q-drawer's marker (measured): shut = q-layout--prevent-focus +
// translateX(-260px); open = the marker gone + translateX(0px).
const drawerShut = (w: VueWrapper): boolean =>
  w.find('aside.q-drawer').element.classList.contains('q-layout--prevent-focus')

// Drawer pins, slice 5: a group header = the clickable .q-item inside a TOP-LEVEL expansion
// container (the Language subheader lives deeper, under the View body, so top-level-only
// selectors keep the three groups clean).
const drawerHead = (w: VueWrapper, label: string) => {
  const head = w.findAll('.menu-drawer-body > .q-expansion-item > div > .q-item')
    .find((n) => (n.find('.q-item__label').text() ?? '').trim() === label)
  if (!head) throw new Error('no drawer group header: ' + label)
  return head
}
const drawerOpen = (w: VueWrapper, label: string): boolean => {
  const root = drawerHead(w, label).element.closest('.q-expansion-item')
  return root !== null && root.classList.contains('q-expansion-item--expanded')
}
// Leaf labels of every OPEN expansion, DOM order -- collapsed bodies ride display:none but
// the --expanded scoping keeps them out. A leaf row carries NO .q-item__label (only
// expansion headers get one, measured in jsdom): its text is the main q-item-section.
const leafText = (n: { element: Element }): string =>
  (n.element.querySelector('.q-item__section--main')?.textContent ?? '').trim()
const drawerLeaves = (w: VueWrapper): string[] =>
  w.findAll('.menu-drawer-body .q-expansion-item--expanded > div > .q-expansion-item__content .q-list--dense > .q-item')
    .map(leafText)
const drawerLeaf = (w: VueWrapper, label: string) => {
  const row = w.findAll('.menu-drawer-body .q-list--dense > .q-item').find((n) => leafText(n) === label)
  if (!row) throw new Error('no drawer leaf: ' + label)
  return row
}

// pressGroupIn (slice 3, "find the group button inside a root and press it") left with the
// slice 5 drawer rewrite -- the drawer now presses QExpansionItem headers via drawerHead.

describe('Menu bar (row A slice 1): groups, rows, disclosure', () => {
  beforeEach(() => {
    try { localStorage.clear() } catch {}
    // The locale is a module singleton; a later test switches it, so every test re-seats it.
    appLocale.value = 'en_US'
  })

  it('carries the three groups in the order Session / Context / View', () => {
    const w = mount(App)
    expect(texts(w, '.menu-bar button.menu-group-btn')).toEqual(['Session', 'Context', 'View'])
    expect(w.find('nav[aria-label="Menu"]').exists()).toBe(true)
    // Every group starts shut.
    expect(expanded(w)).toEqual(['false', 'false', 'false'])
  })

  it('the header carries the logo just before the brand wordmark (17 Dec 2026, owner\'s word)', () => {
    const w = mount(App)
    const header = w.find('header.native-header').element
    const logo = header.querySelector('img.app-logo')
    const brand = header.querySelector('strong')
    expect(logo).not.toBeNull()
    expect(brand).not.toBeNull()
    // The icon slot takes the derived 48px copy; alt is the brand constant, 0 i18n.
    expect(logo!.getAttribute('src')).toBe('/icons/logo-48.png')
    expect(logo!.getAttribute('alt')).toBe('ScopedChat2')
    // Document order: the logo sits BEFORE the wordmark (bit 4 = FOLLOWING).
    expect(logo!.compareDocumentPosition(brand!) & 4).toBeTruthy()
  })

  it('Session holds New / Clear / Fork / Fork selection / Close tab, Context the context pair plus the selection pair, View Export / Import / Day / Night / Language / About', async () => {
    const w = mount(App)
    await openGroup(w, 'Session')
    expect(texts(w, '[role="menuitem"]')).toEqual(['New', 'Clear', 'Fork', 'Fork selection', 'Close tab'])
    await openGroup(w, 'Context')
    expect(texts(w, '[role="menuitem"]')).toEqual(['Remove from context', 'Restore from context', 'Select all', 'Unselect all'])
    await openGroup(w, 'View')
    expect(texts(w, '[role="menuitem"]')).toEqual(['Export', 'Import', 'Day Mode', 'Night Mode', 'Language', 'About'])
  })

  it('opens one group at a time, and aria-expanded says which one is open', async () => {
    const w = mount(App)
    await openGroup(w, 'Session')
    expect(expanded(w)).toEqual(['true', 'false', 'false'])
    // Pressing another group moves the open one (the panel is v-if, so shut means absent).
    await openGroup(w, 'Context')
    expect(expanded(w)).toEqual(['false', 'true', 'false'])
    expect(w.findAll('[role="menuitem"]').length).toBe(4)
    // Pressing the open group again closes it.
    await openGroup(w, 'Context')
    expect(expanded(w)).toEqual(['false', 'false', 'false'])
    expect(w.findAll('[role="menuitem"]').length).toBe(0)
  })

  it('Escape closes the open group', async () => {
    const w = mount(App)
    await openGroup(w, 'Session')
    expect(w.findAll('[role="menuitem"]').length).toBe(5)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await new Promise((r) => setTimeout(r, 0))
    expect(w.findAll('[role="menuitem"]').length).toBe(0)
    expect(expanded(w)).toEqual(['false', 'false', 'false'])
  })

  it('the Language row is an opening: it carries the nine native names and presses nothing itself', async () => {
    const w = mount(App)
    await openGroup(w, 'View')
    const lang = w.findAll('[role="menuitem"]').find((n) => (n.element.textContent ?? '').trim() === 'Language')
    if (!lang) throw new Error('no Language row')
    expect(lang.element.getAttribute('aria-haspopup')).toBe('true')
    expect(lang.element.getAttribute('aria-expanded')).toBe('false')
    await lang.trigger('click')
    expect(lang.element.getAttribute('aria-expanded')).toBe('true')
    // Each language's OWN name, German first, Chinese last -- the order and the names the
    // removed LanguageSwitch select carried (LOCALE_NAMES), verbatim.
    expect(texts(w, '.menu-sub [role="menuitem"]')).toEqual([
      'Deutsch', 'English', 'Español', 'Français', '日本語', '한국어', 'Português', 'Русский', '中文',
    ])
    // Escape shuts the DEEPEST level first: the submenu goes, the group stays open.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await new Promise((r) => setTimeout(r, 0))
    expect(w.findAll('.menu-sub [role="menuitem"]').length).toBe(0)
    expect(w.findAll('[role="menuitem"]').length).toBe(6)
  })

  it('pressing one child switches the whole app language -- storage, the singleton, every bar label', async () => {
    const w = mount(App)
    await openGroup(w, 'View')
    const lang = w.findAll('[role="menuitem"]').find((n) => (n.element.textContent ?? '').trim() === 'Language')
    if (!lang) throw new Error('no Language row')
    await lang.trigger('click')
    const de = w.findAll('.menu-sub [role="menuitem"]').find((n) => (n.element.textContent ?? '').trim() === 'Deutsch')
    if (!de) throw new Error('no Deutsch row')
    await de.trigger('click')
    expect(mem.getItem('scopechat_locale')).toBe('de_DE')
    expect(texts(w, '.menu-bar button.menu-group-btn')).toEqual(['Sitzung', 'Kontext', 'Ansicht'])
    expect(w.find('nav[aria-label="Menü"]').exists()).toBe(true)
    // A leaf press shuts the bar at every level.
    expect(expanded(w)).toEqual(['false', 'false', 'false'])
  })

  it('the toggle starts shut and opens a drawer that carries the same three groups', async () => {
    const w = mount(App)
    const toggle = w.find('button.menu-drawer-toggle')
    expect(toggle.exists()).toBe(true)
    expect(toggle.element.getAttribute('aria-expanded')).toBe('false')
    // q-drawer mounts ONCE: shut, the aside stands parked off-screen.
    expect(w.find('aside.q-drawer').exists()).toBe(true)
    expect(drawerShut(w)).toBe(true)
    expect(w.find('aside.q-drawer').attributes('style')).toContain('translateX(-260px)')
    await toggle.trigger('click')
    expect(toggle.element.getAttribute('aria-expanded')).toBe('true')
    expect(drawerShut(w)).toBe(false)
    expect(w.find('aside.q-drawer').attributes('style')).toContain('translateX(0px)')
    expect(w.find('aside.q-drawer').classes()).toContain('q-drawer--mobile')
    // Slice 5 truth: the three groups are QExpansionItem headers, all shut at first press.
    expect(texts(w, '.menu-drawer-body > .q-expansion-item > div > .q-item .q-item__label')).toEqual(['Session', 'Context', 'View'])
    expect(w.findAll('.menu-drawer-body > .q-expansion-item > div > .q-item[aria-expanded="false"]').length).toBe(3)
  })

  it('inside the drawer groups open independently and a leaf press keeps them open; the bar stays one-at-a-time', async () => {
    const w = mount(App)
    await w.find('button.menu-drawer-toggle').trigger('click')
    await drawerHead(w, 'Session').trigger('click')
    expect(drawerLeaves(w)).toEqual(['New', 'Clear', 'Fork', 'Fork selection', 'Close tab'])
    await drawerHead(w, 'Context').trigger('click')
    // Both stand open at once -- QExpansionItem's non-exclusive habit (the bar shuts Session).
    expect(drawerOpen(w, 'Session')).toBe(true)
    expect(drawerOpen(w, 'Context')).toBe(true)
    expect(drawerLeaves(w)).toEqual(['New', 'Clear', 'Fork', 'Fork selection', 'Close tab', 'Remove from context', 'Restore from context', 'Select all', 'Unselect all'])
    // A LEAF press runs and keeps every expansion open -- NoteNode's drawer behavior, the
    // bar's run() still shuts whole. 'Restore from context' on a fresh session is a safe run.
    await drawerLeaf(w, 'Restore from context').trigger('click')
    expect(drawerOpen(w, 'Session')).toBe(true)
    expect(drawerOpen(w, 'Context')).toBe(true)
    // The bar answers to its own rules and to nothing of the drawer's: one open, then shut.
    await openGroup(w, 'Session')
    expect(texts(w, '.menu-bar [role="menuitem"]')).toEqual(['New', 'Clear', 'Fork', 'Fork selection', 'Close tab'])
    await openGroup(w, 'Context')
    expect(texts(w, '.menu-bar [role="menuitem"]')).toEqual(['Remove from context', 'Restore from context', 'Select all', 'Unselect all'])
    // Escape shuts the BAR and answers NOTHING to the drawer's expansions -- Quasar's
    // expansion items answer no keys, NoteNode's drawer proves none. The drawer itself
    // closes through its toggle or its backdrop, tested next.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await new Promise((r) => setTimeout(r, 0))
    expect(drawerShut(w)).toBe(false)
    expect(drawerOpen(w, 'Session')).toBe(true)
    expect(drawerOpen(w, 'Context')).toBe(true)
    expect(expanded(w)).toEqual(['false', 'false', 'false'])
  })

  it('the backdrop closes the drawer, then the toggle closes it again', async () => {
    const w = mount(App)
    expect(drawerShut(w)).toBe(true)
    await w.find('button.menu-drawer-toggle').trigger('click')
    expect(drawerShut(w)).toBe(false)
    // Quasar's OWN backdrop -- the hand-rolled backdrop div left the app with the copy.
    const bd = w.find('div.q-drawer__backdrop')
    expect(bd.exists()).toBe(true)
    await bd.trigger('click')
    expect(drawerShut(w)).toBe(true)
    await w.find('button.menu-drawer-toggle').trigger('click')
    expect(drawerShut(w)).toBe(false)
    await w.find('button.menu-drawer-toggle').trigger('click')
    expect(drawerShut(w)).toBe(true)
  })
})
