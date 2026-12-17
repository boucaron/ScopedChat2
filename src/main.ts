import { createApp } from 'vue'
import { Quasar, QIcon, QDrawer, QLayout, QExpansionItem, QItem, QItemSection, QList, Ripple, type QuasarPluginOptions } from 'quasar'
// QIcon registered globally so the <q-icon> usages in the header / composer /
// settings dialog actually render (Quasar-as-library does not auto-register
// components; the plugin only provides styles + $q). It falls back to the
// Material Icons ligature set, matching the font loaded in public/.
// Base Quasar stylesheet (q-* classes) loaded in the entry. The app's native-
// element skin (compact, consistent theming) follows so it can override it.
import 'quasar/dist/quasar.css'
import 'vditor/dist/index.css'
import './styles/app.css'
import { PREFERS_DARK_QUERY, isDark, prefersDarkAtBoot } from './darkMode'
// font stylesheet + its woff2 are vendored under public/ (served from /
// via index.html's <link>) because @quasar/extras has NO public .css subpath in
// its exports map (rolldown refuses it).
import 'quasar/dist/quasar.css'
import App from './App.vue'

// Quasar integrated as a library (Quasar-as-library skin + Material Icons).
// The app is built on native elements (styled with Quasar's q-* classes), so no
// `$q`/`$darkMode` inject is required at runtime. Dark mode is real, not an inject:
// `config.dark` is consumed by Quasar's Dark plugin, which toggles the `body--dark`
// class the stylesheet keys its dark rules to (see public/material-icons.css /
// quasar.css). The `connect` option is a runtime-only config that the shipped d.ts
// omits, hence the cast. All ScopedChat logic (composables, store, session/memory)
// stays framework-agnostic and untouched.
const app = createApp(App)
app.component('q-icon', QIcon)
// Same manual registration for the mobile drawer pair (17 Dec 2026, the drawer act):
// <q-layout> in App.vue and <q-drawer> in Header.vue -- registered here the way q-icon
// is, so the browser build resolves them whatever the plugin install registers itself.
app.component('q-layout', QLayout)
app.component('q-drawer', QDrawer)
// Slice 5 (17 Dec 2026, the drawer-content act): the MenuBar DRAWER branch renders
// NoteNode's Quasar markup now (q-list / q-expansion-item / q-item / q-item-section) and
// its rows carry v-ripple -- the bar branch stays native. Registered the same manual way.
app.component('q-list', QList)
app.component('q-expansion-item', QExpansionItem)
app.component('q-item', QItem)
app.component('q-item-section', QItemSection)
app.directive('ripple', Ripple)
// Seed the single flag once from the OS answer, then hand the same value to
// Quasar's Dark plugin at install -- boot seeds, the header toggle (through
// darkMode.ts writers) moves.
isDark.value = prefersDarkAtBoot(() => window.matchMedia(PREFERS_DARK_QUERY))
app
  .use(Quasar, {
    config: {
      // NoteNode's practice reused (2026-12-16): follow `prefers-color-scheme`
      // AT BOOT instead of forcing dark. YES -> night face (body--dark, and
      // VEditor maps the same answer to Vditor theme 'dark'); anything else
      // (no reader, a throw) fails safe to the light face. Boot seeds only --
      // the header toggle moves the face mid-session, a reload re-reads the OS.
      dark: isDark.value
    },
    connect: {
      inject: {
        $q: true
      }
    }
  } as unknown as QuasarPluginOptions)
  .mount('#app')
