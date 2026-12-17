import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import type { VueWrapper } from '@vue/test-utils'
import App from '../App.vue'

// Shift+click range selection on the message checkboxes (17 Dec 2026, owner's ordered
// ask "add the power user version with Shift + Click on the checkbox, performing the
// selection of items (and on unselect the reverse)"). App is mounted whole over a
// seeded 3-item session; the boxes are read back from their :checked binding, so the
// pins travel through the REAL wiring: ChatList handlers -> App props -> useSession's
// selected set -> re-render.
//
// Two plumbing facts learned the hard way on the first runs (both named in the ledger):
//   1. The mount must ATTACH TO THE DOCUMENT. VTU's default mount stands in a detached
//      div, and jsdom runs a checkbox's activation (the generated input+change events)
//      only for connected elements -- 4 pins rode a change event that could never fire.
//      The browser tree is connected; the test tree now is too.
//   2. VTU trigger('click', { shiftKey }) builds an event whose shiftKey never arrives.
//      Real MouseEvent dispatches do (jsdom-proven in scratch: the click listener sees
//      shiftKey; the generated change event answers no modifiers -- exactly what the
//      component's noteShift/onCheck pair is built for).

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

const flush = async () => {
  for (let i = 0; i < 4; i++) { await Promise.resolve(); await new Promise((r) => setTimeout(r, 0)) }
}

const seed = () => {
  mem.setItem('fcp_sessions', JSON.stringify({
    s_1: {
      id: 's_1', parent_id: null, system: '', title: 'Range Session',
      items: [
        { seq: 1, role: 'user', content: 'a', hidden: false },
        { seq: 2, role: 'assistant', content: 'b', hidden: false },
        { seq: 3, role: 'user', content: 'c', hidden: false },
      ],
    },
  }))
  mem.setItem('fcp_active', 's_1')
}

const mountAttached = () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  return mount(App, { attachTo: host })
}

const boxes = (w: VueWrapper) => w.findAll('.msg-role input[type="checkbox"]')
const checked = (w: VueWrapper): boolean[] =>
  boxes(w).map((n) => (n.element as HTMLInputElement).checked)

const clickBox = (n: ReturnType<typeof boxes>[number], opts: MouseEventInit = {}): void => {
  (n.element as HTMLInputElement).dispatchEvent(
    new window.MouseEvent('click', { bubbles: true, cancelable: true, ...opts })
  )
}

describe('shift+click range selection (ChatList checkboxes)', () => {
  beforeEach(() => { _store = {} })

  it('plain click selects one row, as before (0 regression)', async () => {
    seed()
    const w = mountAttached()
    await flush()
    clickBox(boxes(w)[0])
    await flush()
    expect(checked(w)).toEqual([true, false, false])
  })

  it('shift+click forwards: from the last clicked row to this one, inclusive', async () => {
    seed()
    const w = mountAttached()
    await flush()
    clickBox(boxes(w)[0])                      // plain, seq 1
    await flush()
    clickBox(boxes(w)[2], { shiftKey: true })  // shift, block 1..3
    await flush()
    expect(checked(w)).toEqual([true, true, true])
  })

  it('shift+click backwards: the range reaches up just the same', async () => {
    seed()
    const w = mountAttached()
    await flush()
    clickBox(boxes(w)[2])                      // plain, seq 3
    await flush()
    clickBox(boxes(w)[0], { shiftKey: true })  // shift, block 1..3
    await flush()
    expect(checked(w)).toEqual([true, true, true])
  })

  it('the reverse: shift+click on a checked box un-ticks the whole block', async () => {
    seed()
    const w = mountAttached()
    await flush()
    clickBox(boxes(w)[0])
    await flush()
    clickBox(boxes(w)[2], { shiftKey: true })  // all three ticked
    await flush()
    clickBox(boxes(w)[0])                      // plain untick of seq 1
    await flush()
    expect(checked(w)).toEqual([false, true, true])
    clickBox(boxes(w)[2], { shiftKey: true })  // shift from 1 to 3, box now unchecked
    await flush()
    expect(checked(w)).toEqual([false, false, false]) // reverse applied to the block
  })
})
