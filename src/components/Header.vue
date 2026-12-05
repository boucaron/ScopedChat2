<script lang="ts" setup>
import { ref, watch } from 'vue'
import ForkNav from './ForkNav.vue'
import LanguageSwitch from './LanguageSwitch.vue'
import { useAppLocale } from '../i18n/app'

// The app header: fork back+forward nav, and the session controls (New /
// Clear / Fork / Fork selection / Remove / Restore / Import / Export). The
// endpoint / key / model inputs moved to the Settings dialog (ControlsRow),
// which now owns the Connection group. Pure presentational — every binding
// forwards to a prop owned by App.vue's composable wiring, so behavior is
// unchanged from the reference.
// Native elements styled with Quasar's q-* classes (Quasar-as-library skin).
defineProps<{
  forkMode: boolean
  prevForkSession: () => void
  nextForkSession: () => void
  newNow: () => void
  clearSession: () => void
  fork: (isSel?: boolean) => void
  remove: () => void
  restore: () => void
  exportAll: () => void
  onFile: (e: Event) => void
}>()

const emit = defineEmits<{
  (e: 'toggle-settings'): void
}>()

// Hidden file input for the Import button; clicking the button opens the dialog.
const fileRef = ref<HTMLInputElement | null>(null)
function pickImport() {
  fileRef.value?.click()
}

// Opens the settings dialog (rendered by ControlsRow) that holds the optional
// request-body toggles, so the header's session bar stays clean.
function toggleSettings() {
  emit('toggle-settings')
}

// Theme toggle: mirrors Quasar's Dark plugin (which toggles the body--dark class
// the stylesheet keys its dark rules to), so the native header can switch the
// whole-app dark/light skin without a Quasar layout component. Self-contained —
// no $q dependency, no prop drilling. Defaults to dark (matches main.ts config).
const darkMode = ref(true)
const { t } = useAppLocale()
watch(darkMode, (on) => {
  document.body.classList.toggle('body--dark', on)
}, { immediate: true })
</script>

<template>
  <header class="q-header native-header">
    <strong>{{ t('brand') }}</strong>
    <button
      class="q-btn icon-btn"
      :aria-label="t('darkMode')"
      :title="t('darkMode')"
      role="switch"
      :aria-checked="darkMode"
      type="button"
      @click="darkMode = !darkMode"
    >
      <q-icon
        size="16"
        :name="darkMode ? 'light_mode' : 'dark_mode'"
      />
    </button>
    <ForkNav
      :fork-mode="forkMode"
      :prev-fork-session="prevForkSession"
      :next-fork-session="nextForkSession"
    />
    <button
      class="q-btn"
      @click="newNow"
    >
      <q-icon
        size="16"
        name="add"
        class="q-mr-xs"
      /><span>{{ t('newSession') }}</span>
    </button>
    <button
      class="q-btn"
      @click="clearSession"
    >
      <q-icon
        size="16"
        name="delete"
        class="q-mr-xs"
      /><span>{{ t('clearSession') }}</span>
    </button>
    <button
      class="q-btn"
      @click="fork(false)"
    >
      <q-icon
        size="16"
        name="fork_right"
        class="q-mr-xs"
      /><span>{{ t('forkSession') }}</span>
    </button>
    <button
      class="q-btn"
      @click="fork(true)"
    >
      <q-icon
        size="16"
        name="fork_right"
        class="q-mr-xs"
      /><span>{{ t('forkSelection') }}</span>
    </button>
    <button
      class="q-btn"
      @click="remove"
    >
      <q-icon
        size="16"
        name="remove_circle"
        class="q-mr-xs"
      /><span>{{ t('removeFromContext') }}</span>
    </button>
    <button
      class="q-btn"
      @click="restore"
    >
      <q-icon
        size="16"
        name="undo"
        class="q-mr-xs"
      /><span>{{ t('restoreFromContext') }}</span>
    </button>
    <button
      class="q-btn"
      @click="exportAll"
    >
      <q-icon
        size="16"
        name="download"
        class="q-mr-xs"
      /><span>{{ t('exportAll') }}</span>
    </button>
    <button
      class="q-btn"
      @click="pickImport"
    >
      <q-icon
        size="16"
        name="upload"
        class="q-mr-xs"
      /><span>{{ t('importSession') }}</span>
    </button>
    <button
      class="q-btn icon-btn settings-gear"
      type="button"
      :aria-label="t('settings')"
      :title="t('settings')"
      @click="toggleSettings"
    >
      <q-icon
        size="16"
        name="settings"
      />
    </button>
    <LanguageSwitch />
    <input
      ref="fileRef"
      type="file"
      accept="application/json"
      style="display:none"
      @change="onFile"
    >
  </header>
</template>
