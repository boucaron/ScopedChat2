import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import pkg from './package.json'

// The About dialog's version line (17 Dec 2026): the package version is INJECTED here so
// the component never carries a hand-copied number -- one source (package.json), the
// dialog always tells the truth. Mirrored in vitest.config.ts so the test suite reads the
// same value.

// Dev proxy target: the OpenAI-compatible inference server the SPA talks to.
//
// PRECEDENCE & CORS MODEL (see src/llm.ts `resolveEndpoint`):
//  - Loopback hosts (localhost / 127.0.0.1 / [::1]) are routed through this
//    proxy to stay CORS-free; the origin here decides the local server. Keep
//    VITE_ENDPOINT (below) and the app's loopback default 127.0.0.1:8080
//    pointing at the same machine. For REMOTE hosts the user's session
//    configuration wins and the request goes direct, so that server must allow
//    CORS for the dev origin.
//
// VITE_ENDPOINT is the single build-time value that drives BOTH this proxy
// target and the app's default endpoint in useSession, so loopback routing and
// the app default never disagree. It is read from real env vars (process.env)
// AND from .env files (loadEnv) — .env files do NOT auto-populate process.env.
// Only the origin is kept here (any trailing /path is dropped) so the /v1
// mount below is re-added by the proxy; the app's default endpoint includes
// /v1, this one must not.
function resolveProxyTarget(): string {
  const merged = { ...loadEnv('development', process.cwd(), ''), ...process.env }
  const ep = merged.VITE_ENDPOINT || merged.VITE_PROXY_TARGET
  if (!ep) return 'http://127.0.0.1:8080'
  try {
    const u = new URL(ep)
    return `${u.protocol}//${u.host}`
  } catch {
    return ep
  }
}
const proxyTarget = resolveProxyTarget()

export default defineConfig({
  plugins: [vue()],
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(pkg.version),
  },
  server: {
    proxy: {
      '/v1': {
        target: proxyTarget,
        changeOrigin: true,
      },
    },
  },
})
