<br/>

# ScopedChat

<div align="center">

ScopedChat is a small, local-first chat web app for OpenAI-compatible and
llama.cpp inference servers. It runs a session entirely in your browser, talks
to a local or LAN endpoint through Vite's dev proxy (no CORS needed on loopback),
and renders Markdown with [Quasar](https://quasar.dev) + [Vditor](https://github.com/Vanessa219/vditor).

**Live demo** · **Issues** · **[Getting Started](#getting-started)** · **[How it works](#how-it-works)** · **[Contributing](#contributing)**

</div>

---

## ✨ Features

- **Local-first sessions** — every conversation is stored in `localStorage`; import/export as JSON.
- **Thinking tokens** — streams the model's reasoning/thinking inline, with a always-visible show/hide toggle.
- **Selectable thinking level** — `off / low / medium / high`, mapped to `reasoning_effort` (OpenAI) or `thinking_budget` (llama.cpp).
- **OpenAI-compatible + llama.cpp** — works with any compatible endpoint, on loopback or the LAN.
- **Markdown rendering** — messages render through Vditor (read-only) in a compact Quasar skin.
- **Fork & modify** — fork a session or a selection, edit messages in place, resend.
- **9 languages** — en, de, es, fr, ja, ko, pt-BR, ru, zh-CN; remembered per browser.
- **Dark mode** — real theming, keyed off Quasar's `body--dark` class.

---

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) 18+ and [npm](https://www.npmjs.com/)

### Install

```bash
npm install
```

### Configure

ScopedChat talks to an OpenAI-compatible inference server. The single build-time
variable controls both the Vite dev-proxy target **and** the app's default
endpoint.

```bash
cp .env.example .env
```

| Variable         | Default                      | Meaning                                                                 |
|------------------|------------------------------|-------------------------------------------------------------------------|
| `VITE_ENDPOINT`  | `http://localhost:8080/v1`   | Full endpoint (incl. `/v1`). Drives the dev-proxy target and the app default. |

Loopback endpoints (`localhost` / `127.0.0.1`) route through Vite's same-origin
`/v1` proxy, so the server needs **no CORS headers**. Any **remote / non-loopback**
host is hit directly and must send `Access-Control-Allow-Origin` for the dev origin.

> Set your preferred endpoint per session in the settings dialog — it's remembered
> and used for any server that already sends CORS.

### Run

```bash
npm run dev      # Vite dev server on http://localhost:5173
npm run build    # production build to dist/
npm run preview  # preview the production build
```

---

## 🧰 Development

```bash
npm run test          # run the Vitest suite (jsdom)
npm run typecheck     # vue-tsc --noEmit
```

### Architecture

- **Framework:** Vue 3.5 + [Quasar](https://quasar.dev) as a *library* (native
  elements skinned with Quasar's `q-*` classes — not the full scaffold).
- **Editor / Markdown:** [Vditor](https://github.com/Vanessa219/vditor) for read-only
  message rendering; the composer stays a native `<textarea>` (kept test-safe).
- **Domain layer is framework-agnostic:** composables, store, session, and memory
  stay untouched and are fully covered by unit tests.

```
src/
├─ App.vue               # root component (composable wiring)
├─ main.ts               # Quasar library bootstrap + stylesheet imports
├─ components/           # Header, ControlsRow, ChatList, Composer, ForkNav, Markdown, VEditor, LanguageSwitch
├─ composables/          # useSend, useSession, useFork, useEditing, useRequestSettings
├─ i18n/                 # app strings + Vditor language (9 locales)
├─ styles/app.css        # app design system (--sc-* vars) and Vditor theming
└─ llm.ts                # streaming chat + endpoint resolution / dev-proxy routing
```

### How it works

ScopedChat resolves the configured endpoint in [`src/llm.ts`](src/llm.ts):

- **Loopback** (localhost / 127.0.0.1) → requests go through Vite's same-origin
  `/v1` proxy, so no CORS is required.
- **Remote** hosts → fetched directly and must send CORS for the dev origin.
- **Production** → the endpoint is used verbatim.

The endpoint is driven at build time by `VITE_ENDPOINT`
([`.env.example`](.env.example), read via `loadEnv` in
[`vite.config.ts`](vite.config.ts)); the session settings field provides the
remembered default and live override for CORS-enabled servers.

---

## 🤝 Contributing

Contributions are welcome. When changing any component, keep the existing DOM
contracts intact so the test suite stays green (e.g. the composer placeholder
`Message…`, item `border-radius: 6px`, exact button labels, and the
Header → ControlsRow → ChatList → Composer render order).

1. Fork the repo
2. Create your feature branch (`git checkout -b feat/your-feature`)
3. Commit your changes (`npm run test` + `npm run typecheck` must pass)
4. Open a pull request

---

## 📄 License

This project is licensed under the [BSD Zero-Clause License](LICENSE).
