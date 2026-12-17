import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import type { Msg } from '../memory'
import App from '../App.vue'
import { streamChat } from '../llm'

// Contract: the composer's placeholder text (i18n key 'composerPlaceholder')
// promises "Ctrl/Cmd+Enter to send". Composer.vue keeps that promise with a
// keydown guard on the footer, so the chord must reach the same send() the Send
// button reaches -- and must NOT fire on plain Enter (which stays a newline in
// both the jsdom <textarea> and the browser's Vditor <pre>).
//
// The chord is dispatched on the composer <textarea> (the jsdom native fallback
// VEditor renders under MODE='test') and bubbles to the footer, exactly like a
// real keystroke: VTU's trigger() builds a bubbling KeyboardEvent (its domEvents
// table lists keydown as bubbles: true), so the footer's listener is what
// answers. No test here mounts a real Vditor instance.

vi.mock('../llm', () => ({
  streamChat: vi.fn(async (_ep: string, _msgs: Msg[], onDelta: (d: string) => void) => { onDelta('reply') }),
}))
const streamSpy = vi.mocked(streamChat)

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

// Timer turns rather than pure microtasks: send() awaits the mocked request and
// then the store update, so a couple of event-loop turns keeps the assertion
// stable without a real network or a real model.
const settle = async () => {
  await new Promise((r) => setTimeout(r, 0))
  await new Promise((r) => setTimeout(r, 0))
}

const SEL = 'textarea[placeholder*="Message"]'
type Chord = { key: string; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean }
const chord = async (w: VueWrapper, init: Chord) => {
  await w.find(SEL).trigger('keydown', init)
  await settle()
}
const userTurnOf = (msgs: Msg[]) => {
  const last = [...msgs].reverse().find((m) => m.role === 'user')
  return last ? last.content : '<none>'
}

describe('Ctrl/Cmd+Enter in the composer sends the draft', () => {
  beforeEach(() => {
    try { localStorage.clear() } catch {}
    streamSpy.mockClear()
  })

  it('Ctrl+Enter posts the draft through streamChat', async () => {
    const w = mount(App)
    await w.find(SEL).setValue('hello from the keyboard')
    await chord(w, { key: 'Enter', ctrlKey: true })

    expect(streamSpy).toHaveBeenCalledTimes(1)
    expect(userTurnOf(streamSpy.mock.calls[0][1])).toBe('hello from the keyboard')
  })

  it('Cmd+Enter sends too (the "Cmd" half of the promise)', async () => {
    const w = mount(App)
    await w.find(SEL).setValue('mac chord')
    await chord(w, { key: 'Enter', metaKey: true })

    expect(streamSpy).toHaveBeenCalledTimes(1)
    expect(userTurnOf(streamSpy.mock.calls[0][1])).toBe('mac chord')
  })

  it('plain Enter sends nothing -- it stays a newline', async () => {
    const w = mount(App)
    await w.find(SEL).setValue('just a line')
    await chord(w, { key: 'Enter' })

    expect(streamSpy).toHaveBeenCalledTimes(0)
  })

  it('Shift+Enter sends nothing (multi-line draft)', async () => {
    const w = mount(App)
    await w.find(SEL).setValue('two\nlines')
    await chord(w, { key: 'Enter', shiftKey: true })

    expect(streamSpy).toHaveBeenCalledTimes(0)
  })

  it('a blank draft sends nothing -- the chord guard matches the Send button guard', async () => {
    const w = mount(App)
    await w.find(SEL).setValue('   ')
    // Parity check first: the button refuses the same draft the chord must refuse.
    expect(w.find('.send-btn').attributes('disabled')).toBeDefined()

    await chord(w, { key: 'Enter', ctrlKey: true })

    expect(streamSpy).toHaveBeenCalledTimes(0)
  })
})
