<script lang="ts" setup>

// Connection group (endpoint / key / model) moved here from Header.vue, plus the
// optional request-body toggles, shown in a settings dialog opened by the header
// gear button (controlled by the `settingsOpen` prop). Pure presentational —
// each control forwards its change to the parent's reactive refs (via the onXxx
// / update:* wiring in App.vue) and persists the new value, exactly as the
// original ControlsRow did. Native elements in a Quasar-skinned dialog. All
// visible labels are localized via the shared app locale.
import { ref, watch } from 'vue'
import { useAppLocale } from '../i18n/app'
import type { ThinkingLevel } from '../composables/useRequestSettings'
import { listModels } from '../llm'

const { t } = useAppLocale()

const props = defineProps<{
  endpoint: string
  keyInput: string
  modelInput: string
  onEndpoint: (v: string) => void
  onKeyInput: (e: Event) => void
  onModelInput: (e: Event) => void
  setModel: (v: string) => void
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
function setModelInput(e: Event) {
  props.onModelInput(e)
}

// --- model picker (both modes) ----------------------------------------------
// The server's /models list is offered in both modes: llama.cpp mode replaces
// the input with the picker, OpenAI-compatible mode keeps the free-text input
// (some servers don't expose a usable listing) and ADDS a quick-pick select
// once the list loads. Manual typing therefore always stays possible in
// OpenAI mode, even when /models fails.
const models = ref<string[]>([])
const modelsLoading = ref(false)
const modelsError = ref('')

async function fetchModels() {
  modelsLoading.value = true
  modelsError.value = ''
  try {
    models.value = await listModels(props.endpoint, props.keyInput || undefined)
  } catch (err) {
    models.value = []
    modelsError.value = err instanceof Error ? err.message : String(err)
  } finally {
    modelsLoading.value = false
  }
}

// Load the list when the dialog opens and whenever the mode is switched,
// so the picker/quick-pick is ready on show in either mode.
watch(() => props.settingsOpen, (open) => {
  if (open) fetchModels()
})
watch(() => props.openaiMode, () => {
  fetchModels()
})

function onModelPick(e: Event) {
  props.setModel((e.target as HTMLSelectElement).value)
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
  <div
    v-if="settingsOpen"
    class="settings-backdrop"
    @click="close"
  >
    <div
      class="settings-dialog"
      @click.stop
    >
      <div class="settings-head">
        <span>{{ t('settings') }}</span>
        <button
          type="button"
          class="q-btn icon-btn"
          :aria-label="t('closeSettings')"
          :title="t('closeSettings')"
          @click="close"
        >
          <q-icon
            size="16"
            name="close"
          />
        </button>
      </div>
      <div class="settings-body">
        <div class="settings-connection">
          <span class="native-field settings-field">
            <span class="settings-label">{{ t('endpoint') }}</span>
            <input
              class="q-input native-input"
              type="text"
              :value="endpoint"
              :placeholder="t('endpoint')"
              :aria-label="t('endpoint')"
              :title="t('tipEndpoint')"
              @input="onEndpointValue"
            >
          </span>
          <span class="native-field settings-field">
            <span class="settings-label">{{ t('apiKey') }}</span>
            <input
              type="password"
              :value="keyInput"
              :placeholder="t('apiKey')"
              :aria-label="t('apiKey')"
              :title="t('tipApiKey')"
              @input="onKeyInput($event)"
            >
            <button
              :disabled="!keyInput"
              :aria-label="t('clearApiKey')"
              :title="t('clearApiKey')"
              class="q-btn icon-btn"
              @click="clearKey"
            ><q-icon
              size="16"
              name="backspace"
            /></button>
          </span>
          <span class="native-field settings-field">
            <span class="settings-label">{{ t('model') }}</span>
            <!-- OpenAI mode: free-text input (typing always stays possible)
                 plus a quick-pick select once the /models list loads.
                 llama.cpp mode: the picker replaces the input entirely. -->
            <input
              v-if="openaiMode"
              class="model-name-field"
              :value="modelInput"
              :placeholder="t('model')"
              :aria-label="t('model')"
              :title="t('tipModel')"
              @input="setModelInput"
            >
            <select
              v-else
              :value="modelInput"
              :disabled="modelsLoading"
              :aria-label="t('model')"
              :title="modelsError || t('tipModel')"
              @change="onModelPick"
            >
              <option
                v-if="modelsLoading"
                value=""
              >{{ t('loadingModels') }}</option>
              <option
                v-else-if="!models.length && modelsError"
                value=""
              >{{ t('modelListError') }}</option>
              <option
                v-else-if="!models.length"
                value=""
              >{{ t('noModels') }}</option>
              <option
                v-for="m in models"
                :key="m"
                :value="m"
              >{{ m }}</option>
            </select>
            <!-- OpenAI-mode quick pick: shown only when the list loaded. -->
            <select
              v-if="openaiMode && models.length"
              :value="modelInput"
              :aria-label="t('pickModel')"
              :title="t('pickModel')"
              @change="onModelPick"
            >
              <option
                value=""
                disabled
              >{{ t('pickModel') }}</option>
              <option
                v-for="m in models"
                :key="m"
                :value="m"
              >{{ m }}</option>
            </select>
            <button
              :disabled="modelsLoading"
              :aria-label="t('refreshModels')"
              :title="t('refreshModels')"
              class="q-btn icon-btn"
              @click="fetchModels"
            ><q-icon
              size="16"
              name="refresh"
            /></button>
            <button
              :disabled="!modelInput"
              :aria-label="t('clearModel')"
              :title="t('clearModel')"
              class="q-btn icon-btn"
              @click="clearModel"
            ><q-icon
              size="16"
              name="backspace"
            /></button>
          </span>
        </div>
        <label :title="t('tipOpenaiMode')">
          <input
            type="checkbox"
            :checked="openaiMode"
            @change="setOpenAI"
          >
          <code>{{ t('openaiMode') }}</code>
        </label>
        <label :title="t('returnProgress')">
          <input
            type="checkbox"
            :checked="rpProgress"
            @change="setRp"
          >
          <code>{{ t('returnProgress') }}</code>
        </label>
        <label :title="t('ssePingInterval')">
          {{ t('ssePingInterval') }}
          <input
            type="number"
            min="0"
            step="1"
            :value="pingInput"
            style="width:56px"
            @input="setPing"
          >
        </label>
        <label :title="t('tools')">
          <input
            type="checkbox"
            :checked="useTools"
            @change="setUseTools"
          >
          {{ t('tools') }}
        </label>
        <label :title="t('getDatetime')">
          <input
            type="checkbox"
            :checked="toolsTime"
            @change="setToolsTime"
          >
          {{ t('getDatetime') }}
        </label>
        <label :title="t('getInfo')">
          <input
            type="checkbox"
            :checked="toolsInfo"
            @change="setToolsInfo"
          >
          {{ t('getInfo') }}
        </label>
        <label
          class="thinking-field"
          :title="t('thinkingLevel')"
        >
          {{ t('thinkingLevel') }}
          <select
            :value="thinkingLevel"
            @change="setThinking"
          >
            <option value="off">{{ t('thinkingOff') }}</option>
            <option value="low">{{ t('thinkingLow') }}</option>
            <option value="medium">{{ t('thinkingMedium') }}</option>
            <option value="high">{{ t('thinkingHigh') }}</option>
          </select>
        </label>
      </div>
      <div class="settings-foot">
        <button
          type="button"
          class="q-btn"
          @click="doReset"
        >
          <q-icon
            size="16"
            name="restart_alt"
            class="q-mr-xs"
          /><span>{{ t('resetSettings') }}</span>
        </button>
      </div>
    </div>
  </div>
</template>
