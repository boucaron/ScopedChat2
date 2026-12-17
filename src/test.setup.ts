import { createApp, type App as AppType } from 'vue'
import { Quasar, QDrawer, QLayout } from 'quasar'
import { config } from '@vue/test-utils'

const orig = createApp.bind(createApp)
;(globalThis as any).__origCreateApp = orig
;(globalThis as any).createApp = function patched(this: any, ...args: any[]): AppType {
  const app = orig(...(args as [any])) as any
  try { app.use(Quasar, { connect: { inject: { $q: true, $darkMode: true } } }) } catch {}
  return app
}

try {
  Object.defineProperty(createApp, '__patched', true)
} catch {}

// jsdom ships no ResizeObserver and QLayout observes itself with one (quasar.client.js
// :7994) -- an inert stub keeps the measurement hooks alive without effect in tests.
if (typeof (globalThis as unknown as Record<string, unknown>).ResizeObserver === 'undefined') {
  (globalThis as unknown as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

// 17 Dec 2026 (the mobile drawer act): the patch above never reached the test apps --
// @vue/test-utils mounts with its OWN createApp import, so under jsdom the Quasar plugin
// was never installed and 0 component ever registered: q-icon rendered as an inert custom
// element in every test while the browser build (main.ts registers QIcon) drew a real
// glyph. The q-drawer now does real work (reads $q + $q.dark, mounts a layout-provided
// aside, tracks a model), so the two components App.vue/Header.vue mount get installed
// through VTU's own global config, mirroring main.ts's manual registration. Quasar with
// no `components` option registers 0 component (quasar.client.js prepareApp checks
// uiOpts.components) -- installing it here supplies $q only, exactly like the app, and
// q-icon stays inert in jsdom: 0 existing textContent pin changes.
config.global.plugins = [...(config.global.plugins ?? []), Quasar]
config.global.components = {
  ...(config.global.components ?? {}),
  'q-layout': QLayout,
  'q-drawer': QDrawer
}
