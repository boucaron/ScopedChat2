import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import type { Msg } from '../memory'
import App from '../App.vue'
import { appLocale } from '../i18n/app'

// The drop/paste suite (17 Dec 2026, the owner's word "Now check if we can have a drag and
// drop of text, or a file (if an image we will reject it) in the editor panel" then "Do
// it"): the Composer footer answers dragover/drop/paste on the CAPTURE side, before
// Vditor's own editor handlers -- text/plain appends to the draft, text-like files are
// read and appended, image/* is REJECTED with the hint line (drop AND paste), foreign
// files are swallowed (no navigate-away), and Vditor-internal drags (dataTransfer type
// 'application/editor') pass through untouched.
// jsdom limitation, said plain: jsdom implements NO DataTransfer constructor, so these
// tests hand-build dataTransfer-shaped stubs and let VTU attach them to the event
// (VTU copies extra options onto the dispatched event). The stubs answer exactly the API
// the guard reads: types / getData / files. Real DataTransfer behavior on a real browser
// is owed to the owner's reading; the headless probe that mapped Vditor's own behavior
// lives outside the repo (home/admin/tmp/sc2-drop-probe.mjs).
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

const dtText = (text: string) => ({
  types: ['text/plain'],
  getData: (kind: string) => (kind === 'text/plain' ? text : ''),
  files: [] as File[],
})
const dtFiles = (files: File[], types = ['Files']) => ({
  types,
  getData: (_kind: string) => '',
  files,
})
const dtInternal = () => ({
  types: ['application/editor'],
  getData: (kind: string) => (kind === 'application/editor' ? 'application/editor' : ''),
  files: [] as File[],
})

const textFile = (name: string, content: string) => new File([content], name, { type: 'text/plain' })
const imageFile = () => new File([new Uint8Array([137, 80, 78, 71])], 'pixel.png', { type: 'image/png' })

const draft = (w: VueWrapper): string => {
  const ta = w.find('textarea[placeholder*="Message"]')
  return ta.exists() ? (ta.element as HTMLTextAreaElement).value : ''
}

describe('composer drop + paste guard', () => {
  beforeEach(() => {
    try { localStorage.clear() } catch {}
    appLocale.value = 'en_US'
  })

  it('dropping plain text onto the composer appends it to the draft', async () => {
    const w = mount(App)
    await flush()
    await w.find('footer.native-composer').trigger('drop', { dataTransfer: dtText('DROPPED TEXT ABC') })
    await flush()
    expect(draft(w)).toContain('DROPPED TEXT ABC')
  })

  it('a text-like FILE dropped onto the composer is read and appended', async () => {
    const w = mount(App)
    await flush()
    await w.find('footer.native-composer').trigger('drop', { dataTransfer: dtFiles([textFile('note.txt', '# DROPPED FILE CONTENT')]) })
    // File.text() is async -- let the promise land, then re-render.
    await new Promise((r) => setTimeout(r, 0))
    await flush()
    expect(draft(w)).toContain('# DROPPED FILE CONTENT')
  })

  it('an IMAGE drop is REJECTED: 0 draft change, the hint line answers', async () => {
    const w = mount(App)
    await flush()
    await w.find('footer.native-composer').trigger('drop', { dataTransfer: dtFiles([imageFile()]) })
    await flush()
    expect(draft(w)).toBe('')
    const hint = w.find('.composer-drop-hint')
    expect(hint.exists()).toBe(true)
    expect(hint.text()).toBe('Images cannot be dropped or pasted into the composer.')
  })

  it('an IMAGE PASTE is rejected too (the same door as the drop)', async () => {
    const w = mount(App)
    await flush()
    await w.find('footer.native-composer').trigger('paste', { clipboardData: { files: [imageFile()] } })
    await flush()
    expect(draft(w)).toBe('')
    expect(w.find('.composer-drop-hint').exists()).toBe(true)
  })

  it('a Vditor-internal drag (application/editor) passes through UNTOUCHED: no hint, no draft write', async () => {
    const w = mount(App)
    await flush()
    const ev = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(ev, 'dataTransfer', { value: dtInternal() })
    w.find('footer.native-composer').element.dispatchEvent(ev)
    await flush()
    // The guard returned before touching anything: draft stands, no hint, the event was
    // NOT prevented (default action -- the browser/Vditor move -- stands free).
    expect(draft(w)).toBe('')
    expect(w.find('.composer-drop-hint').exists()).toBe(false)
    expect(ev.defaultPrevented).toBe(false)
  })

  it('the window guard prevents a foreign drop (navigate-away default swallowed)', async () => {
    const w = mount(App)
    await flush()
    const ev = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(ev, 'dataTransfer', { value: dtFiles([imageFile()], ['Files']) })
    document.body.dispatchEvent(ev)
    await flush()
    expect(ev.defaultPrevented).toBe(true)
    expect(w.find('.composer-drop-hint').exists()).toBe(false)
  })
})
