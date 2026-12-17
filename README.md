# ScopedChat2

<div align="center">

<!-- The logo asset at FULL resolution (1254x1254 original, 1,426,852 bytes), committed
     byte-exact at public/logo.png (17 Dec 2026, the owner's word "I want to integrate
     this asset in high resolution, the readme of ScopedChat2"). -->
![ScopedChat2 logo](public/logo.png)

ScopedChat2 is in **experimental** status — the domain layer is stable and well
tested, but the UI and integrations may change between versions. Use it for
personal/local setups; don't rely on it in production yet.

ScopedChat2 is a small, local-first chat web app for OpenAI-compatible and
llama.cpp inference servers. It runs a session entirely in your browser, talks
to a local or LAN endpoint through Vite's dev proxy (no CORS needed on loopback),
and renders Markdown with [Quasar](https://quasar.dev) + [Vditor](https://github.com/Vanessa219/vditor).

**This is a continuation of the `ScopedChat` proof-of-concept**, whose stable
**domain layer** (session model, `buildMessages`, fork/modify/remove-restore logic,
and tests) is kept untouched here. ScopedChat2 builds on top of it with a
**friendlier UI** ([Quasar](https://quasar.dev)) and a **real Markdown editor**
([Vditor](https://github.com/Vanessa219/vditor)), plus streaming thinking tokens,
a selectable thinking level, dark mode, and nine languages.

**[Repository](https://github.com/boucaron/ScopedChat2)** · **[Issues](https://github.com/boucaron/ScopedChat2/issues)** · **[Getting Started](#getting-started)** · **[How it works](#how-it-works)**

</div>

---

## 🤔 Why

The **context is a scarce resource**. It has a limited capacity, and the larger it
becomes, the more expensive and difficult it is to process effectively. You cannot
simply keep ingesting more and more data — and more context is not necessarily
better context: performance degrades well before the hard limit, because the model
has to reason over increasingly large amounts of information.

ScopedChat2's answer is to make the context a **curatable artifact** rather than an
append-only log. The items of a session can be **removed from — and restored to —
the model's context without ever being deleted from the session**: the working
context is an explicit, mutable **projection** of an immutable history, with the
user as the curator.

Three operations on that projection:

- **Remove / restore** — drop a turn from the model's context while keeping it
  stored, and bring it back any time (`hideItems` / *Restore*)
- **Inline edit** — modify a turn; the turns that follow it are superseded and
  hidden from the context, but remain restorable
- **Fork, and selective fork** — the classic fork (whole session, source
  untouched) plus a variant where you choose exactly which items the new context
  carries

It stays honest about what the model actually sees: the single `buildMessages()`
that renders the visible working-memory list is the same list POSTed to the model,
so the context is always visible and editable instead of implicit. Priorities in
that order: **quality** first (don't contaminate the model with stale,
contradictory or wrong turns), then **size**, then **performance**.

The reasoning behind these choices is written up in the
[LLM repository](https://github.com/boucaron/llm-system-lab).

## 📸 Screenshot

![ScopedChat2 screenshot](ScopedChat2.png)

## ✨ Features

- **Local-first sessions** — every conversation is stored in `localStorage`; import/export as JSON.
- **Thinking tokens** — streams the model's reasoning/thinking inline, with an always-visible show/hide toggle.
- **Selectable thinking level** — `off / low / medium / high`, mapped to `reasoning_effort` (OpenAI) or `thinking_budget` (llama.cpp).
- **OpenAI-compatible + llama.cpp** — works with any compatible endpoint, on loopback or the LAN.
- **Markdown rendering** — messages render through Vditor (read-only) in a compact Quasar skin, and the composer + inline edits use the same Vditor instance.
- **Fork & modify** — fork a session or a selection, edit messages in place, resend.
- **9 languages** — en, de, es, fr, ja, ko, pt-BR, ru, zh-CN; remembered per browser.
- **Dark mode** — real theming, keyed off Quasar's `body--dark` class.

---

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) 20.19+ (or 22.12+) and [npm](https://www.npmjs.com/) — required by Vite 8

### Clone

```bash
git clone https://github.com/boucaron/ScopedChat2.git
cd ScopedChat2
```

### Install

```bash
npm install
```

### Configure

ScopedChat2 talks to an OpenAI-compatible inference server. The single build-time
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
- **Composer / inline-edit / Markdown:** [Vditor](https://github.com/Vanessa219/vditor)
  through `src/components/VEditor.vue` — used for the composer, inline edits, and
  read-only message rendering in the real app. Under the test environment it falls
  back to a native `<textarea>`/plain text so the test suite stays deterministic.
- **Domain layer is framework-agnostic:** composables, store, session, and memory
  stay untouched and are fully covered by unit tests.

```
src/
├─ App.vue               # root component (composable wiring)
├─ main.ts               # Quasar library bootstrap + stylesheet imports
├─ components/           # Header, ControlsRow, ChatList, Composer, ForkNav, Markdown, VEditor, MenuBar
├─ composables/          # useSend, useSession, useFork, useEditing, useRequestSettings
├─ i18n/                 # app strings + Vditor language (9 locales)
├─ styles/app.css        # app design system (--sc-* vars) and Vditor theming
└─ llm.ts                # streaming chat + endpoint resolution / dev-proxy routing
```

### How it works

ScopedChat2 resolves the configured endpoint in [`src/llm.ts`](src/llm.ts):

- **Loopback** (localhost / 127.0.0.1) → requests go through Vite's same-origin
  `/v1` proxy, so no CORS is required.
- **Remote** hosts → fetched directly and must send CORS for the dev origin.
- **Production** → the endpoint is used verbatim.

The endpoint is driven at build time by `VITE_ENDPOINT`
([`.env.example`](.env.example), read via `loadEnv` in
[`vite.config.ts`](vite.config.ts)); the session settings field provides the
remembered default and live override for CORS-enabled servers.

---

## 📚 Further reading

- [LLM — Local LLM Experiments](https://github.com/boucaron/llm-system-lab) — the context
  engineering behind this app:
  [Context Engineering: Practical Experiments](https://github.com/boucaron/llm-system-lab/blob/main/context-engineering-practical-experiments.md),
  the [context primitives](https://github.com/boucaron/llm-system-lab/blob/main/context-engineering-primitives.md)
  draft this app implements by hand, and
  [the primitives paper against a real harness](https://github.com/boucaron/llm-system-lab/blob/main/context-primitives-vs-pi.md).
- [ScopedChat](https://github.com/boucaron/ScopedChat) — the original
  proof-of-concept whose domain layer this repo keeps.

## 📄 License

This project is licensed under the [BSD Zero-Clause License](LICENSE).
