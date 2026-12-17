import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { Quasar } from 'quasar'
import pkg from './package.json'

// Quasar's default "quasar" specifier throws under SSR-less runtimes
// (jsdom / Vitest): "The SSR server build was installed without an ssrContext".
// Alias it to the browser client build so Quasar components render in tests.
const quasarClient = path.resolve(fileURLToPath(new URL('./node_modules/quasar/dist/quasar.client.js', import.meta.url)))

// The 7 App-mounting suites render the Quasar-skinned App.vue, so the Quasar
// plugin is installed globally on every test app (gives $q / $darkMode injects).
// The pure composable / logic suites don't touch Quasar.
// Quasar / Vditor CSS is not needed in jsdom tests (tests assert DOM/behavior,
// not styles); it is loaded in index.html for the real app.
export default defineConfig({
  plugins: [vue()],
  // The About dialog's version pin reads this -- the same injection the app build does
  // (vite.config.ts), so the suite and the shipped dialog see one number.
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(pkg.version),
  },
  resolve: {
    // Route the bare "quasar" specifier to the browser client build so the
    // Quasar-skinned components mount under jsdom without an SSR context.
    alias: { quasar: quasarClient },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test.setup.ts'],
    include: ['src/**/*.{test,spec}.{js,ts}'],
    // Keep Quasar's ESM under jsdom from being SSR-detected outside the alias.
    server: { deps: { inline: ['quasar'] } },
    appConfig: {
      plugins: [[Quasar, { connect: { inject: { $q: true, $darkMode: true } } }]],
    },
  },
})
