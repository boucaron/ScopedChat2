import { createApp } from 'vue'
import { Quasar, QIcon, type QuasarPluginOptions } from 'quasar'
// QIcon registered globally so the <q-icon> usages in the header / composer /
// settings dialog actually render (Quasar-as-library does not auto-register
// components; the plugin only provides styles + $q). It falls back to the
// Material Icons ligature set, matching the font loaded in public/.
// Base Quasar stylesheet (q-* classes) loaded in the entry. The app's native-
// element skin (compact, consistent theming) follows so it can override it.
import 'quasar/dist/quasar.css'
import 'vditor/dist/index.css'
import './styles/app.css'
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
app
  .use(Quasar, {
    config: {
      dark: true
    },
    connect: {
      inject: {
        $q: true
      }
    }
  } as unknown as QuasarPluginOptions)
  .mount('#app')
