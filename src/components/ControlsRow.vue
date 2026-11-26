<script lang="ts" setup>

// Optional request-body toggles, now shown in a settings dialog opened by the
// header gear button (controlled by the `settingsOpen` prop). Pure presentational
// — each control forwards its change to the parent's reactive refs (via the
// update:* emits wired in App.vue) and persists the new value, exactly as the
// original ControlsRow did. Native elements in a Quasar-skinned dialog.
const props = defineProps<{
  rpProgress: boolean
  pingInput: string
  useTools: boolean
  toolsTime: boolean
  toolsInfo: boolean
  openaiMode: boolean
  persistSetting: (k: string, v: unknown) => void
  resetRequestSettings: () => void
  settingsOpen: boolean
}>()

const emit = defineEmits<{
  (e: 'update:rpProgress', value: boolean): void
  (e: 'update:pingInput', value: string): void
  (e: 'update:useTools', value: boolean): void
  (e: 'update:toolsTime', value: boolean): void
  (e: 'update:toolsInfo', value: boolean): void
  (e: 'update:openaiMode', value: boolean): void
  (e: 'update:settings-open', value: boolean): void
}>()

// Close the dialog after a change so it shuts on interaction.
function close() {
  emit('update:settings-open', false)
}
function setRp(e: Event) {
  const checked = (e.target as HTMLInputElement).checked
  emit('update:rpProgress', checked)
  props.persistSetting('fcp_return_progress', checked)
  close()
}
function setPing(e: Event) {
  const value = (e.target as HTMLInputElement).value
  emit('update:pingInput', value)
  props.persistSetting('fcp_sse_ping_interval', value)
  close()
}
function setUseTools(e: Event) {
  const checked = (e.target as HTMLInputElement).checked
  emit('update:useTools', checked)
  props.persistSetting('fcp_use_tools', checked)
  close()
}
function setToolsTime(e: Event) {
  const checked = (e.target as HTMLInputElement).checked
  emit('update:toolsTime', checked)
  props.persistSetting('fcp_tool_time', checked)
  close()
}
function setToolsInfo(e: Event) {
  const checked = (e.target as HTMLInputElement).checked
  emit('update:toolsInfo', checked)
  props.persistSetting('fcp_tool_info', checked)
  close()
}
function setOpenAI(e: Event) {
  const checked = (e.target as HTMLInputElement).checked
  emit('update:openaiMode', checked)
  props.persistSetting('fcp_openai_mode', checked)
  close()
}
function doReset() {
  props.resetRequestSettings()
  close()
}
</script>

<template>
  <div v-if="settingsOpen" class="settings-backdrop" @click="close">
    <div class="settings-dialog" @click.stop>
      <div class="settings-head">
        <span>Settings</span>
        <button
          type="button"
          class="q-btn icon-btn"
          @click="close"
          aria-label="Close settings"
          title="Close settings"
        >✕</button>
      </div>
      <div class="settings-body">
        <label>
          <input type="checkbox" :checked="openaiMode" @change="setOpenAI" />
          <code>OpenAI mode</code>
        </label>
        <label>
          <input type="checkbox" :checked="rpProgress" @change="setRp" />
          <code>return_progress</code>
        </label>
        <label>
          sse_ping_interval
          <input type="number" min="0" step="1" :value="pingInput" @input="setPing" style="width:56px" />
        </label>
        <label>
          <input type="checkbox" :checked="useTools" @change="setUseTools" />
          tools
        </label>
        <label>
          <input type="checkbox" :checked="toolsTime" @change="setToolsTime" />
          get_datetime
        </label>
        <label>
          <input type="checkbox" :checked="toolsInfo" @change="setToolsInfo" />
          get_info
        </label>
      </div>
      <div class="settings-foot">
        <button type="button" class="q-btn" @click="doReset">Reset settings</button>
      </div>
    </div>
  </div>
</template>
