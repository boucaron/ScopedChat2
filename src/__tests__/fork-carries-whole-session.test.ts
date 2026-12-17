import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import type { Msg } from '../memory'
import App from '../App.vue'

// Fork copies the whole session: hidden (removed-from-context, still
// restorable) turns are carried along with the visible ones, so a fork never
// silently drops history. Since the tab act (17 Dec 2026) the copy lands as a
// NEW SESSION in the shared store (a new tab) -- no window, no pending payload.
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
const _s_active = () => mem.getItem('fcp_active')
interface TestW {
  find(sel: string): any
  findAll(sel: string): any[]
}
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

interface Stored { parent_id: string | null; items: Array<{ content: string; hidden: boolean }> }

describe('fork carries the whole session (in-store copy)', () => {
  beforeEach(() => { try { localStorage.clear() } catch {} })

  it('the copy session holds hidden turns alongside visible ones, and the app switches to it', async () => {
    const w = mount(App)

    // Two real turns.
    await w.find('textarea[placeholder*="Message"]').setValue('A')
    await clickText(w, 'Send')
    await w.find('textarea[placeholder*="Message"]').setValue('B')
    await clickText(w, 'Send')

    // Modify turn A -> edit to 'A-edited'. This HIDES A and B (and their replies)
    // from context and appends the fresh 'A-edited' turn.
    await clickText(w, 'Modify')
    await w.find('textarea').setValue('A-edited')
    await clickText(w, 'Save')

    // Fork -> a NEW session appears in the shared store, parented to the source.
    await clickMenu(w, 'Session', 'Fork')
    const store = JSON.parse(localStorage.getItem('fcp_sessions') as string) as Record<string, Stored>
    const forked = Object.values(store).find(s => s.parent_id !== null)
    expect(forked).toBeTruthy()

    const contents = forked!.items.map(x => x.content)
    // The visible edited turn...
    expect(contents).toContain('A-edited')
    // ...plus the turns that were removed from context (still restorable).
    expect(contents).toContain('A')
    expect(contents).toContain('B')
    // The hidden turns keep their hidden flag in the copy.
    expect(forked!.items.find(x => x.content === 'A')!.hidden).toBe(true)

    // The page switched to the new tab (the forked session is active) and the
    // source keeps its own tab. View-level checks stay at the store: `hidden`
    // marks what is EXCLUDED FROM CONTEXT (what the model is sent), the list
    // itself still renders those turns.
    expect(_s_active()).toBe(Object.keys(store).find(id => store[id].parent_id !== null)!)
    expect(w.findAll('[role="tab"]')).toHaveLength(2)
  })
})
