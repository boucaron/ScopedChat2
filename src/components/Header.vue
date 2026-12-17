<script lang="ts" setup>
import { ref } from 'vue'
import ForkNav from './ForkNav.vue'
import MenuBar from './MenuBar.vue'
import { useAppLocale } from '../i18n/app'

// The app header: fork back+forward nav, and the eight session/context controls
// (New / Clear / Fork / Fork selection / Remove / Restore / Import / Export),
// moved on 17 Dec 2026 (row A slice 1) out of this file and into the native
// MenuBar.vue as Session / Context / View rows -- bindings, labels and behavior
// unchanged. The hidden Import file input moved with its row.
// Slice 2 (17 Dec 2026, same row): the Day/Night flip button and the 9-locale
// language select moved too -- Day Mode / Night Mode rows and a Language row that
// opens the nine native names, the way NoteNode's View group holds them; the flip
// writes go straight to the darkMode.ts writers through src/ui/menuGroups.ts.
// Slice 3 (17 Dec 2026, same row): the mobile surface -- a drawer toggle button, a
// backdrop and a 260px left drawer shelled HERE, holding the same MenuBar rendered
// with variant="drawer" (NoteNode shells its drawer in BrowseChrome.vue:6-21 and
// :51-62 and keeps the flag in its chrome model; there is no chrome model here, so
// the flag below is this file's one local ref -- 0 app wiring crosses it).
// Below 1024px the bar hides and the toggle answers, Quasar's own thresholds copied.
// Style alignment (17 Dec 2026, the owner's word "align based on NoteNode"): a spacer div
// sits before the bar -- .native-header .spacer (app.css) carries flex: 1, the native mirror
// of .q-toolbar__title (quasar.css:6031-6033, flex 1 1 0%), which is what pushes NoteNode's
// menu groups to the right end of its toolbar.
// The endpoint / key / model inputs moved to the Settings dialog (ControlsRow),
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

// The drawer flag -- the one piece of state this presentational file holds, the
// analogue of NoteNode's model.mobileMenuOpen (written by its toggle button AND by
// the drawer itself; here by the toggle button and the backdrop).
const mobileMenuOpen = ref(false)

// Opens the settings dialog (rendered by ControlsRow) that holds the optional
// request-body toggles, so the header's session bar stays clean.
function toggleSettings() {
  emit('toggle-settings')
}

// (17 Dec 2026, slice 2) The theme-toggle comment that stood here told how the button
// moved `isDark` through the darkMode.ts writers -- boot seeds the flag (main.ts), the
// writers move Quasar's Dark plugin with them, and Vditor re-themes through the same
// flag (VEditor.vue). 0 of that mechanism changed when the button moved: it is now a
// pair of View rows (Day Mode / Night Mode) calling those same writers. Only its
// surface moved.
const { t } = useAppLocale()
</script>

<template>
  <header class="q-header native-header">
    <button
      class="q-btn icon-btn menu-drawer-toggle"
      type="button"
      :aria-label="t('menuBar')"
      :title="t('menuBar')"
      aria-haspopup="true"
      :aria-expanded="mobileMenuOpen"
      @click="mobileMenuOpen = !mobileMenuOpen"
    >
      <q-icon
        size="16"
        name="navigation"
      />
    </button>
    <strong>{{ t('brand') }}</strong>
    <ForkNav
      :fork-mode="forkMode"
      :prev-fork-session="prevForkSession"
      :next-fork-session="nextForkSession"
    />
    <div class="spacer" />
    <MenuBar
      :new-now="newNow"
      :clear-session="clearSession"
      :fork="fork"
      :remove="remove"
      :restore="restore"
      :export-all="exportAll"
      :on-file="onFile"
    />
    <div
      v-if="mobileMenuOpen"
      class="menu-drawer-backdrop"
      @click="mobileMenuOpen = false"
    />
    <aside
      v-if="mobileMenuOpen"
      class="menu-drawer"
      role="dialog"
      aria-modal="true"
      :aria-label="t('menuBar')"
      @click.stop
    >
      <MenuBar
        variant="drawer"
        :new-now="newNow"
        :clear-session="clearSession"
        :fork="fork"
        :remove="remove"
        :restore="restore"
        :export-all="exportAll"
        :on-file="onFile"
      />
    </aside>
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
  </header>
</template>
