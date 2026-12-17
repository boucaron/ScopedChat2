import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import type { Session, SessionItem } from '../types'
import { useSession } from '../composables/useSession'
import { newSession } from '../session'
import { saveSession, setActive } from '../store'

let _s: Record<string, string> = {}
const mem = {
  getItem: (k: string) => k in _s ? _s[k] : null,
  setItem: (k: string, v: unknown) => { _s[k] = String(v) },
  removeItem: (k: string) => { delete _s[k] },
  clear: () => { _s = {} },
}
Object.defineProperty(globalThis, 'localStorage', { value: mem, configurable: true })

const flush = async () => { await Promise.resolve(); await Promise.resolve() }

interface SessionVm {
  session: { system: string; items: SessionItem[] }
  getEndpoint(): string
  setEndpoint(v: string): void
  sessionsSig: number
  sel(seq: number): boolean
  toggle(seq: number): void
  setModel(v: string): void
  createSession(parentId: string | null, system: string, items?: SessionItem[]): Session
  sessionList(): Session[]
  resetEphemeral(): void
}

// Mount useSession in a real component so onMounted/watch/computed run.
function mountSession(): SessionVm {
  const C = defineComponent({
    setup() {
      const s = useSession()
      return {
        ...s,
        get session() { return s.session.value },       // unwrap the computed
        getEndpoint: () => s.endpoint.value,            // read the ref
        setEndpoint: (v: string) => { s.endpoint.value = v }, // write the ref
        get sessionsSig() { return s.sessionsSig.value }, // unwrap the ref
        items: () => s.session.value.items,
      }
    },
    template: '<div/>',
  })
  return mount(C).vm as unknown as SessionVm
}

describe('useSession (one-page tab model)', () => {
  beforeEach(() => { _s = {} })

  it('boots into the active session from the store', async () => {
    const s = newSession(null, 'sys'); saveSession(s)
    const w = mountSession(); await flush()
    expect(w.session.system).toBe('sys')
  })

  it('ensure() at boot creates a session when the store is empty', async () => {
    const w = mountSession(); await flush()
    const ids = Object.keys(JSON.parse(_s['fcp_sessions']) as Record<string, Session>)
    expect(ids.length).toBe(1)
    expect(w.sessionList().length).toBe(1)
  })

  it('createSession() persists, activates, and bumps sessionsSig', async () => {
    const w = mountSession(); await flush()
    const before = w.sessionsSig
    const created = w.createSession('parent-x', 'sys2', [{ seq: 1, role: 'user', content: 'copied', hidden: false }])
    expect(created.id).toBeTruthy()
    const store = JSON.parse(_s['fcp_sessions']) as Record<string, Session>
    expect(store[created.id].system).toBe('sys2')
    expect(store[created.id].parent_id).toBe('parent-x')
    expect(store[created.id].items[0].content).toBe('copied')
    expect(_s['fcp_active']).toBe(created.id)
    expect(w.sessionsSig).toBe(before + 1)
    // The computed now serves the new (active) session.
    await flush()
    expect(w.session.system).toBe('sys2')
  })

  it('sessionList() lists the stored sessions in store order', async () => {
    const a = newSession(null, 'a'); saveSession(a)
    const b = newSession(null, 'b'); saveSession(b)
    setActive(a.id)
    const w = mountSession(); await flush()
    const ids = w.sessionList().map(s => s.id)
    expect(ids).toEqual([a.id, b.id])
  })

  it('sel() and toggle() select then clear an item', async () => {
    const s = newSession(null, ''); s.items = [{ seq: 1, role: 'user', content: 'a', hidden: false }]
    saveSession(s); setActive(s.id)
    const w = mountSession(); await flush()
    expect(w.sel(1)).toBe(false)
    w.toggle(1)
    expect(w.sel(1)).toBe(true)
    w.toggle(1)
    expect(w.sel(1)).toBe(false)
  })

  it('endpoint defaults to localhost when nothing is persisted', async () => {
    const w = mountSession(); await flush()
    expect(w.getEndpoint()).toBe('http://localhost:8080/v1')
  })

  it('persists the endpoint on change and reloads it on next boot', async () => {
    const w = mountSession(); await flush()
    w.setEndpoint('http://host:9090/v1')
    // Vue watchers flush on the next microtask; wait for the persist side-effect.
    await flush()
    expect(_s['fcp_endpoint']).toBe('http://host:9090/v1')
    // A fresh mount (simulating a reload) reads the persisted value back in.
    const w2 = mountSession(); await flush()
    expect(w2.getEndpoint()).toBe('http://host:9090/v1')
  })

  it('endpoint trims whitespace and never stays empty (falls back to default)', async () => {
    const w = mountSession(); await flush()
    w.setEndpoint('   http://host:9091/v1   ')
    await flush()
    expect(w.getEndpoint()).toBe('http://host:9091/v1')
    expect(_s['fcp_endpoint']).toBe('http://host:9091/v1')
    // Clearing it (spaces -> empty) refills + persists the default.
    w.setEndpoint('   ')
    await flush()
    expect(w.getEndpoint()).toBe('http://localhost:8080/v1')
    expect(_s['fcp_endpoint']).toBe('http://localhost:8080/v1')
  })

  it('setModel() updates and persists the model, and clears storage when empty', async () => {
    const w = mountSession(); await flush()
    w.setModel('some-model')
    expect(_s['model']).toBe('some-model')
    w.setModel('')
    expect(_s['model']).toBeUndefined()
  })

  it('resetEphemeral() clears the selection', async () => {
    const w = mountSession(); await flush()
    w.toggle(1)
    expect(w.sel(1)).toBe(true)
    w.resetEphemeral()
    expect(w.sel(1)).toBe(false)
  })
})
