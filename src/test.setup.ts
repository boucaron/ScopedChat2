import { createApp, type App as AppType } from 'vue'
import { Quasar, QDrawer, QExpansionItem, QItem, QItemSection, QLayout, QList, Ripple } from 'quasar'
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

// jsdom ships no Web Animations API and QExpansionItem slides its body with el.animate
// (quasar.client.js :14295, onfinish + the cancel/reverse of an interrupted slide) -- an
// inert stand-in carrying exactly those members keeps the expansion's RENDER intact; the
// animation itself is a no-op and Quasar's 330ms timer fallback settles the style.
{
  const proto = Element.prototype as unknown as {
    animate?: (k: unknown, o?: unknown) => {
      onfinish: ((ev: Event) => unknown) | null
      cancel(): void
      reverse(): void
      effect: { target: unknown }
    }
  }
  if (typeof proto.animate !== 'function') {
    proto.animate = () => ({ onfinish: null, cancel() {}, reverse() {}, effect: { target: null } })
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
  'q-drawer': QDrawer,
  // Slice 5 (17 Dec 2026, the drawer-content act): the MenuBar drawer branch mounts
  // NoteNode's Quasar markup -- these are what it renders.
  'q-list': QList,
  'q-expansion-item': QExpansionItem,
  'q-item': QItem,
  'q-item-section': QItemSection
}
// v-ripple on the drawer rows resolves through the globally registered directive.
config.global.directives = {
  ...(config.global.directives ?? {}),
  ripple: Ripple
}
