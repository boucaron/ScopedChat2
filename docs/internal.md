# Development log — ScopedChat

Internal, running notes on decisions made during development. This is **not**
user-facing — see the [`README`](../README.md) for the public overview. Kept here
so future sessions have context; it is intentionally kept lean and deduplicated.

> If you're starting fresh, read the `README` first. Only open this file if you're
> picking up in-flight decisions.

---

## Stack & framing

- **Vite 8 + Vitest 5**, Vue **3.5.45**.
- **Quasar 2.36** used as a **library** (not the full `@quasar/app-vite` scaffold).
- **Vditor 4.0.1** for Markdown rendering of the message list.
- The **domain layer stays framework-agnostic** and untouched: `types.ts`,
  `session.ts`, `memory.ts`, `llm.ts`, `store.ts`, `composables/*`, `__tests__/*`.
- Test env: jsdom 31. `vue-tsc --noEmit` clean; Vitest **75/75** across 16 files; ESLint (`npm run lint`) clean.

---

## Key decisions

### Composer & editor — native, not a live Vditor

- Composer stays a native `<textarea>` (the `QInput type="textarea"` path yields a
  native `<textarea>` in jsdom). A live Vditor editor does **not** render in jsdom,
  so it can't be a testable composer.
- Read-only messages render through the same `VEditor` in `disabled` mode in the
  browser; under `MODE === 'test'` it falls back to synchronous plain text
  (no test content is Markdown, so no Vditor instance mounts in the suite).
- `Vditor.md2html` is only called for content that actually contains Markdown
  syntax (needs a macrotask; tests must settle within 2 microtasks).

### Critical DOM contracts (preserve when rewriting SFCs)

- Composer input: `textarea[placeholder*="Message"]`.
- Inline-edit draft: `w.find('textarea')` must resolve to the ChatList edit
  textarea, not the composer's. Keep order **Header → ControlsRow → ChatList →
  Composer** in `App.vue` (ChatList edit `<textarea>` appears before the composer's).
- Item wrapper: `findAll('[style*="border-radius: 6px"]')` — the item `<div>` must
  carry an **inline** style with `border-radius: 6px` (Quasar uses CSS classes, so
  no false matches).
- Buttons matched by exact `textContent` or `aria-label`: New, Clear, Fork,
  Fork selection, Remove from context, Restore from context, Export, Import, Send,
  Save, Cancel, Modify, Previous session, Next session, Reset settings.
  `'Fork'` vs `'Fork selection'` must stay exact-distinct.
- `fork-pending-transfer` asserts after only 2 microtask flushes — the plain-text
  renderer must stay synchronous.

### Thinking tokens & level (commits `b4dc2bf`, `3103f34`, `227f4eb`)

- `streamChat()` accepts a 7th callback emitting each `delta.reasoning` chunk
  separately from `delta.content`; stored on `SessionItem.reasoning`.
- `useRequestSettings` adds `thinkingLevel` (`off | low | medium | high`, default
  `medium`), persisted under `fcp_thinking_level`. Mapping: OpenAI →
  `reasoning_effort`; llama.cpp → `reasoning_format='auto'` + `reasoning_control=true`
  + `thinking_budget` (512 / 2048 / 4096). `off` sends neither.
- Reasoning box now renders on **every** assistant reply, auto-expands the latest
  reply via a deep `watch` on `props.session.items`, and shows a `noThinking` empty
  state when the server emits no tokens. The control only shows tokens if the
  backend emits `delta.reasoning` — otherwise it's a server-side field question.

### Dev proxy / endpoint routing (`vite.config.ts` + `src/llm.ts`)

- **Decision: keep proxy for loopback, go direct for remote.**
- `VITE_ENDPOINT` (full endpoint incl. `/v1`, default `http://localhost:8080/v1`,
  matching `useSession` `DEFAULT_ENDPOINT`) drives **both** the proxy target origin
  (`127.0.0.1:8080`) and the app default.
- `resolveEndpoint()` in `llm.ts` proxies the request **only** when its origin
  equals the dev proxy target (loopback normalizes to `127.0.0.1`). Any other host
  is hit directly and must send CORS for the dev origin.
- The runtime UI endpoint field **cannot** drive the static Vite proxy — it only
  works for CORS-enabled servers (direct fetch). For a no-CORS LAN server, set
  `VITE_ENDPOINT` at build/run time.
- User confirmed the inference server is reached at the default loopback, so it
  routes through the proxy and needs **no** CORS headers.

### Vditor theming (commit `6c87c6f`)

- Two editable surfaces: the editor root vars (`--panel-*`, `--toolbar-*`,
  `--border-color`, …) were hard-coded light and ignored `body--dark`; the live
  editable `.vditor-reset` text was hard-coded dark-on-dark.
- Fix: `body.body--dark .vditor` remaps root vars to the app `--sc-*` keys; the
  base text and block elements are keyed to `--sc-*` too, so dark mode falls out
  via Quasar's class toggle (no JS observer). Admonition (`.callout`) surfaces are
  keyed to `--sc-*` as well.

### Vditor read-only fade cancel (ported from NoteNode, 2026-12-16)

- Vditor 4.0.1 fades any `disabled()` surface: `index.css:1523/1803` set
  `opacity: 0.3` + `cursor: not-allowed` on
  `pre.vditor-reset[contenteditable="false"]`. Read-only messages render
  through a disabled Vditor, so without a cancel they would paint at 30%.
- Fix (NoteNode's P8 R8.1 template): the attribute stays (it is what makes the
  message read-only); a rule scoped to `.vditor-readonly` cancels the fade and
  the cursor. The composer and the inline-edit box keep Vditor's own busy cue.
- Same path, second defect: `interface` and `disabled` are NOT Vditor options
  (grep `options.disabled` / `options.interface` in `vditor/dist/index.js`
  answers 0), and the old watch never applied `busy` at mount, so read-only
  messages stayed contenteditable. `VEditor` now drops the two fake options and
  calls `disabled()` explicitly right after mount.
- Checks at this stop: `vue-tsc --noEmit` exit 0; eslint 0 errors (7 pre-existing
  `no-explicit-any` warnings); vitest 16 files / 75 tests passed.

### Vditor assets vendored (NoteNode practice reused, 2026-12-16)

- Before: no `cdn` option, so every editor mount fetched lute (~3.7 MB),
  `js/icons/ant.js` and the highlight.js style css from `unpkg.com` (the
  default cdn `https://unpkg.com/vditor@<version>`; only i18n was pre-loaded
  inline). `highlightRender` (vditor/dist/index.js:3159-3166) confirms the
  default code style is `github` fetched from that same cdn.
- Reuse of NoteNode's mechanism, all three of its parts: `scripts/sync-vditor-
  assets.sh` (its four refusals kept: absent dist, pin-vs-installed version
  lock -- caret stripped, stamp-guarded destination, count/byte check),
  `cdn: '/vditor'` in `VEditor.vue`, and `public/vditor/` in `.gitignore`.
- Copy taken at this stop: 530 files / 22,987,560 bytes into git-ignored
  `public/vditor/dist`; served readings: lute 200 / 3,743,299 B, ant icons
  200 / 42,983 B, `github.min.css` 200 / 1,310 B (dev server 5174). Re-run the
  script after every vditor version change.

### ir-marker + shadow palette (NoteNode palette reused, 2026-12-16)

- Cross-check against vditor's var list (index.css `.vditor` :40-84,
  `.vditor--dark` :86-111) found six `--ir-*` editing-marker colors
  (used at index.css:1741-1793; visible when the caret sits inside `#`, `**`,
  `[]` in ir mode -- both apps run ir mode, Options default :14821) and
  `--panel-shadow` unmapped under `body--dark`, so they kept light-tuned hues
  on the dark input bg.
- Fix: `body.body--dark .vditor` gains the seven values verbatim from vditor's
  own `.vditor--dark` block -- the same palette NoteNode delivers through
  `setTheme('dark')`. `--heading-border-color` (wysiwyg footnotes only,
  css:1646), `--resize-*` and `--count-*` (features `enable:false` by default,
  index.js :14799/:14857) were measured NOT applicable to this app and 0 added.

### Mermaid dark theme (NoteNode option line reused, 2026-12-16)

- Symptom (owner's reading): in NoteNode a mermaid diagram repaints with the
  day/night face on a browser reload; in ScopedChat2 it did not.
- Cause, read from the vendor: every fenced-code preview in ir/wysiwyg goes
  through `processCodeRender` -> `mermaidRender(panel, cdn,
  vditor.options.theme)` (index.js:5521), and only `theme === "dark"` sets
  mermaid's own `config.theme = "dark"` (:3817). The default option is
  `theme: "classic"` (:14863) and ScopedChat2 set none -- so diagrams stayed
  light-palette on the dark panel at every mount, and since this app never
  asks the machine (always-dark `dark: true`), a day/night reload changed 0.
  NoteNode passes `theme: editorTheme(isDark)` (`useMarkdownEditor.ts`),
  night-at-boot detection supplies the value, and `data-processed` blocks are
  re-rendered on a fresh mount -- that is the expected repaint on reload.
- Fix: `theme: 'dark'` in the Vditor options (`VEditor.vue`:78) -- the
  always-dark equivalent of NoteNode's mapping. Init cost: the `vditor--dark`
  class only (setTheme.ts :7053-7061, 0 fetch); its var block (0,1,0) stays
  under `body.body--dark .vditor` (0,2,1), so `--sc-*` colors still win.
  `mermaid.min.js` (11.17.2) serves 200 from the vendored copy.
- SUPERSEDED THE SAME DAY, same ask taken to its full NoteNode shape ("Use
  NoteNode stuff"): the constant became the mapping. `src/darkMode.ts` ports
  NoteNode's `prefersDarkAtBoot` (pure reader, fails safe to light on
  NOTHING/BROKEN) and `editorTheme`; `main.ts` boots Quasar
  `dark: prefersDarkAtBoot(matchMedia)` instead of `dark: true`, and
  `VEditor.vue` now runs `theme: editorTheme(prefersDarkAtBoot(...))` per
  mount. Consequence named: the app follows the OS at boot -- a light-OS
  boot now renders the light face (it used to force dark); boot only, a
  mid-session OS flip moves on reload (NoteNode's own ruled limit).
  Pinned by `src/__tests__/darkMode.test.ts` (7 tests; suite 75 -> 82).

### Day-mode side effect found and fixed (2026-12-16, owner's reading)

- The owner reported a side effect of the dark fix and asked for a day-mode
  cross-check. The sweep found the culprit in `Header.vue`: a theme toggle
  DID exist (the earlier "no toggle exists" chat claim was wrong -- the
  sweep had missed this file), but it was a SECOND owner of the fact: a
  private `darkMode = ref(true)` with an `immediate` watcher that
  hand-pushed `document.body.classList.toggle('body--dark', true)`, bypassing
  Quasar's Dark plugin. Consequence after boot-detection landed: a light-OS
  boot was immediately overridden to a dark-looking body, while the Vditor
  instances stayed mounted `classic` -- app face and editor face disagreeing
  (mermaid classic on a dark body, or the reverse after a press, since the
  private ref and the mounted theme never moved each other).
- Fix, NoteNode shape (one owner of one fact, the uiStore pattern condensed):
  `darkMode.ts` now exports the single `isDark` ref plus `setDayMode` /
  `setNightMode`, each moving flag AND `Dark.set` together (mirrors of
  NoteNode's menu handlers). `main.ts` seeds the flag once at boot and hands
  Quasar the same value. `Header.vue` lost its private ref/watch and now
  reads the flag and calls the writers. `VEditor.vue` watches the flag and
  calls `editor.setTheme(editorTheme(v))` -- NoteNode's `setEditorTheme` hook
  shape -- so panels move live and later mermaid renders follow; already
  rendered diagrams repaint on next mount (NoteNode has the same limit).
- The `darkMode` i18n key and the header button were already in place, so 0
  locale files moved (the ASK estimate of 10 locale paths proved
  unnecessary -- said rather than hidden). Tests gained the writer pair:
  suite 82 -> 84. Chat-claim correction kept on the record: finding "no
  toggle exists" was a missed file, not a vendor truth.

### Mount-time theme re-read the OS -- fault fixed (2026-12-16, owner's reading)

- Symptom: in DAY mode, sending a new message showed a very dark background
  where white was expected.
- Cause, this hand's own fault from `e1e4586`: `VEditor.vue` mounted each
  instance with `theme: editorTheme(prefersDarkAtBoot(matchMedia))` -- it
  re-asked the OS per mount. On a dark-reporting OS toggled to day via the
  header: existing instances moved to classic (the live watcher), but every
  instance mounted AFTER the toggle (each newly sent message) got
  `.vditor--dark` and vditor's own `#24292e` panel -- and the app's dark var
  map is keyed to `body--dark`, absent in day mode, so the vendor dark
  palette showed through. A dark box inside the white app.
- Fix: `theme: editorTheme(isDark.value)` -- NoteNode's exact line shape
  (`useMarkdownEditor.ts`: the mount reads the FLAG; the OS is asked once,
  at `main.ts:32`, at boot). `prefersDarkAtBoot` / `PREFERS_DARK_QUERY` now
  have exactly one consumer in the app: main.ts. Checks: typecheck 0,
  eslint 0 errors (7 pre-existing warnings), vitest 17 files / 84 tests.

### Day/night flip forces a mermaid re-render (2026-12-16, owner's ruling)

- Ruling: switching Day/Night must RE-RENDER mermaid with the correct face,
  not wait for the next mount. NoteNode does not do this -- its menu path is
  `setTheme` only, and a painted SVG keeps its face; this app goes one step
  beyond on the owner's word.
- Why a remount is the mechanism: inside `mermaidRender` the item is skipped
  once flagged `data-processed="true"` (index.js:3828, flag set :3847) and
  the SVG replaced the item's source text (`item.innerHTML = mermaidData.svg`,
  :3838) -- the original markdown is no longer in the DOM, so an in-place
  re-render cannot recover it. The instance must be rebuilt from the app's
  own source (`props.value`).
- Implementation: `VEditor.vue` watch(isDark) now destroys the instance and
  calls `mountVditor()` -- the same destroy+remount idiom this file already
  used for locale switches; the remount reads `theme: editorTheme(isDark.value)`
  and re-applies busy. Cost named: a manual theme flip resets caret position
  and undo history in the composer/inline-edit boxes; read-only messages lose
  nothing. No new test mounts Vditor (jsdom path unchanged), 84 tests stand.

### The 3 hardcoded strings join i18n; 'languageLabel' finally has a consumer (2026-12-17, owner ruled ASK 6 yes)

- Audit, re-taken this hand (`sed -n 'Np'` line whole + exact-phrase grep; this
  audit was NOT in this file before this section -- it lived only in the
  untracked HANDOFF.md):
  - `ChatList.vue:257` -- `--><span>Modify</span></button>`: a literal, no `t()`.
  - `LanguageSwitch.vue:38` -- `aria-label="Language"`: a literal, while the same
    element's `:title` and the visible label already used `t('language')`.
  - `VEditor.vue:41` -- `const placeholder = props.placeholder ?? 'Message…
    (Ctrl/Cmd+Enter to send)'`: a literal fallback.
  - Key `languageLabel`: 1 line in the `AppKey` union + 9 table values (143, 197,
    251, 305, 359, 413, 467, 521, 575 -- before this change) and 0 uses in `src/`.
    A key defined everywhere and used nowhere.
- Shape of the fix: 2 new keys (`modify`, `composerPlaceholder`) written into all 9
  locale tables (18 lines) + 2 `AppKey` union lines, all in the ONE file
  `src/i18n/app.ts`. Re-taken count: `src/i18n/app.ts` holds 9 locale tables; the
  HANDOFF's "10 tables" is those 9 plus the `LOCALE_NAMES` display-name map.
- `ChatList.vue` -- `<span>{{ t('modify') }}</span>`. The en_US value is exactly
  `Modify` because the suites match on rendered text: `button.textContent.trim()
  === 'Modify'` (modify-inflight.test.ts:45, modify-resend.test.ts:44) and
  `clickText(w, 'Modify')` (fork-carries-whole-session.test.ts:48,
  save-sends.test.ts:54).
- `LanguageSwitch.vue` -- `:aria-label="t('languageLabel')"`: the dead key gets its
  first consumer (en value 'Select a language', which says more than the bare
  'Language' it replaced). Cost of the swap said plainly: screen readers now announce
  the translated phrase. 0 tests reference the old value -- grep of
  `src/__tests__` for `Language` answers 0.
- `VEditor.vue` -- `const placeholder = computed(() => props.placeholder ??
  t('composerPlaceholder'))`, and `mountVditor` reads `placeholder.value`. Why a
  computed and not the old plain const: this file's own `watch(locale)`
  destroy+remounts the instance, so a mid-session language switch now re-mounts the
  composer in the NEW language instead of keeping the language it first mounted in;
  the jsdom/native `<textarea>` re-renders through the same computed. The en_US
  value is the old literal verbatim, so nothing changes on screen for English and
  the composer selector `textarea[placeholder*="Message"]` (11 lines across 6
  suites) keeps working -- both locale-seed paths land on `en_US` under jsdom:
  `seed()` reads `navigator.language`, jsdom reports `en-US` -> `en_US`, and any
  unresolved value falls through to `DEFAULT_VLANG = 'en_US'`
  (`src/i18n/app.ts` seed, `src/i18n/vditor.ts:45`). 'Message' stays unique to the
  composer: the inline-edit box passes `t('editPlaceholder')` (`ChatList.vue:160`)
  and read-only messages pass `:placeholder="''"` (`Markdown.vue:34`).
- Finding, 0 action taken: the string promises `Ctrl/Cmd+Enter to send` but there is
  no `keydown`/`keyup`/`ctrlKey` handler anywhere in `src/` (grep answers 0) -- only
  the Send button sends. Whether to build the shortcut or fix the text is a later
  ask, not part of this change.
- Checks after the change: vue-tsc 0, eslint 0 errors (the same 7 pre-existing
  `no-explicit-any` warnings), vitest 17 files / 84 tests, vite build ok. 0 new
  dependencies, 0 test files touched, 0 dev-server restart needed (vite hot
  reload). Note: the Verifier commands block below still reads "75/75" -- stale
  committed text, left as committed; the re-taken count is 17 files / 84 tests.

### Ctrl/Cmd+Enter really sends now -- the composer hint stops being a promise with nothing behind it (2026-12-17, owner's "Do 3")

- The finding the row above named, restated: `src/` had 0 hits for
  `keydown`/`keyup`/`ctrlKey` -- only the Send button sent -- while the composer
  hint (now in 9 translations) promised the chord.
- Mechanism: a keydown guard on the composer footer in `Composer.vue`
  (`@keydown.ctrl.enter.prevent` + `@keydown.meta.enter.prevent` -> `trySend()`),
  not a listener on the `<VEditor>` tag. Why: `<VEditor>`'s template is a
  `v-if`/`v-else` fragment root (native `<textarea>` vs the Vditor mount node)
  and Vue drops non-emit listeners on a fragment root; the editor lives INSIDE
  the footer and keydown bubbles (`@vue/test-utils` 2.6.0 domEvents table,
  keydown `bubbles: true`), so one footer handler covers both the jsdom build and
  the browser build.
- Why it cannot fight Vditor: every Enter branch in vditor 4.0.1 is gated on
  `!isCtrl(event)` -- `isCtrl` (`node_modules/vditor/dist/index.js:4495`) is
  platform-aware (Mac: meta only; elsewhere: ctrl only) and the Enter branches at
  :6848, :10396, :10501, :11069 all carry that guard, so Ctrl/Cmd+Enter is a
  chord Vditor leaves alone. `.prevent` blocks the browser's own line insertion.
  Vditor's own hook (`options.keydown`, called at :9684 by `hotkeyEvent`, wired
  for IR :12178, source/split `vditor-sv` :12808, wysiwyg :15251) was NOT used --
  it would have moved send-semantics into the generic editor component.
- Guard parity: `trySend()` refuses exactly what the Send button refuses
  (`busy || !msgInput.trim()`), so a chord can never send what the button would.
- 0 change to the inline-edit box: it is mounted in `ChatList.vue`, outside the
  footer, so Ctrl/Cmd+Enter there still behaves as before (a newline). Wiring that
  box's chord to Save would be a separate ask; not taken.
- New suite `src/__tests__/ctrl-enter-sends.test.ts`, 5 tests: Ctrl+Enter posts
  the draft (1 `streamChat` call, the posted user turn asserted), Cmd+Enter the
  same, plain Enter 0 calls, Shift+Enter 0 calls, blank draft 0 calls -- with
  `.send-btn[disabled]` asserted for that same draft first. Mocks `../llm`, so 0
  network and 0 real Vditor mount.
- Negative control (run, then reverted): the 2 handler lines were removed from
  `Composer.vue` and only that suite re-run -- 2 failed / 3 passed, i.e. the two
  "must send" tests fail without the change and the three "must not send" tests
  are not decoration. `Composer.vue` restored byte for byte (`git diff` shows the
  intended shape only).
- Checks: vue-tsc 0, eslint 0 errors (the same 7 pre-existing `no-explicit-any`
  warnings -- the new suite adds 0 `any`), vitest 18 files / 89 tests, vite build
  ok. Cost: 1 component edit, 1 new test file, 0 new dependencies, 0 i18n value
  change (the en text stays exactly as written), 0 dev-server restart. The counts
  in the section above (17 files / 84 tests) were true at commit `898fbae` and are
  superseded by this one.

### The Day/Night flip cross-fades now -- row N1 copied FROM NoteNode (2026-12-17, owner's "Do N1")

- The direction, named first: the ask of 17 Dec read "align the dark mode of ... NoteNode to ScopedChat2",
  a NoteNode act was written and then taken back at the owner's word ("Revert the last commit on NoteNode
  immediatly !"), and NoteNode now stands at its own `4ee812a` with 0 dark-mode change of 17 Dec in its tree
  (its `style.css` re-reads 154 lines, byte-identical to `858442f`, gate green at `logs/gate/20261217-084512`).
  The direction he meant is NoteNode INTO this app, and this block is the first landing of it.
- What NoteNode had and this app did not: `transition: background-color 0.3s, color 0.3s` on its two mode
  classes -- re-read this stop at `NoteNode/frontend/notenode-app/src/views/BrowseView.vue:160` and `:170`,
  inside `.my-app-dark` and `.my-app-day`. `src/styles/app.css` carried **0** `transition` anywhere before this
  block (measured by grep over the file), so a flip snapped every panel from one palette to the other in one
  frame. Named so the number is not read as "the app had no transitions": Quasar's own stylesheet carries
  plenty -- **236** occurrences of the word in the built CSS -- and 0 of them sit on this skin.
- What was written: one block in `src/styles/app.css`, numstat **40 added / 0 removed**, **605 -> 645** lines
  -- a dated comment plus ONE rule over **15 selectors** carrying the same two properties at the same 0.3s.
  0 JS path moved, 0 test touched, 0 new dependency, 0 byte of `node_modules/` touched.
- Why a host list and not one rule: `transition` is not inherited, and every surface of this skin paints its
  own token background -- each host is cited by line in the comment. The citations were re-taken AFTER the
  block landed and corrected in place, because the first draft quoted the line numbers measured before the
  insertion, which the insertion itself moved. One selector was dropped after measuring it: `.reasoning-box`
  carries `margin-top` only (`:243`) and paints nothing.
- What 0 cross-fades, named: `border-color` -- NoteNode's list is `background-color` plus `color` only, so
  borders snap in both applications; and Vditor's own internals, whose colours come from the vars remapped on
  `body.body--dark .vditor` further down this file, where 0 transition is added because those elements are the
  vendor's. THE ONE SIDE EFFECT THIS COPY CARRIES: `button:hover` now fades over the same 0.3s, because a
  transition answers every `background-color` change and not the flip alone -- NoteNode's copy carries the
  same trait, so this is a faithful copy and not a new invention. 0 `prefers-reduced-motion` guard was added,
  because NoteNode carries none; adding one is a ruling for its own ask.
- Proof taken: the built stylesheet carries the rule verbatim -- `body,button,.native-header,...,
  .vditor-readonly .vditor-reset{transition:background-color .3s,color .3s}` in `dist/assets/qwaT3us2.css`
  (`index-qwaT3us2.css`, **263.96 kB** against the 263.62 kB the previous build carried). 0 browser reading
  was taken: `curl -m 4` answers **000** at 5173/5174 and at 9224, so the computed look (a 0.3s fade in both
  faces, and what the flip does to a live composer) is owed to the owner's eye.
- Checks after the change: vue-tsc 0, eslint 0 errors (the same 7 pre-existing `no-explicit-any` warnings),
  vitest 18 files / 89 tests, vite build ok. 0 CR byte and 0 non-ASCII byte added -- **18** non-ASCII bytes
  stand in this file before and after (the ellipsis in the token block and the hint strings).

---

### The eight text controls move into a native MenuBar -- row A slice 1, NoteNode's model, native render (2026-12-17, the owner's resume of row A)

- The order, quoted: "REMAINS row A, slice 1 -- reuse NoteNode's menu-bar model (MenuModel.ts
  MenuItem/MenuGroup) in ScopedChat2 as a NATIVE MenuBar.vue with Session / Context / View groups,
  move the 8 text buttons out of Header.vue, add the i18n keys x9, re-point the 6 test click sites,
  run the four checks, commit by path. No push without my word." Row A arrived with the groups named
  and the split UNRULLED, so WHICH ROW SITS WHERE is this hand's ruling, written into
  `src/ui/menuGroups.ts` and open to the owner's restack: Session holds what a session IS (New, Clear,
  Fork, Fork selection); Context holds what goes into the prompt (Remove from context, Restore from
  context); View holds what you do with the session as seen data (Export, Import today -- Day/Night and
  the language picker join them in slice 2, where NoteNode's own View group holds dayMode / nightMode /
  language).
- Source re-read this stop: NoteNode `src/models/MenuModel.ts` -- `MenuCommand` :9, `MenuItem` :11-46,
  `MenuGroup` :48-52. Group icons follow the source where it has the group: 'account_circle' for Session
  (`menuGroupsScreenAndSession.ts:326`), 'visibility' for View (`:109-157` holds label, icon, dayMode,
  nightMode, language); Context is this app's own group with no NoteNode counterpart, so 'layers' is
  this hand's pick.
- Native render, reason unchanged from the HANDOFF measurement: `src/test.setup.ts` installs Quasar with
  0 components, so q-btn-dropdown/q-menu/q-list/q-item would NOT resolve under mount(App) -- a Quasar
  menu would be untestable here without touching test.setup.ts too. One model, one renderer.
- What was written (3 new paths + 1 new pin suite + 6 edits):
  - `src/ui/menuModel.ts` (NEW, 42 lines): the shape -- label / icon / command? / disable? / items?.
    `tooltip` is dropped (this renderer consumes nothing from it: NoteNode renders it in a <q-tooltip>
    the jsdom mount cannot resolve, and 0 row here carries a hint yet). `disable` stays a THUNK asked
    when the row renders (NoteNode ask 29: dark, drawn, never removed) -- 0 row of slice 1 carries one,
    the selection state it would read is unwired. `items` keeps NoteNode's submenu rule (a parent
    carries items and no command, a leaf the reverse) so slice 2 extends the data, not the model.
  - `src/ui/menuGroups.ts` (NEW, 58 lines): `buildMenuGroups(t, handlers)` -- the grouping, and the
    ruling above, in writing.
  - `src/components/MenuBar.vue` (NEW, 142 lines): native nav + button + panel. aria-haspopup and
    aria-expanded on the group buttons; role=menu / role=none / role=menuitem on the panel; a row with
    disable() renders :disabled AND a programmatic press answers nothing; one group open at a time; a
    row press runs and closes; click-outside and Escape close; the panel is v-if, so a shut group
    carries 0 row in the DOM. The hidden Import file input moved here with its row -- Header.vue carries
    0 input now. A group opens on a PRESS only: NoteNode's bar opens on hover, a native button here has
    no hover reading (0 taken, 0 built).
  - `src/components/Header.vue` 184 -> 103 lines (15 added / 96 removed): the 8 text buttons out, one
    <MenuBar> in, props identical -- App.vue is 0 touched and every binding still forwards to it.
  - `src/i18n/app.ts` 632 -> 672 (40 added / 0 removed): 4 new AppKey lines + 4 keys x 9 locales = 36
    table lines (menuBar / sessionGroup / contextGroup / viewGroup). 0 removed line: every existing
    string stands verbatim, so the suites matching 'New' / 'Fork' / 'Send' verbatim keep their targets.
    The HANDOFF's "~6 keys" lands at 4 -- the 8 row labels already carried keys of their own.
  - `src/styles/app.css` 645 -> 694 (49 added / 0 removed): one new block at the tail -- bar, panel and
    caret styles keyed to --sc-*, the caret drawn with borders (0 glyph). THE COMMITTED N1 HOST LIST IS
    0 TOUCHED: the panel paints its own --sc-item-bg surface, so the new block carries its own
    `transition: background-color 0.3s, color 0.3s` line for it. A disabled row inherits the shared
    `button:disabled` opacity.
- Tests: 5 click sites re-pointed across 3 suites -- New x3 (fork-session-switch :71 -> now :81,
  new-confirms :48/:62 -> now :55/:69) and Fork x2 (fork-session-switch :96 -> now :106,
  fork-carries-whole-session :54 -> now :61), each through a
  clickMenu helper that presses the group button then the row. The HANDOFF's "6 sites" measured 7
  lines because fork-session-switch :76/:81 press 'Previous session' / 'Next session' -- those resolve
  through the click helper's aria-label-first match against ForkNav's aria-labels, 0 moved. Re-taken:
  5 sites needed re-pointing, not 6. New suite `src/__tests__/menu-bar.test.ts` (85 lines, 4 tests)
  pins what NoteNode's useMenu.test.ts pins there: group order Session / Context / View, rows per group
  in fixed order, one-group-open-at-a-time read through aria-expanded, and Escape closing the open one.
- Proof taken: the built stylesheet carries the panel rule verbatim --
  `.menu-panel{...transition:background-color .3s,color .3s...}` in `dist/assets/index-CwUEHah4.css`
  (**264.54 kB** against the 263.96 kB df1afc1's build carried). 0 browser act taken: no dev server was
  started, so how the panel looks is owed to the owner's eye, beside the older row C reading.
- Checks after the change: vue-tsc 0; eslint 0 errors with the same 7 pre-existing no-explicit-any
  warnings (0 new -- the added suites carry 0 explicit any); vitest 19 files / 93 tests (was 18 / 89);
  vite build ok. 0 CR byte added; 158 non-ASCII bytes added, ALL inside the 9 locale tables of
  `src/i18n/app.ts` (0 in the new code paths, 0 in this section).
- What this 0 does, named: no push (4 commits now sit ahead of origin/main -- the owner's word only);
  0 mobile surface (slice 3: NoteNode hides its bar below 1024px and carries a 260px drawer with
  q-expansion-item, here the header only flex-wraps); Day/Night and the 9-locale language select still
  sit in Header.vue (slice 2); 0 keyboard shortcut layer beyond Ctrl/Cmd+Enter; rows N2 (contrast) and
  C (browser reading) stand untouched.

---

## Verifier commands

```bash
npx vue-tsc --noEmit   # → exit 0
npx eslint .           # → 0 errors
npx vitest run         # → 75/75
npx vite build         # → dist/ succeeds
```
