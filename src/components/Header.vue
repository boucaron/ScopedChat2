<script lang="ts" setup>
import ForkNav from './ForkNav.vue'
import MenuBar from './MenuBar.vue'
import LanguageSwitch from './LanguageSwitch.vue'
import { useAppLocale } from '../i18n/app'
import { isDark, setDayMode, setNightMode } from '../darkMode'

// The app header: fork back+forward nav, and the eight session/context controls
// (New / Clear / Fork / Fork selection / Remove / Restore / Import / Export),
// moved on 17 Dec 2026 (row A slice 1) out of this file and into the native
// MenuBar.vue as Session / Context / View rows -- bindings, labels and behavior
// unchanged. The hidden Import file input moved with its row. The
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

// Opens the settings dialog (rendered by ControlsRow) that holds the optional
// request-body toggles, so the header's session bar stays clean.
function toggleSettings() {
  emit('toggle-settings')
}

// Theme toggle (2026-12-16, NoteNode shape): it no longer owns a private
// flag nor hand-pushes the body--dark class. It reads and moves the single
// `isDark` flag through the darkMode.ts writers, each of which moves Quasar's
// Dark plugin with it -- boot seeds the flag (main.ts), this button changes
// it mid-session, and Vditor re-themes through the same flag (VEditor.vue).
// The old private `ref(true)` with an immediate classList toggle overrode the
// boot answer on every light boot -- that was the day-mode side effect.
const { t } = useAppLocale()
function flipMode() {
  if (isDark.value) {
    setDayMode()
  } else {
    setNightMode()
  }
}
</script>

<template>
  <header class="q-header native-header">
    <strong>{{ t('brand') }}</strong>
    <button
      class="q-btn icon-btn"
      :aria-label="t('darkMode')"
      :title="t('darkMode')"
      role="switch"
      :aria-checked="isDark"
      type="button"
      @click="flipMode"
    >
      <q-icon
        size="16"
        :name="isDark ? 'light_mode' : 'dark_mode'"
      />
    </button>
    <ForkNav
      :fork-mode="forkMode"
      :prev-fork-session="prevForkSession"
      :next-fork-session="nextForkSession"
    />
    <MenuBar
      :new-now="newNow"
      :clear-session="clearSession"
      :fork="fork"
      :remove="remove"
      :restore="restore"
      :export-all="exportAll"
      :on-file="onFile"
    />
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
  </header>
</template>
