import { describe, it, expect, beforeEach } from 'vitest'
import { ref, type Ref } from 'vue'
import { useRequestSettings } from '../composables/useRequestSettings'

let _s: Record<string, string> = {}
const mem = {
  getItem: (k: string) => k in _s ? _s[k] : null,
  setItem: (k: string, v: unknown) => { _s[k] = String(v) },
  removeItem: (k: string) => { delete _s[k] },
  clear: () => { _s = {} },
}
Object.defineProperty(globalThis, 'localStorage', { value: mem, configurable: true })

const mk = (modelInput: Ref<string> = ref('Tiel-Coder-35B-A3B-UD-IQ3_XXS')) => useRequestSettings({ modelInput })

describe('useRequestSettings', () => {
  beforeEach(() => { _s = {} })

  it('emits the documented default working extras', () => {
    const { requestExtra } = mk()
    const extra = requestExtra()
    expect(extra.model).toBe('Tiel-Coder-35B-A3B-UD-IQ3_XXS')
    expect(extra.reasoning_format).toBe('auto')
    expect(extra.reasoning_control).toBe(true)
    expect(extra.backend_sampling).toBe(false)
    expect(extra.timings_per_token).toBe(true)
    // defaults mirror the reference-client body
    expect(extra.return_progress).toBe(true)
    expect(extra.sse_ping_interval).toBe(1)
    expect(extra.tools!.map(t => t.function.name).sort()).toEqual(['get_datetime', 'get_info'])
  })

  it('honours the toggles: drop return_progress / tools, custom ping', () => {
    _s['fcp_return_progress'] = 'false'
    _s['fcp_use_tools'] = 'false'
    _s['fcp_tool_time'] = 'false'
    _s['fcp_tool_info'] = 'false'
    _s['fcp_sse_ping_interval'] = '7'
    const { requestExtra } = mk()
    const extra = requestExtra()
    expect(extra.return_progress).toBeUndefined()
    expect(extra.tools).toBeUndefined()
    expect(extra.sse_ping_interval).toBe(7)
  })

  it('excludes a single tool when only one tool toggle is on', () => {
    _s['fcp_tool_info'] = 'false'
    const { requestExtra } = mk()
    const extra = requestExtra()
    expect(extra.tools!.map(t => t.function.name)).toEqual(['get_datetime'])
  })

  it('persistSetting stores a truthy value and removes on falsy', () => {
    const { persistSetting } = mk()
    persistSetting('fcp_x', 'yes')
    expect(_s['fcp_x']).toBe('yes')
    persistSetting('fcp_x', '')          // falsy -> remove
    expect(_s['fcp_x']).toBeUndefined()
  })

  it('resetRequestSettings restores defaults and drops the persisted keys', () => {
    const s = mk()
    s.rpProgress.value = false
    s.useTools.value = false
    s.toolsTime.value = false
    s.toolsInfo.value = false
    s.pingInput.value = '9'
    for (const k of ['fcp_return_progress', 'fcp_use_tools', 'fcp_tool_time',
                     'fcp_tool_info', 'fcp_sse_ping_interval']) localStorage.setItem(k, 'false')
    s.resetRequestSettings()
    expect(s.rpProgress.value).toBe(true)
    expect(s.useTools.value).toBe(true)
    expect(s.toolsTime.value).toBe(true)
    expect(s.toolsInfo.value).toBe(true)
    expect(s.pingInput.value).toBe('1')
    expect(_s['fcp_return_progress']).toBeUndefined()
    expect(_s['fcp_sse_ping_interval']).toBeUndefined()
    expect(_s['fcp_openai_mode']).toBeUndefined()
  })

  it('openaiMode is off by default (keeps the llama.cpp body)', () => {
    const { requestExtra, openaiMode } = mk()
    expect(openaiMode.value).toBe(false)
    const extra = requestExtra()
    expect(extra.reasoning_format).toBe('auto')
    expect(extra.reasoning_control).toBe(true)
    expect(extra.backend_sampling).toBe(false)
    expect(extra.timings_per_token).toBe(true)
    expect(extra.return_progress).toBe(true)
    expect(extra.sse_ping_interval).toBe(1)
  })

  it('openaiMode strips the llama.cpp fields (keeps model + standard tools)', () => {
    const { requestExtra, openaiMode } = mk()
    openaiMode.value = true
    const extra = requestExtra()
    expect(extra.reasoning_format).toBeUndefined()
    expect(extra.reasoning_control).toBeUndefined()
    expect(extra.backend_sampling).toBeUndefined()
    expect(extra.timings_per_token).toBeUndefined()
    expect(extra.return_progress).toBeUndefined()
    expect(extra.sse_ping_interval).toBeUndefined()
    // model + standard-format tools survive
    expect(extra.model).toBe('Tiel-Coder-35B-A3B-UD-IQ3_XXS')
    expect(extra.tools!.map(t => t.function.name).sort()).toEqual(['get_datetime', 'get_info'])
  })

  it('defaults thinking to medium and sends the llama.cpp budget (2048)', () => {
    const { requestExtra, thinkingLevel } = mk()
    expect(thinkingLevel.value).toBe('medium')
    const extra = requestExtra()
    expect(extra.thinking_budget).toBe(2048)
  })

  it('thinking=off sends no thinking budget, no enable_thinking and no reasoning_effort', () => {
    _s['fcp_thinking_level'] = 'off'
    const { requestExtra } = mk()
    const extra = requestExtra()
    expect(extra.thinking_budget).toBeUndefined()
    expect(extra.chat_template_kwargs).toBeUndefined()
    expect(extra.reasoning_effort).toBeUndefined()
  })

  it('llama.cpp thinking sends chat_template_kwargs.enable_thinking (template gate)', () => {
    const { requestExtra } = mk()
    expect(requestExtra().chat_template_kwargs).toEqual({ enable_thinking: true })
  })

  it('openaiMode never sends chat_template_kwargs', () => {
    _s['fcp_thinking_level'] = 'high'
    const { requestExtra, openaiMode } = mk()
    openaiMode.value = true
    expect(requestExtra().chat_template_kwargs).toBeUndefined()
  })

  it('thinking level maps to budgets low/medium/high on the llama.cpp body', () => {
    for (const [level, budget] of [['low', 512], ['medium', 2048], ['high', 4096]] as const) {
      _s['fcp_thinking_level'] = level
      const { requestExtra } = mk()
      expect(requestExtra().thinking_budget).toBe(budget)
    }
  })

  it('openaiMode sends reasoning_effort (not the budget) except when off', () => {
    _s['fcp_thinking_level'] = 'high'
    const hi = mk()
    hi.openaiMode.value = true
    const he = hi.requestExtra()
    expect(he.reasoning_effort).toBe('high')
    expect(he.thinking_budget).toBeUndefined()
    // 'off' -> fresh composable (the ref reads storage only at construction)
    _s['fcp_thinking_level'] = 'off'
    expect(mk().requestExtra().reasoning_effort).toBeUndefined()
  })

  it('restoreThinkingLevel from storage and reset to default', () => {
    _s['fcp_thinking_level'] = 'low'
    expect(mk().thinkingLevel.value).toBe('low')
    mk().resetRequestSettings()
    expect(_s['fcp_thinking_level']).toBeUndefined()
    expect(mk().thinkingLevel.value).toBe('medium')
  })

  it('openaiMode persists, loads on a fresh composable, and resets to default', () => {
    mk().persistSetting('fcp_openai_mode', true)
    expect(_s['fcp_openai_mode']).toBe('true')
    expect(mk().openaiMode.value).toBe(true)   // loaded from storage
    const { resetRequestSettings } = mk()
    resetRequestSettings()                      // reset -> off + key dropped
    expect(_s['fcp_openai_mode']).toBeUndefined()
    expect(mk().openaiMode.value).toBe(false)
  })
})
