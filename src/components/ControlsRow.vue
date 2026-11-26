<script lang="ts" setup>

// Optional request-body toggles (return_progress / sse_ping_interval / tools).
// Pure presentational — each control forwards its change to the parent's reactive
// refs (via the update:* emits wired in App.vue) and persists the new value,
// exactly as the original ControlsRow did. Native elements + Quasar CSS skin.
const props = defineProps<{
  rpProgress: boolean
  pingInput: string
  useTools: boolean
  toolsTime: boolean
  toolsInfo: boolean
  openaiMode: boolean
  persistSetting: (k: string, v: unknown) => void
  resetRequestSettings: () => void
}>()

const emit = defineEmits<{
  (e: 'update:rpProgress', value: boolean): void
  (e: 'update:pingInput', value: string): void
  (e: 'update:useTools', value: boolean): void
  (e: 'update:toolsTime', value: boolean): void
  (e: 'update:toolsInfo', value: boolean): void
  (e: 'update:openaiMode', value: boolean): void
}>()

function setRp(e: Event) {
  const checked = (e.target as HTMLInputElement).checked
  emit('update:rpProgress', checked)
  props.persistSetting('fcp_return_progress', checked)
}
function setPing(e: Event) {
  const value = (e.target as HTMLInputElement).value
  emit('update:pingInput', value)
  props.persistSetting('fcp_sse_ping_interval', value)
}
function setUseTools(e: Event) {
  const checked = (e.target as HTMLInputElement).checked
  emit('update:useTools', checked)
  props.persistSetting('fcp_use_tools', checked)
}
function setToolsTime(e: Event) {
  const checked = (e.target as HTMLInputElement).checked
  emit('update:toolsTime', checked)
  props.persistSetting('fcp_tool_time', checked)
}
function setToolsInfo(e: Event) {
  const checked = (e.target as HTMLInputElement).checked
  emit('update:toolsInfo', checked)
  props.persistSetting('fcp_tool_info', checked)
}
function setOpenAI(e: Event) {
  const checked = (e.target as HTMLInputElement).checked
  emit('update:openaiMode', checked)
  props.persistSetting('fcp_openai_mode', checked)
}
</script>

<template>
  <div class="native-controls">
    <label>
      <input type="checkbox" :checked="openaiMode" @change="setOpenAI" /> <code>OpenAI mode</code>
    </label>
    <label>
      <input type="checkbox" :checked="rpProgress" @change="setRp" /> <code>return_progress</code>
    </label>
    <label>
      sse_ping_interval
      <input type="number" min="0" step="1" :value="pingInput" @input="setPing" style="width:56px" />
    </label>
    <label>
      <input type="checkbox" :checked="useTools" @change="setUseTools" /> tools
    </label>
    <label>
      <input type="checkbox" :checked="toolsTime" @change="setToolsTime" /> get_datetime
    </label>
    <label>
      <input type="checkbox" :checked="toolsInfo" @change="setToolsInfo" /> get_info
    </label>
    <button @click="resetRequestSettings">Reset settings</button>
    <span class="controls-note">(tweak the optional request body; defaults shown mirror the reference client)</span>
  </div>
</template>
