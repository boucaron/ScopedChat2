<script lang="ts" setup>

// Connection group (endpoint / key / model) moved here from Header.vue, plus the
// optional request-body toggles, shown in a settings dialog opened by the header
// gear button (controlled by the `settingsOpen` prop). Pure presentational —
// each control forwards its change to the parent's reactive refs (via the onXxx
// / update:* wiring in App.vue) and persists the new value, exactly as the
// original ControlsRow did. Native elements in a Quasar-skinned dialog. All
// visible labels are localized via the shared app locale.
import { useAppLocale } from '../i18n/app'
import type { ThinkingLevel } from '../composables/useRequestSettings'

const { t } = useAppLocale()

const props = defineProps<{
  endpoint: string
  keyInput: string
  modelInput: string
  onEndpoint: (v: string) => void
  onKeyInput: (e: Event) => void
  onModelInput: (e: Event) => void
  clearKey: () => void
  clearModel: () => void
  rpProgress: boolean
  pingInput: string
  useTools: boolean
  toolsTime: boolean
  toolsInfo: boolean
  openaiMode: boolean
  thinkingLevel: ThinkingLevel
  persistSetting: (k: string, v: unknown) => void
  resetRequestSettings: () => void
  settingsOpen: boolean
}>()

const emit = defineEmits<{
  (e: 'update:endpoint', value: string): void
  (e: 'update:model-input', value: string): void
  (e: 'update:rpProgress', value: boolean): void
  (e: 'update:pingInput', value: string): void
  (e: 'update:useTools', value: boolean): void
  (e: 'update:toolsTime', value: boolean): void
  (e: 'update:toolsInfo', value: boolean): void
  (e: 'update:openaiMode', value: boolean): void
  (e: 'update:thinkingLevel', value: ThinkingLevel): void
  (e: 'update:settings-open', value: boolean): void
}>()

// Connection handlers. onEndpointValue updates the composable endpoint ref directly
// (its watch persists + normalizes it). onModelInput updates + persists the model,
// so setModel just forwards to it — exactly as the original Header's model input
// did (its `update:model-input` emit was declared but never emitted either).
function onEndpointValue(e: Event) {
  props.onEndpoint((e.target as HTMLInputElement).value)
}
function setModel(e: Event) {
  props.onModelInput(e)
}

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
function setThinking(e: Event) {
  const value = (e.target as HTMLSelectElement).value as ThinkingLevel
  emit('update:thinkingLevel', value)
  props.persistSetting('fcp_thinking_level', value)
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
        <span>{{ t('settings') }}</span>
        <button
          type="button"
          class="q-btn icon-btn"
          @click="close"
          :aria-label="t('closeSettings')"
          :title="t('closeSettings')"
        ><q-icon :size="16" name="close" /></button>
      </div>
      <div class="settings-body">
        <div class="settings-connection">
          <span class="native-field">
            <input
              class="q-input native-input"
              type="text"
              :value="endpoint"
              @input="onEndpointValue"
              :placeholder="t('endpoint')"
            />
          </span>
          <span class="native-field">
            <input
              type="password"
              :value="keyInput"
              @input="onKeyInput($event)"
              :placeholder="t('apiKey')"
            />
            <button
              :disabled="!keyInput"
              @click="clearKey"
              :aria-label="t('clearApiKey')"
              :title="t('clearApiKey')"
              class="q-btn icon-btn"
            ><q-icon :size="16" name="backspace" /></button>
          </span>
          <span class="native-field">
            <input
              :value="modelInput"
              @input="setModel"
              :placeholder="t('model')"
            />
            <button
              :disabled="!modelInput"
              @click="clearModel"
              :aria-label="t('clearModel')"
              :title="t('clearModel')"
              class="q-btn icon-btn"
            ><q-icon :size="16" name="backspace" /></button>
          </span>
        </div>
        <label>
          <input type="checkbox" :checked="openaiMode" @change="setOpenAI" />
          <code>{{ t('openaiMode') }}</code>
        </label>
        <label>
          <input type="checkbox" :checked="rpProgress" @change="setRp" />
          <code>{{ t('returnProgress') }}</code>
        </label>
        <label>
          {{ t('ssePingInterval') }}
          <input type="number" min="0" step="1" :value="pingInput" @input="setPing" style="width:56px" />
        </label>
        <label>
          <input type="checkbox" :checked="useTools" @change="setUseTools" />
          {{ t('tools') }}
        </label>
        <label>
          <input type="checkbox" :checked="toolsTime" @change="setToolsTime" />
          {{ t('getDatetime') }}
        </label>
        <label>
          <input type="checkbox" :checked="toolsInfo" @change="setToolsInfo" />
          {{ t('getInfo') }}
        </label>
        <label class="thinking-field">
          {{ t('thinkingLevel') }}
          <select :value="thinkingLevel" @change="setThinking">
            <option value="off">{{ t('thinkingOff') }}</option>
            <option value="low">{{ t('thinkingLow') }}</option>
            <option value="medium">{{ t('thinkingMedium') }}</option>
            <option value="high">{{ t('thinkingHigh') }}</option>
          </select>
        </label>
      </div>
      <div class="settings-foot">
        <button type="button" class="q-btn" @click="doReset"><q-icon :size="16" name="restart_alt" class="q-mr-xs" /><span>{{ t('resetSettings') }}</span></button>
      </div>
    </div>
  </div>
</template>
