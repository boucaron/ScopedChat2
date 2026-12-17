<script lang="ts" setup>
import { ref } from 'vue'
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
// Slice 4 (17 Dec 2026, the owner's word "The mobile menu is not ok, have a look how it is
// done in NoteNode and use it as guideline to fix the ScopedChat2 one"): the mobile surface
// is Quasar's OWN q-drawer now, mirroring NoteNode's BrowseChrome.vue:51-62 prop for prop --
// side left, overlay, behavior mobile, bordered, width 260, swipe-open, swipe-close. The
// hand-rolled backdrop div and v-if aside are OUT: Quasar draws its own backdrop (tap
// outside closes -- QDrawer.js renders it with onClick: hide), mounts the drawer ONCE (the
// expansion state now survives between opens -- slice 3's named gap closed) and carries the
// slide plus the swipe gestures (the other named gap; no jsdom test can read those).
// App.vue wraps the shell in q-layout because QDrawer refuses to mount outside one
// (QDrawer.js: "QDrawer needs to be child of QLayout"). The flag below stays this file's
// one local ref, wired through the drawer's v-model as NoteNode's model.mobileMenuOpen is.
// Style alignment (17 Dec 2026, the owner's word "align based on NoteNode"): a spacer div
// sits before the bar -- .native-header .spacer (app.css) carries flex: 1, the native mirror
// of .q-toolbar__title (quasar.css:6031-6033, flex 1 1 0%), which is what pushes NoteNode's
// menu groups to the right end of its toolbar.
// The endpoint / key / model inputs moved to the Settings dialog (ControlsRow),
// which now owns the Connection group. Pure presentational — every binding
// forwards to a prop owned by App.vue's composable wiring, so behavior is
// unchanged from the reference.
// Native elements styled with Quasar's q-* classes (Quasar-as-library skin).
// Session mechanism (17 Dec 2026, the tab act): ForkNav and the fork-window hash
// modes are GONE. Session switching lives on the TabBar, which App.vue places
// between ControlsRow and ChatList. 0 line above this note changed.
defineProps<{
  newNow: () => void
  clearSession: () => void
  fork: (isSel?: boolean) => void
  remove: () => void
  restore: () => void
  selectAll: () => void
  unselectAll: () => void
  exportAll: () => void
  onFile: (e: Event) => void
  aboutNow: () => void
  closeTabNow: () => void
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

// Header logo (17 Dec 2026, the owner's word "Also add the icon on the top left just
// before 'ScopedChat2'"): the public/icons/logo-48.png derived from public/logo.png --
// the 24px slot reads it crisp at 2x DPR for 5,131 bytes instead of the 1.4 MB original.
// BOUND constant, not a static template src -- the AboutDialog.vue finding (Vite asset-
// import rewrite kills every vitest suite that mounts the app) applies here too.
const LOGO_SRC = '/icons/logo-48.png'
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
    <img
      class="app-logo"
      :src="LOGO_SRC"
      alt="ScopedChat2"
    >
    <strong>{{ t('brand') }}</strong>
    <div class="spacer" />
    <MenuBar
      :new-now="newNow"
      :clear-session="clearSession"
      :fork="fork"
      :remove="remove"
      :restore="restore"
      :select-all="selectAll"
      :unselect-all="unselectAll"
      :export-all="exportAll"
      :on-file="onFile"
      :about-now="aboutNow"
      :close-tab-now="closeTabNow"
    />
    <q-drawer
      v-model="mobileMenuOpen"
      class="menu-drawer"
      side="left"
      overlay
      behavior="mobile"
      bordered
      :width="260"
      swipe-open
      swipe-close
    >
      <MenuBar
        variant="drawer"
        :new-now="newNow"
        :clear-session="clearSession"
        :fork="fork"
        :remove="remove"
        :restore="restore"
        :select-all="selectAll"
        :unselect-all="unselectAll"
        :export-all="exportAll"
        :on-file="onFile"
        :about-now="aboutNow"
        :close-tab-now="closeTabNow"
      />
    </q-drawer>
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
