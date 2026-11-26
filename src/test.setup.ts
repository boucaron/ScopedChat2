import { createApp, type App as AppType } from 'vue'
import { Quasar } from 'quasar'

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
