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
const props = defineProps<{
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
      @click="darkMode = !darkMode"
      :aria-label="t('darkMode')"
      :title="t('darkMode')"
      role="switch"
      :aria-checked="darkMode"
      type="button"
    >🌙</button>
    <ForkNav
      :fork-mode="forkMode"
      :prev-fork-session="prevForkSession"
      :next-fork-session="nextForkSession"
    />
    <button @click="newNow">{{ t('newSession') }}</button>
    <button @click="clearSession">{{ t('clearSession') }}</button>
    <button @click="fork(false)">{{ t('forkSession') }}</button>
    <button @click="fork(true)">{{ t('forkSelection') }}</button>
    <button @click="remove">{{ t('removeFromContext') }}</button>
    <button @click="restore">{{ t('restoreFromContext') }}</button>
    <button @click="exportAll">{{ t('exportAll') }}</button>
    <button class="q-btn" @click="pickImport">{{ t('importSession') }}</button>
    <button
      class="q-btn icon-btn settings-gear"
      type="button"
      @click="toggleSettings"
      :aria-label="t('settings')"
      :title="t('settings')"
    >⚙</button>
    <LanguageSwitch />
    <input
      ref="fileRef"
      type="file"
      accept="application/json"
      style="display:none"
      @change="onFile"
    />
  </header>
</template>
