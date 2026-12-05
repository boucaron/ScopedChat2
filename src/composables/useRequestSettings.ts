import { ref, type Ref } from 'vue'
import type { RequestExtra, ToolDef } from '../types'

/** Optional request settings surfaced as header toggles. They default to the
 * reference-client's documented-working values and are user-tweakable.
 * Depends only on `modelInput` (from useSession) for the `model` field. */
export interface UseRequestSettingsReturn {
  rpProgress: Ref<boolean>
  pingInput: Ref<string>
  useTools: Ref<boolean>
  toolsTime: Ref<boolean>
  toolsInfo: Ref<boolean>
  openaiMode: Ref<boolean>
  // Thinking/reasoning level: 'off' disables the phase, else low|medium|high.
  // Persisted under `fcp_thinking_level`; defaults to 'medium'.
  thinkingLevel: Ref<ThinkingLevel>
  persistSetting(k: string, v: unknown): void
  resetRequestSettings(): void
  requestExtra(): RequestExtra
}

// The selectable thinking/reasoning level: 'off' disables the phase, else
// low|medium|high. Shared by the composable's ref, the request mapping, and the
// exported return shape.
export type ThinkingLevel = 'off' | 'low' | 'medium' | 'high'

export function useRequestSettings({ modelInput }: { modelInput?: Ref<string> } = {}): UseRequestSettingsReturn {
  const rpProgress = ref(localStorage.getItem('fcp_return_progress') !== 'false')
  // '' means "use default (1)" for the interval input.
  const pingInput = ref(localStorage.getItem('fcp_sse_ping_interval') || '1')
  const useTools = ref(localStorage.getItem('fcp_use_tools') !== 'false')
  const toolsTime = ref(localStorage.getItem('fcp_tool_time') !== 'false')
  const toolsInfo = ref(localStorage.getItem('fcp_tool_info') !== 'false')
  // OpenAI-compatible mode: when on, the request OMITS the llama.cpp custom
  // fields (reasoning_format, reasoning_control, backend_sampling,
  // timings_per_token, return_progress, sse_ping_interval) which plain
  // OpenAI-compatible servers (llama.cpp OpenAI mode, vLLM, LM Studio, ...) ignore
  // or reject. Default off => keep the reference llama.cpp body.
  const openaiMode = ref(localStorage.getItem('fcp_openai_mode') === 'true')

  // The selectable thinking level, and the token budget each non-off level maps
  // to for the llama.cpp body. `reasoning_effort` (low|medium|high) is used for
  // the OpenAI-compatible body instead. `off` sends neither.
  const THINKING_STORAGE = 'fcp_thinking_level'
  const DEFAULT_THINKING: ThinkingLevel = 'medium'
  // Token budget per level for the llama.cpp body. Assumed field name is
  // `thinking_budget` (see types.ts); rename the key here if your server reads
  // a different field — it's the only thing to change for a different backend.
  const THINKING_BUDGET: Record<'low' | 'medium' | 'high', number> = {
    low: 512, medium: 2048, high: 4096
  }
  function parseThinkingLevel(v: string | null): ThinkingLevel {
    return v === 'off' || v === 'low' || v === 'medium' || v === 'high' ? v as ThinkingLevel : DEFAULT_THINKING
  }
  const thinkingLevel = ref<ThinkingLevel>(parseThinkingLevel(localStorage.getItem(THINKING_STORAGE)))

  function persistSetting(k: string, v: unknown) { if (v) localStorage.setItem(k, String(v)); else localStorage.removeItem(k) }

  // Restore the optional request settings to the documented default.
  function resetRequestSettings() {
    rpProgress.value = true
    useTools.value = true
    toolsTime.value = true
    toolsInfo.value = true
    openaiMode.value = false
    pingInput.value = '1'
    thinkingLevel.value = DEFAULT_THINKING
    for (const k of ['fcp_return_progress', 'fcp_use_tools', 'fcp_tool_time',
                     'fcp_tool_info', 'fcp_sse_ping_interval', 'fcp_openai_mode', THINKING_STORAGE]) {
      localStorage.removeItem(k)
    }
  }

  function requestExtra(): RequestExtra {
    // `model` is required by both llama.cpp and OpenAI-compatible servers.
    const extra: RequestExtra = { model: modelInput?.value }
    // llama.cpp custom fields: only sent OUTSIDE OpenAI-compatible mode. Plain
    // OpenAI-compatible servers ignore or reject these.
    const level = thinkingLevel.value
    if (!openaiMode.value) {
      extra.reasoning_format = 'auto'
      extra.reasoning_control = true
      extra.backend_sampling = false
      extra.timings_per_token = true
      // Optional extras, now user-controllable from the header toggles below.
      if (rpProgress.value) extra.return_progress = true
      const ping = Number(pingInput.value)
      if (Number.isFinite(ping) && ping >= 0) extra.sse_ping_interval = ping
      // Thinking level -> token budget for the llama.cpp body, plus the
      // template-level switch: llama.cpp's jinja templates (Qwen3, DeepSeek-R1,
      // ...) gate their reasoning phase on `enable_thinking`, so without this
      // the server often never emits reasoning tokens at all.
      if (level !== 'off') {
        extra.thinking_budget = THINKING_BUDGET[level]
        extra.chat_template_kwargs = { enable_thinking: true }
      }
    } else if (level !== 'off') {
      // OpenAI-compatible body carries the level as `reasoning_effort`.
      extra.reasoning_effort = level
    }
    // Tools use the standard OpenAI tool format — valid on both protocols.
    const tools: ToolDef[] = []
    if (toolsTime.value) {
      tools.push({ type: 'function', function: {
        name: 'get_datetime',
        description: 'Returns the current local date and time in ISO 8601 format, with the IANA time zone name',
        parameters: { type: 'object', properties: {}, required: [] as string[] }
      } })
    }
    if (toolsInfo.value) {
      tools.push({ type: 'function', function: {
        name: 'get_info',
        description: 'Get runtime info (OS name), may call when user asks about local files or shell commands',
        parameters: { type: 'object', properties: {}, required: [] as string[] }
      } })
    }
    if (useTools.value && tools.length) extra.tools = tools
    return extra
  }

  return {
    rpProgress, pingInput, useTools, toolsTime, toolsInfo, openaiMode, thinkingLevel,
    persistSetting, resetRequestSettings, requestExtra
  }
}
