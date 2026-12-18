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

### Day/Night and the nine languages move into View -- row A slice 2 (2026-12-17, the owner's "no push, continue on slice 2 and 3")

- What moved out of Header.vue: the role=switch dark button (its aria-label was 'Toggle dark
  mode') and the LanguageSwitch select. What moved into the View group: a Day Mode row, a
  Night Mode row, and a Language row that OPENS nine children -- the exact shape NoteNode's
  View group holds (`menuGroupsScreenAndSession.ts:130-190`: the two flip rows with
  'light_mode' / 'dark_mode', then the language opening with `items`, no command, the
  'translate' glyph and no grey-out -- all four traits measured there, not recalled).
- `src/components/LanguageSwitch.vue` -- git rm, a soft delete: the file stands in history
  (`898fbae` and before). Its native-name order (German first, Chinese last) was copied into
  `src/ui/menuGroups.ts` as LOCALE_ORDER before the removal; the nine names themselves are the
  app's own LOCALE_NAMES table. README's components line was updated (it still named
  LanguageSwitch and carried 0 MenuBar -- both corrected by one added / one removed line).
- The two flip commands call `setDayMode` / `setNightMode` directly from
  `src/ui/menuGroups.ts`, and the nine language commands call `setLocale` there -- this
  copies NoteNode's ownership ruling (its language commands are written in its group file,
  because the i18n module owns the locale fact, measured at its :173 and :191-250). 0 line of
  `src/darkMode.ts` BEHAVIOR moved: its diff is 5 added / 0 removed and 4 of them are a dated
  comment naming the surface change -- the flag, the two writers, the Dark plugin move and the
  live Vditor re-theme stand untouched.
- Labels: `dayMode` / `nightMode` x 9 locales (2 keys, 20 added / 0 removed in `src/i18n/app.ts`,
  672 -> 692). Six locales copy NoteNode's strings VERBATIM, re-read at its
  `src/i18n/messages/menuViewScreen.ts:85-116` -- 'Day Mode' / 'Night Mode', Tagmodus /
  Nachtmodus, Modo dia / Modo noche (the Spanish day string carries one acute accent in the
  table), Mode jour / Mode nuit, Modo diurno / Modo noturno, the Chinese day-mode and
  night-mode words. ja / ko / ru have no NoteNode counterpart (its set is 6 languages) and
  are this hand's own day/night words in those three scripts -- readable verbatim in
  `src/i18n/app.ts`, 0 of them spelled out in this section.
- `src/components/MenuBar.vue` 142 -> 224 lines (107 added / 25 removed): ONE LEVEL DEEPER,
  still one renderer -- a row carrying `items` is drawn as an opening (aria-haspopup,
  aria-expanded, `:disabled` honored, 0 command run by its own press) with a nested
  role=menu panel of children; a leaf press runs and shuts the bar; Escape shuts the DEEPEST
  open level first (Quasar's nested menus do the same). The submenu is what
  `src/ui/menuModel.ts`'s `items` field was reserved for in slice 1 -- the model gained 0 line.
- `src/styles/app.css` 694 -> 717 (23 added / 0 removed): the nested panel is `.menu-sub`, a
  flyout off its row (top: 0, left: 100%, z-index 21), 0 new color -- it reuses the slice 1
  panel and that block's own N1 transition line; the caret is borders again (0 glyph).
  Measured side note: the BUILT stylesheet got SMALLER -- 264.50 kB against the 264.54 kB
  slice 1's build carried -- because LanguageSwitch's scoped style block left with the file
  and outweighs the new block.
- FINDINGS NAMED, 0 fixed (they await a ruling, per the house rule that a finding is named,
  not quietly handled): the keys `darkMode` ('Toggle dark mode') and `languageLabel` ('Select
  a language') now carry 0 consumer -- their button and their select are gone. 0 line was cut
  from the committed tables for them.
- Tests: the View pin now reads Export / Import / Day Mode / Night Mode / Language, and two
  tests were added -- (1) the Language opening carries the nine native names in the fixed
  order and a press of its own opens 0 command, with Escape shutting the submenu while the
  group stays open; (2) pressing 'Deutsch' moves `scopechat_locale` to `de_DE`, the locale
  singleton, and every bar label ('Sitzung / Kontext / Ansicht', and the nav aria-label moves
  to its German spelling). The
  suite now re-seats `appLocale` to en_US in beforeEach, because the singleton outlives one
  mount. Counts: 19 files / 95 tests.
- Checks after the change: vue-tsc 0; eslint 0 errors, the same 7 pre-existing warnings;
  vitest 19 / 95; vite build ok. 0 CR byte; 212 non-ASCII bytes added -- i18n tables and the
  nine native names pinned in the test, 0 in prose or comments.
- 0 push, unchanged standing: this commit is 5 ahead of origin/main.

---

### Below 1024px the bar becomes a drawer -- row A slice 3 (2026-12-17, same order as slice 2)

- What NoteNode has, re-read this stop: its bar carries class gt-sm, which Quasar hides at
  max-width 599.98px and at 600-1023.98px (`quasar/dist/quasar.css:12119-12127`), so it
  answers only from 1024px up; its toggle (`BrowseChrome.vue:13-21`, icon 'navigation')
  carries lt-md, which answers only below 1024px (:12128-12132); its drawer (:51-62) is
  side-left, overlay, bordered, 260px wide, swipe-open and swipe-close; inside it a
  `MenuList variant="drawer"` (`MenuList.vue:102-157`) draws every group as a
  q-expansion-item -- a TAP surface, no hover.
- What was written, same habit, native:
  - `src/components/MenuBar.vue` 224 -> 242 lines: a `variant` prop ('bar' default, 'drawer'),
    the markup shared WHOLE -- one component drawn twice, NoteNode's D15. The open semantics
    split: the bar keeps 0 more than one group open at a time and shuts to a press outside;
    the drawer's groups open INDEPENDENTLY (Quasar's expansion items are non-exclusive) and a
    press outside shuts 0 expansion -- in Quasar the outside press closes the DRAWER through
    its overlay, and that half lives in Header.vue here. Escape goes deepest-first on both.
  - `src/components/Header.vue` 83 -> 132 lines: toggle button first ('navigation' glyph,
    aria-label 'Menu', aria-expanded), a full-screen backdrop, `aside.menu-drawer`
    (role=dialog, aria-modal, border-right, 260px -- the measured width) carrying the same
    MenuBar rendered variant="drawer" with the same seven props. `mobileMenuOpen` is the ONE
    local ref this presentational file holds -- the analogue of NoteNode's chrome-model
    `model.mobileMenuOpen` (its word of record: written by the toggle AND the drawer; here by
    the toggle and the backdrop). 0 app wiring crosses it.
  - `src/styles/app.css` 717 -> 788 (94 added / 0 removed): toggle hidden by default; a
    `@media (max-width: 1023.98px)` block hides `.menu-bar` and shows the toggle -- the same
    1024 threshold, MEASURED from Quasar's own class tables above rather than recalled.
    Backdrop, drawer, body; the drawer's panels are static bodies (0 flyout), each group
    carries a separator border (q-expansion-item's expand-separator habit); the drawer paints
    its own --sc-* surface and carries its own N1 transition line; 0 new color.
- 0 new i18n key: the toggle, the drawer and the bar share the 'menuBar' key slice 1 added.
- Proof taken: the built stylesheet carries the swap --
  `@media (width<=1023.98px){.menu-bar{display:none}.menu-drawer-toggle{display:inline-flex}}`
  (the bundler rewrote max-width into modern range syntax, same threshold) and
  `.menu-drawer{...width:260px...}` in `dist/assets/index-CiDDX1H2.css` (265.33 kB).
- Deviations NAMED, 0 hidden: (1) swipe-open / swipe-close is a touch gesture no jsdom test
  can read and none was built; (2) the drawer mounts fresh each open (v-if) while q-drawer
  stays mounted and keeps its expansion state between opens; (3) Escape shuts the drawer's
  MENU levels but not the drawer itself -- measured faithful, Quasar's drawer answers no key;
  the drawer closes by toggle or backdrop press; (4) hover-open stands 0 everywhere (the
  slice 1 note holds); (5) jsdom reads 0 CSS, so the 1024px swap itself is untestable in the
  suites -- pinned by the built stylesheet above and owed to the owner's browser reading
  (row C still open).
- Tests: 3 drawer pins added -- the toggle starts shut and opens a role=dialog drawer
  carrying the same three groups in order; drawer groups stand open at once (4 + 2 rows) on
  one mount while the bar on the SAME mount keeps one-at-a-time; Escape shuts the drawer's
  menus and leaves the drawer standing; backdrop and toggle each close it. Counts: 19 files /
  98 tests.
- One new warning appeared and was cleared before the commit: the empty backdrop div tripped
  `vue/html-self-closing`; it is self-closing now, and eslint answers the same 7 pre-existing
  warnings, 0 errors.
- Checks after the change: vue-tsc 0; eslint 0 errors / 7 warnings; vitest 19 / 98; vite
  build ok. 0 CR byte. Non-ASCII across the whole commit (slices 2 + 3 in one commit -- the
  owner ordered them in one breath and they share Header.vue, MenuBar.vue, app.css and the
  pin suite, so 0 hunk surgery was attempted): 166 bytes added -- 114 in the i18n tables, 46
  in the native language names pinned by the suite, 6 box-drawing prefix on the one README
  tree line (that line's own committed prefix restated), 0 in this file's new sections (the
  new ja/ko/ru words were left readable in `src/i18n/app.ts`, not spelled out here).
- 0 push. 6 commits now stand ahead of origin/main.

---

### Correction beside the slice 3 section, same day (2026-12-17)

- The line above says "6 commits now stand ahead of origin/main". Re-taken after the commit
  landed: `git status -sb` answers **[ahead 5]** -- 3 from before this session's row A, plus
  `f5d58e0` (slice 1) and `260ebd6` (slices 2 + 3). The line above stands as committed; this
  block is the correction, per the append-dont-rewrite house rule.

---

### 2026-12-17 (session 2, style follow-up) -- the menubar aligned to NoteNode's style: the measured plan WRITTEN

The owner's word (the live order): "There are various differences on the menubar for the style
(size, alignment and so on): align based on NoteNode." The measurements were taken in the
earlier part of this session (0 written then, all re-listed in HANDOFF.md); this block records
the writing. Direction unchanged: NoteNode is the source, this app is the target.

STATE re-taken before writing: HEAD bc4534a, `## main...origin/main [ahead 6]`, 0 dirty tracked
path. 3 tracked paths written below; 0 package.json change, 0 test.setup.ts change, 0 new i18n
key, 0 push, 0 new file. dist/ is git-ignored -- the rebuild dirties 0 tracked path.

WHAT WAS WRITTEN

- `src/styles/app.css` +156 / -14 (788 -> 930 lines): one dated alignment block appended, keyed
  line-by-line to THIS repo's own `node_modules/quasar/dist/quasar.css` -- both apps run Quasar
  2.36.0 (NoteNode pins it, frontend/notenode-app/package.json:25; this repo's ^2.35.6 resolves
  to 2.36.0), and every cited line was re-read with sed at this stop before writing.
  Bar group buttons: 24px (QBtn size="sm" -- use-size.js:3 `sm: 24`, written inline through
  use-btn.js:113-114); line-height 1.715em, weight 500, UPPERCASE, transparent background,
  border 0 -- all .q-btn's own (quasar.css:379-399); dense padding 0.285em + min-height 2em
  (:472-475); corner radius 8px from NoteNode's Vite-template `button` rule
  (frontend/notenode-app/src/style.css:35-42) because QBtnDropdown forces round:false on the
  main button (QBtnDropdown.js:260, :288) and .q-btn declares 0 border-radius outside
  --round/--square (quasar.css:460-468); icon gap 6px (dense .on-left, :481-483); 8px gap
  between groups (q-gutter-sm children margin, :9922-9931); the .q-btn:before triple shadow
  (:407-417) killed on pills and rows alike -- NoteNode's dropdown is flat (:14 there) and
  .q-btn--flat:before is box-shadow none (:469-471).
  Panel: the .q-menu shape (:3322-3332 -- width max-content, max 95vw / max-height 65vh,
  overflow auto, radius 4px, the triple shadow whose colors are --q-shadow-color #000 mixed
  20/14/12 percent, :6987 + :6992-6994) plus a `body.body--dark` swap mirroring .q-menu--dark
  (:3339-3342) over --q-dark-shadow-color #fff (:6988, :6997-6999). The slice-1 panel's
  min-width 190px, padding 4px, gap 2px and flat 4px/14px shadow die by cascade (same weight,
  later in the file); its radius, token bg, token border and N1 transition line stand.
  Rows: 12px NORMAL-case weight 400 (.text-caption, :11858-11861), 4px padding (.q-pa-xs,
  :11279-11281), 32px tall (.q-list--dense > .q-item, :2944-2947), transparent, border 0,
  radius 0; hover = color-mix(in srgb, currentColor 15%, transparent), the q-focus-helper
  reading (currentColor at opacity 0.15, :12196-12201); disabled rows keep the shared
  button:disabled dim (ask 29's drawn-grey habit).
  Drawer: q-expansion-item habits -- body-size (--sc-font) NORMAL-case headers on .q-item's own
  48px / 8px 16px (:2848-2852), weight 400, radius 0; dense inner rows 2px 16px padding /
  32px tall (:2944-2947).
  THE SLICE-1 BORDER-TRIANGLE RULES DIE IN THIS BLOCK, 0 leftover: .menu-caret and
  .menu-caret-right -- both names survive only as history in comments (the new block names the
  dying at :819). The .menu-caret class is RE-PURPOSED for the glyph (margin-left 8px, the
  .q-btn-dropdown--simple * + .q-btn-dropdown__arrow reading, :537-539).
- `src/components/MenuBar.vue` +29 / -12 (242 -> 259 lines): every button (group, parent, child,
  leaf) now wraps icon + label + caret in the SAME span a real QBtn writes --
  `q-btn__content text-center col items-center row no-wrap text-no-wrap` (QBtn.js:395-404;
  the row / no-wrap half comes from use-btn.js:212-218; .row = display flex, quasar.css:
  9763-9765). THE MEASURED CAUSE OF THE "ALIGNMENT" HALF OF THE ORDER: a bare native .q-btn is
  inline-flex with flex-direction: column and align-items: stretch (quasar.css:380-382) --
  before this change every bar button and every row stacked icon ABOVE label above caret.
  quasar.css already styles every class the span carries, so the span needed 0 new rule; it
  drops only q-anchor--skip (Quasar's anchor hook, 0 style here). The caret is a glyph now:
  q-icon name="arrow_drop_down" (QBtnDropdown.js:209-215; default icon set,
  dist/quasar.client.js:1018 `dropdown: "arrow_drop_down"`). Group icons drop size="16" and
  inherit .q-btn .q-icon 1.715em like NoteNode's bar (quasar.css:401-403); ITEM icons keep
  size 16 -- NoteNode's panel rows carry q-icon size="16px" too (MenuList.vue:34, :68, :83).
- `src/components/Header.vue` +5 / -0 (132 -> 137 lines): `<div class="spacer" />` before the
  bar -- `.native-header .spacer` already carries flex: 1 (:129), the native mirror of
  .q-toolbar__title flex 1 1 0% (quasar.css:6031-6033), which is WHY NoteNode's menu groups sit
  at the right end of its toolbar.

NAMED DEVIATIONS (all restackable): (1) submenu PARENT rows carry the caret glyph -- NoteNode's
bar parents carry none because theirs open on hover; a native parent opens on a press and shows
what the press opens (ruling of this hand); (2) one button here vs NoteNode's split-mode
button+arrow (QBtnDropdown.js:296-316 -- split is 0 in either app today); (3) panel text keeps
the --sc-* tokens where .q-menu paints #fff (:3329), and the dark panel shadow swaps through
body.body--dark over the values .q-menu--dark uses; (4) the drawer caret is arrow_drop_down at
BOTH levels, where Quasar's non-dense expansion icon is keyboard_arrow_down (icon set,
dist/quasar.client.js:1079-1082; picked at QExpansionItem.js:147-151); (5) drawer item icons
keep the inline 16px that is faithful to the BAR rows, and drawer group icons inherit 1.715em
of --sc-font where NoteNode's expansion header rides its own avatar section; (6) 0 swipe, 0
hover-open, 0 keyboard layer -- the press model stands as slices 1-3 wrote it.

CHECKS (all re-run at this stop, green): vue-tsc exit 0; eslint 0 errors / same 7 pre-existing
no-explicit-any warnings; vitest 19 files / 98 tests -- UNCHANGED, the suites match by visible
text / role / class (button.menu-group-btn, textContent), 0 by CSS, and the span adds 0 text;
vite build ok. BUILT-CSS PROOF (dist/assets/index-B2t_9JV8.css, git-ignored): it carries
`.native-header .menu-group-btn{...border-radius:8px...font-size:24px;line-height:1.715em}`,
`.menu-bar{gap:8px}`, `.menu-caret{margin-left:8px}`,
`.menu-panel{gap:0;width:max-content;min-width:0;max-width:95vw;max-height:65vh;padding:0;
overflow-y:auto;box-shadow:0 1px 5px #0003,...}`, the `body.body--dark .menu-panel` triple,
`.menu-panel .menu-item-btn{text-transform:none;...min-height:32px;padding:4px;font-size:12px;
font-weight:400;line-height:1.25rem}`, the hover `color-mix(in srgb, currentColor 15%,
transparent)`, both drawer rules -- and 0 hit for menu-caret-right. Measures: numstat quoted
above; 0 CR written (all 3 files stay 0); non-ASCII counts UNCHANGED (app.css 6, MenuBar 0,
Header 1 -- every one a pre-existing em-dash); the new text is ASCII only.

STILL OPEN beside this (0 acted on): the browser reading of the bar's look -- row C, now a
stronger reason for the owner's eye, since 24px labels, 8px corners, 32px rows and 48px drawer
headers are exactly what a jsdom test cannot see; row B (N2 contrast audit); the dead keys
('darkMode', 'languageLabel'); the code-highlight palette taste item; HANDOFF.md's disposition;
the verifier block's stale "75/75".

---

### 2026-12-17 (later, same day) -- CORRECTION: the bar pills are 10px, not 24px

The owner's word, verbatim: "notenode does not have buttons in 24px on the fucking menubar fix
that immediatly". He is right, and the section above (769e419) is wrong on that one number.

WHAT WAS WRONG: the alignment block sized `.native-header .menu-group-btn` at 24px, citing
`useSizeDefaults` (composables/private.use-size/use-size.js:1-7, `sm: 24` at :3). That table is
not QBtn's -- it is imported by components/spinner/spinner-utils.js (in dist the
`createSizeStyle` fed by it, :1602/:1615, is applied at :1810/:1837, outside btn). QBtn and
QBtnDropdown resolve `size` through use-btn.js's OWN table: `defaultSizes`
(src/components/btn/use-btn.js:23-29 -- xs 8, sm 10, md 14, lg 20, xl 24), built at :31 and
written inline at :113-114. `md: 14` equals the .q-btn CSS default (quasar.css:387), which is
why the table went unnoticed for so long.

MEASURED TWO WAYS at this stop: (1) the owner's browser shows `style attribute
{ font-size: 10px }` on a live NoteNode bar pill; (2) a scratch jsdom mount of the EXACT
NoteNode markup -- QBtnDropdown flat dense round size="sm" (quasar.client.js, the alias this
repo already uses) -- rendered `<button class="q-btn ... q-btn--dense q-btn-dropdown
q-btn-dropdown--simple" style="font-size: 10px;">`; its content span is
`q-btn__content text-center col items-center q-anchor--skip justify-center row no-wrap
text-no-wrap` and its icon carries class `on-left` -- the 6px gap rule already rides the real
glyph. The scratch file was deleted after the reading: 0 tracked path, 0 commit. (It also
answered the open jsdom question in passing: with the Quasar plugin installed WITH components,
q-icon DOES resolve and renders the name as aria-hidden text; the suite's mount path does not,
which is why the textContent pins hold.)

THE FIX (1 tracked path): `src/styles/app.css` -- `font-size: 24px` -> `font-size: 10px` on
`.native-header .menu-group-btn`, plus a dated correction block in the alignment area naming
the wrong citation; the 24px paragraph of 769e419 stands as history (append-dont-rewrite).
0 markup change: the row spans, the arrow glyph, the 8px/6px gaps, the panel and drawer numbers
all stand -- every one of them em-based or q-item-based, 0 of them riding the size table. The
pill today: 10px UPPERCASE label, 17.15px line (1.715em), 2.85px dense padding (0.285em),
20px min-height (2em), 17.15px inherited icon.

CHECKS re-run (green): vue-tsc exit 0; eslint 0 errors / same 7 pre-existing warnings; vitest
19 files / 98 tests (scratch deleted before the run); vite build ok -- built CSS now carries
`.native-header .menu-group-btn{...font-size:10px...}`. 0 CR; new text ASCII only; 0 push.

---

### 2026-12-17 (later still, same day) -- CORRECTION 2: the Language submenu opens again, 0 scroller

The owner's word: "there is a problem with the submenu language, it does not expand and a
scroller is put also". Cause: my own alignment block (769e419) had copied .q-menu's
`max-height: 65vh` + `overflow-y: auto` onto `.menu-panel`. A native panel is the ANCHOR of
its own flyout -- the Language flyout hangs off its row at `left: 100%` (`.menu-sub`), i.e.
OUTSIDE the panel's box -- so the panel's overflow clip swallowed the flyout whole (the
"does not expand") and, per CSS, an `overflow-y: auto` computes the panel's `overflow-x`
visible -> auto, which drew the horizontal scroller (the "scroller is put also"). Quasar
carries that cap safely only because every QMenu is portaled into its own fixed popup
(src/components/menu/QMenu.js:23 usePortal; .q-menu position: fixed !important, quasar.css:
3323) -- a nested menu there is never inside its parent menu's box.

THE FIX (1 tracked path): `src/styles/app.css` -- `max-height: 65vh` and `overflow-y: auto`
removed from `.menu-panel` (a dated correction block beside the rule records it; the copied
paragraph stands as history). `max-content` / `max-width: 95vw` / padding 0 / gap 0 / the
shadow stay -- they clip nothing. The drawer keeps its own aside overflow-y (q-drawer's
analogue, committed earlier, 0 touched). 0 markup change, 0 behavior change: the Language
opening and its nine children were already pinned by src/__tests__/menu-bar.test.ts:110-137
and stayed green -- the bug was CSS-only and invisible to jsdom (the same reason row C exists:
layout reading needs the owner's eye).

CHECKS re-run (green): vue-tsc exit 0; eslint 0 errors / same 7 pre-existing warnings; vitest
19 files / 98 tests; vite build ok -- built CSS `.menu-panel{...}` now carries NO max-height /
overflow. Measures in numstat below; 0 CR; new text ASCII only; 0 push.

---

### 2026-12-17 (later still, same day) -- CORRECTION 3: panels open inward, 0 horizontal scroller on the display

The owner's word: "a bit better there is an overflow on the right side of the screen, and a
horizontal scroller is created on the whole display, fix that".

CAUSE: the spacer (769e419, the .q-toolbar__title mirror) moved the menu groups to the RIGHT
end of the header, while slice 1's geometry opens each panel at `left: 0` under its group -- so
the View panel itself hangs off the right screen edge, and the Language flyout (`left: 100%`
of its row) reaches further out; the body gains a horizontal scroller. Quasar cannot do this:
every QMenu positions through useAnchor (QMenu.js:13, :143) + usePositionEngine (QMenu.js:33,
:236) with an offset/fit correction (offset prop at :100), so NoteNode's right-end groups open
inward.

THE FIX (1 tracked path): `src/styles/app.css` -- a fourth dated block at the end of the
alignment area: `.menu-panel { left: auto; right: 0 }` (a panel grows LEFTWARD from its group
button, which sits inside the header's padding, so nothing crosses the screen edge) and
`.menu-sub { left: auto; right: 100% }` (a flyout opens at the LEFT side of its parent panel)
-- the always-inside native mirror of Quasar's flip, valid in this app because the spacer puts
every group at the right end. Slice 1's left-anchored lines stand as history; the new rules
carry equal weight and sit later in the file. 0 drawer effect: the drawer's panels and flyouts
are position: static (the .menu-drawer block), where left/right/top do not apply; its 10px
indent rides margin-left. 0 markup change, 0 behavior change.

CHECKS re-run (green): vue-tsc exit 0; eslint 0 errors / same 7 pre-existing warnings; vitest
19 files / 98 tests; vite build ok -- built CSS carries `.menu-panel{...left:auto;right:0}`
and `.menu-sub{...left:auto;right:100%}` in cascade order after the slice-1/slice-2 rules.
Numstat below; 0 CR; new text ASCII only; 0 push. Owner's eye still owed (row C): the flyout
now lands to the LEFT of the View panel -- if a right-opening flyout is wanted instead, the
ruling needed is a JS-positioned (fixed-coords, flip-at-edge) panel, which is a bigger shape;
say the word.

---

### 2026-12-17 (rule, the owner's word verbatim: "for committing, just a one liner super
concise, no babble")

Commit messages in this repo: one line, no babble, from today on -- the detail already lives in
the dated sections of this file. The ten long messages that stand today are history, not to be
rewritten. Push stays the owner's word only.

---

### 2026-12-17 -- i18n fix: fr 'Du contexte' -> 'Enlever du contexte' (one line, per the rule above)

The owner's word: "For the french language there is a problem with a translation 'Contexte'
=> 'Du Contexte' ==> should be 'Enlever du contexte'". Found: src/i18n/app.ts:298
`removeFromContext: 'Du contexte'` -- changed to `'Enlever du contexte'`; :290 `contextGroup:
'Contexte'` (the group label) is 0 touched and correct. 0 test pins the string. The neighbour
:299 `restoreFromContext: 'Restaurer du contexte'` reads odd French too -- named as a finding,
0 touched, awaiting its own word. Checks green (vue-tsc 0, eslint 0 errors / 7 warnings, vitest
19/98, build ok).

---

### 2026-12-17 -- i18n fix: fr fork 'Séparer' -> 'Dériver' (one line, per the rule above)

The owner's word: "The fork translation for french is strange 'séparer'... find something
better", then "I prefer 'Dériver'". Final: `forkSession: 'Dériver'`, `forkSelection:
'Dériver (sélection)'` (app.ts:296-297). The hand's first pick was 'Bifurquer' (the standing
French for fork in GitHub/VS Code UIs); the owner overrode it with 'Dériver' -- 0 commit ever
carried Bifurquer, so the whole exchange stands in this one block. The parenthetical mirrors
de :172-173 (`Zweigen` / `Zweigen (Auswahl)`). Also considered, 0 taken: 'Dupliquer' (reads as
plain copy). 0 test pins the fr strings. Checks green (vue-tsc 0, eslint 0 errors / 7 warnings,
vitest 19/98, build ok).

---

### 2026-12-17 -- i18n: the user/assistant role badges are now translated (one line, per the rule above)

The owner's word: "also 'user' and 'assistant' are not translated in all languages => should
be translated". The msg-role badge printed the raw enum (ChatList.vue:196 `it.role`). Added
AppKeys `roleUser` / `roleAssistant`, 9 locales x 2 lines (app.ts, after each `menuBar` line:
User/Benutzer/Usuario/Utilisateur/ユーザー/사용자/Usuário/Пользователь/用户 and
Assistant/Assistent/Asistente/Assistant/アシスタント/어시스턴트/Assistente/Ассистент/助手);
ChatList.vue gained `roleLabel(role)` and the badge now reads `roleLabel(it.role)` (also in the
`Assistant (sending)` thinking form). 0 wire change: every `it.role` COMPARISON and the payload
keep the English enum -- only the badge reads translated. fork-pending-transfer.test.ts:58,
:71 re-pointed (`userFRESH` -> `UserFRESH`, `userREFRESHED` -> `UserREFRESHED`) -- the two
suites that pinned the raw badge text, re-pointed in the same commit per house rule. Named
findings, 0 fixed: a `system` role passes through untranslated (roleLabel hands back anything
outside user/assistant), and the thinking-state words (`(sending)` / `(receiving)`) are still
raw enum text. Checks green: vue-tsc 0, eslint 0 errors / 7 warnings, vitest 19 files / 98
tests, build ok -- built JS carries the new strings.

---

### 2026-12-17 -- settings dialog: visible labels + tooltips on the connection fields (one line, per the rule above)

The owner's word: "Ok in the settings dialog, we are missing a few labels for the URL of the
backend, the API key and so on. Also add tooltips." ControlsRow.vue: the endpoint / API key /
model fields gained a visible caption span (`.settings-label`, drawn from the EXISTING keys --
0 new label strings), an `aria-label` on every field (input, model picker, quick-pick), and a
`title` tooltip; the model picker keeps its error-first title (`modelsError || t('tipModel')`).
3 new tooltip keys x 9 locales (`tipEndpoint` / `tipApiKey` / `tipModel`), each grounded in the
code it describes (llm.ts:78 GET /models, :107 POST /chat/completions; :80/:112 Authorization
Bearer). The 7 toggle rows gained `title` = their own label text (the icon-button house
pattern). app.css: one caption rule (12px, --sc-muted). 0 test touched (no suite pins the
dialog DOM; it is unmounted while closed). Checks green: vue-tsc 0 (the 9 tables type-check
with the 3 new keys), eslint 0 errors / 7 warnings, vitest 19 files / 98 tests, build ok --
built JS carries the new keys.

---

### 2026-12-17 -- i18n: the endpoint field is labeled 'Endpoint URL' (one line, per the rule above)

The owner's word: "We should have 'Endpoint URL' fix this one". The `endpoint` key (caption +
placeholder + aria-label of the connection field -- ControlsRow.vue:179/:184/:185, sole
consumer) read 'llama.cpp endpoint (http://host:8080/v1)'; shortened in all 9 locales (en
'Endpoint URL'; Endpunkt-URL / URL del endpoint / URL de l'endpoint / エンドポイントURL /
엔드포인트 URL / URL do endpoint / URL эндпоинта / 端点 URL). The example URL and the
llama.cpp-mention the old strings carried live on in `tipEndpoint`, the tooltip of the same
field. 0 test pins the strings. Checks green (vue-tsc 0, eslint 0 errors / 7 warnings, vitest
19/98, build ok).

---

### 2026-12-17 -- i18n: 'model (required)' -> 'Model (required)' (one line, per the rule above)

The owner's word: "Replace 'model (required)' with 'Model (required)' and update the
translations too". Capitalized where the language has case -- en 'Model (required)', es
'Modelo (requerido)', fr 'Modèle (requis)', pt 'Modelo (obrigatório)', ru 'Модель
(обязательно)'. 0 changed where 0 case exists or the word already stood capitalized: de 'Modell
(erforderlich)', ja 'モデル（必須）', ko '모델 (필수)', zh '模型（必填）'. Same consumers as
the endpoint line (ControlsRow caption/placeholder/aria-label). 0 test pins. Checks green
(vue-tsc 0, eslint 0 errors / 7 warnings, vitest 19/98, build ok).

---

### 2026-12-17 -- settings dialog widened 546 -> 720px (one line, per the rule above)

The owner's word: "Enlarge the width of the dialog, the name of the model can be very long".
One rule appended in app.css: `.settings-dialog { width: min(720px, 100%) }` -- later rule,
same weight, wins on width alone; the committed rule (:564, 546px, its own comment already
recording 420 -> 546) stands as history. The model input and both pickers already stretch
(`flex: 1 1 auto` + `min-width: 0` at :617-621), so the added 174px lands directly on model
names; below a 720px viewport the dialog still takes 100%. Built CSS carries both rules in
cascade order. Checks green: vue-tsc 0, eslint 0 errors / 7 warnings, vitest 19 files / 98
tests, build ok.

---

### 2026-12-17 -- model name field slightly enlarged (one line, per the rule above)

The owner's word: "enlarge also the field of the model name slightly". The OpenAI-mode model
input (ControlsRow.vue, now `class="model-name-field"`) gets `flex-grow: 2` -- its row is
caption + input + quick-pick select + refresh/clear buttons, all `flex: 1 1 auto` with
content-driven bases, so a long quick-pick option squeezed the input; the input now takes twice
the surplus space. 0 min-width on purpose (grow-only cannot overflow a narrow viewport). The
llama.cpp-mode picker needs nothing: its select already owns the whole row remainder. Built CSS
carries `.settings-connection .model-name-field{flex-grow:2}`. Checks green: vue-tsc 0, eslint 0
errors / 7 warnings, vitest 19 files / 98 tests, build ok.

---

### 2026-12-17 -- OpenAI-mode checkbox tooltip says what unchecked means (one line, per the rule above)

The owner's word: "On the tooltip for Mode OpenAI => put something to tell if not selected we
assume this is llamacpp (improve the text also)". New key `tipOpenaiMode` x 9 locales; the
label's `title` now reads (en): "Checked: plain OpenAI-compatible request body. Unchecked (the
default): llama.cpp is assumed and its custom fields (reasoning, progress, ping) are sent".
Grounded at useRequestSettings.ts:75-95 (the llama.cpp-only extras block runs only when
`!openaiMode`) and :39 (the flag defaults false = llama.cpp). The visible label text
('OpenAI mode') is 0 changed. Built JS carries the key. Checks green: vue-tsc 0 (all 9 tables
type-check with the new key), eslint 0 errors / 7 warnings, vitest 19 files / 98 tests, build ok.

---

### 2026-12-17 -- tipOpenaiMode now shows on two lines (one line, per the rule above)

The owner's word: "can you put the tooltip on more than one line ?". A `title` attribute honors
newlines, so all 9 `tipOpenaiMode` strings carry a `\n` at the Checked / Unchecked seam -- the
hover now shows line 1 (OpenAI-compatible when checked) and line 2 (llama.cpp assumed,
the default). Proof from the built bundle: the shipped string is `...request body.\nUnchecked
(the default)...` -- a real escape, newline at runtime. 0 markup change. Checks green: vue-tsc
0, eslint 0 errors / 7 warnings, vitest 19 files / 98 tests, build ok.

---

### 2026-12-17 -- contrast audit performed, ONLY the contrast: light --sc-muted 4.29/4.01 -> 5.41/5.05 (owner's word "Just do the Contrast changed")

State re-taken before the write: HEAD fab4f36, [ahead 24], 0 pushed; the full first attempt
bd54c96 stands reverted at his word. This redo carries the contrast part ONLY -- the dead keys
and the stale verifier number stay as named findings, 0 line of either touched here.

The audit. First ratios ever measured in this repo -- grep WCAG/contrast answered 0 in src/
before this session. Method: WCAG relative luminance, 8-bit sRGB, ratios to 2 decimals, read on
the tokens as committed in src/styles/app.css. LIGHT --sc-fg #1a1a1a answers 17.40:1 on
--sc-item-bg #ffffff and 16.26:1 on --sc-page-bg #f7f7f8 -- stands. LIGHT --sc-muted #7a7a7a
answers 4.29:1 on --sc-item-bg and 4.01:1 on --sc-page-bg -- both FAIL the 4.5:1 AA floor for
the 13px body rows and 12px caption rows this token paints. It moves to #6a6a6a: 5.41:1 on
--sc-item-bg, 5.05:1 on --sc-page-bg. The DARK face stands untouched: --sc-fg #ececec 13.42:1
item / 15.30:1 page; --sc-muted #9a9a9a 5.63:1 item / 6.42:1 page. 0 dark token moved, 0
selector touched, 0 other hex touched. NoteNode's measured-block pattern (their style.css:80-98,
1.20:1 broken -> 8.30:1 fixed) is the model, read from their committed text, nothing copied. A
dated audit comment stands beside the moved token. Proof after build: dist CSS carries 6a6a6a x 1
and 7a7a7a x 0; the only 7a7a7a left in src/ is the comment's own citation of the old value.

Checks at this landing: vue-tsc 0, eslint 0 errors / 7 pre-existing warnings, vitest 19 files /
98 tests, vite build ok.

---

### 2026-12-17 -- the dark page token aligned to NoteNode: --sc-page-bg (dark) #161618 -> var(--q-dark-page)

At the owner's word "ok then align that on NoteNode", following the read-only check he ordered.
State re-taken before the write: HEAD 2fb2edb, [ahead 25], 0 pushed; HANDOFF.md the only dirty
path; grep 161618 in src/ answered 0 test references, only the token line itself.

The measurement behind the act, re-taken and citable. 0 customization of --q-dark-page or any
--q-* variant exists in either app: the grep for assignments (--q-name:) answers 0 across both
src trees. quasar.css 2.36.0 is byte-identical in both node_modules (diff -q clean, versions
read from both package.json). Its dark table, read whole: :root :6977-6989 carries --q-dark
#1d1d1d, --q-dark-page #121212, --q-shadow-color #000, --q-dark-shadow-color #fff; the body
block :6991-7001 derives the five --q-dark-shadow-* variants from --q-dark-shadow-color at
20/14/12/70/24 percent. --q-dark-page has exactly one consumer in all of Quasar:
body.body--dark { color: #fff; background: var(--q-dark-page) } at :12214-12217. NoteNode reads
defaults only -- App.vue:133 copies --q-dark's #1d1d1d as a literal for its night panel, and the
literal 121212 answers 0 in its src, so its painted night page IS Quasar's #121212.

The act, one line: the dark --sc-page-bg moves from the hand-written #161618 to
var(--q-dark-page) -- the same source NoteNode's painted page reads. The painted look does not
change: Quasar's body.body--dark rule (0,1,1) already outranked this app's plain body
{ background: var(--sc-page-bg) } (0,0,1), so the night page was already #121212; the token now
merely tells the truth about it. Ratios re-taken on the painted #121212: --sc-fg #ececec 15.86:1,
--sc-muted #9a9a9a 6.66:1 -- both pass the 4.5:1 floor; the N2 section's dark page numbers
(15.30 / 6.42) measured the old token value and stand as history, 0 line of them rewritten. A
dated comment stands beside the moved token.

Named, 0 written: the LIGHT face stays unaligned -- this app paints #f7f7f8, NoteNode's day page
is #ffffff (Vite template html background-color, their style.css:8). Owed the owner's word.

Checks at this landing: vue-tsc 0, eslint 0 errors / 7 pre-existing warnings, vitest 19 files /
98 tests, vite build ok; built CSS carries the var reference and 0 literal 161618.

---

### 2026-12-17 -- cross-check of NoteNode's color customizations against this app; two values adopted: day page #ffffff, editor panel #2f363d

At the owner's word "cross check all customizations on colors made in NoteNode and use those in
ScopeChat2". State re-taken before the write: HEAD b1751dd, [ahead 26], 0 pushed, HANDOFF.md the
only dirty path. The inventory covered NoteNode's whole src (style.css read whole, App.vue, every
scoped block, the ts files that write styles) against its installed vendors (vditor 4.0.1,
quasar 2.36.0); 22 customizations inventoried there, classified below against this app.

ADOPTED, 2 values, both dated in app.css comments:
1. Day page: --sc-page-bg (light) #f7f7f8 -> #ffffff. NoteNode's day page is an app-owned
   #ffffff (their :root background-color; the scaffold pair was rgba(255,255,255,0.87) on
   #242424; their commit d8c4518 flipped it). This closes the light-face finding named in the
   dark-page ALIGN section above. Ratios on white re-taken: #1a1a1a 17.40:1, #6a6a6a 5.41:1.
2. Editor panel: under body--dark, --panel-background-color moves from var(--sc-input-bg)
   (#2c2c32) to NoteNode's #2f363d -- their only editor-surface customization (BrowseView.vue:
   178, HistoryDialog.vue:452), which lifts vditor's own dark panel #24292e (index.css:89) to
   vditor's own textarea surface (index.css:94). The classic-mode editing surface
   pre.vditor-reset reads exactly this var (index.css:1517/:1797), so the browser editor paints
   #2f363d end to end; the jsdom textarea fallback keeps #2c2c32. Text on #2f363d: #ececec
   10.36:1.

ALREADY STOOD HERE IN EQUIVALENT FORM, 0 change:
- NoteNode's vditor dark-text fix (.vditor--dark .vditor-reset -> var(--textarea-text-color,
  #d1d5da), their style.css:96-98): this app keys the same hardcoded #24292e through
  .vditor-readonly .vditor-reset and .vditor:not(.vditor-readonly) .vditor-reset to --sc-fg.
  Same bug fixed both ways; vendor hex there, one app token here -- 0 text value moved.
- NoteNode's read-only fade cancel (their #vditorHistory scope, style.css:121-125): this app
  carries the same two vditor rules cancelled under .vditor-readonly (mounted via
  Markdown.vue's mount-class).
- The six ir-mode marker hexes + panel shadow: copied verbatim from vditor's own dark block on
  16 Dec, as NoteNode's setTheme delivers.
- Toolbar icon colors here ride --sc-muted/--sc-accent -- theme-following, the pattern
  NoteNode's own inventory calls its good item (its SAVE_ICON stroke=currentColor).

NOT APPLICABLE HERE (0 such feature), 0 written: tag-chip day/night pair rules + the eight
stored colour pairs + swatch gradients + wear ring; assistant-panel day/night literals;
q-tree selection washes and labels; HistoryDiffPane vendor-token bindings; custom toolbar icon
SVGs with baked hexes; note-row dim. Their quasar-variables.sass $primary pin equals Quasar's
own default -- a 0-visual no-op; this app injects no sass vars.

RULED 0-COPY, NOW STRENGTHENED BY MEASUREMENT: my-app-dark / my-app-day colour blocks (their
BrowseView.vue:154-173). Measured in NoteNode today: the classes land on <html> while the rules
are component-scoped, and grep over their src AND their dist answers 0 consumers of
--surface-ground/--text-color -- the blocks are dead in NoteNode itself.

FINDINGS NAMED IN NoteNode, 0 touched there (their ledger's turf, owed his word): stale comment
pointers in their style.css -- vditor index.css "line 832" answers 826, "line 92" answers 89,
"line 98" answers 95; the built-stylesheet ids data-v-e2fd4c7e / data-v-b5c74169 answer 0
(measured 8fd9e15b / bbb93395); "HistoryDialog.vue:340" answers :452.

FINDING NAMED IN THIS APP, 0 fixed: the busy composer. VEditor.vue calls editor.disabled() when
busy, which sets contenteditable=false and vditor's 0.3 fade -- but the fade-cancel rules here
are scoped .vditor-readonly, and only Markdown.vue mounts that class, so a sending composer
shows the fade. Whether that is the wanted look is a taste call owed the owner.

Checks at this landing: vue-tsc 0, eslint 0 errors / 7 pre-existing warnings, vitest 19 files /
98 tests, vite build ok; built CSS carries the #ffffff page, the #2f363d panel, and 0 literal
f7f7f8.

---

### 2026-12-17 -- composer fade cancelled: every disabled Vditor surface renders full-opacity (owner's word "Implement the changes then")

State re-taken before the write: HEAD d3aa5ff, [ahead 27], 0 pushed, HANDOFF.md the only dirty
path. Closes the row named in the cross-check section above.

Fact pattern, re-measured in this repo: VEditor.vue calls editor.disabled() when busy -- at
mount (:109) and on the busy watch (:122); vditor 4.0.1's own rules (index.css:1523 and :1803,
read whole) paint any pre.vditor-reset carrying contenteditable=false at opacity 0.3 with
cursor not-allowed; the existing cancel here was scoped .vditor-readonly, and only Markdown.vue
mounts that class (its mount-class, :35) -- so a composer dimmed to three-tenths under a "you
may not" cursor while sending.

Written: the unscoped pair -- .vditor-ir and .vditor-wysiwyg, each pre.vditor-reset
[contenteditable='false'] -- at (0,3,1), tying vditor's own pair, and app.css imports after it
(main.ts:10 then :11), so the app answer is opacity 1 / cursor auto on EVERY vditor surface,
readonly or composer. A dated comment stands beside the block. 0 JS line moved, 0 selector
removed; the .vditor-readonly cancel stands above as history.

Checks at this landing: vue-tsc 0, eslint 0 errors / 7 pre-existing warnings, vitest 19 files /
98 tests, vite build ok; the built CSS carries both the scoped and the unscoped cancel pair.

---

### 2026-12-17 -- SESSION MECHANIC CHANGED TO ONE PAGE + TABS at the owner's word (plan confirmation "we can remove them", go word "start")

State re-taken before the write: HEAD 39e8205, [ahead 29], 0 pushed, 0 dirty path at opening.

WHAT THE MECHANIC IS NOW: ONE page. Every stored session is a tab of a new native
TabBar (role=tablist / role=tab / aria-selected) that App.vue places between
ControlsRow and ChatList; a tab click switches the session in place
(switchSession -> setActive + activeId; the useSession and useEditing watches on
activeId carry the selected/sysInput/editing resets). Tab order = store order =
creation order. Tab label = the session's first visible user message, one line,
cut at 24 chars; an empty session reads the localized word + position
(new keys sessionTabs / sessionTab, 9 locales). Reactivity: sessionsSig, read by
sessionList(), bumps on create, on save (deep watch), and on import.

WHAT LEFT THE BUILD (named, all measured before removal): window.open popups with
#fork=1 / #new=1 hashes; the isolated fork-window store (fcp_fork_store /
fcp_fork_active), the one-time cross-tab payload (fcp_fork_pending); forkMode,
forkSig, forkActiveId, loadForkStore/saveForkStore, createForkSession,
forkSessionList, forkIndex, setForkActive; ForkNav.vue and its Previous/Next
buttons; the prevSession / prevSessionBack / nextSession / nextSessionForward
keys (4 out of 9 locales + union). WHAT REPLACED THEM: Fork = an IN-STORE COPY
-- createSession(parent_id = source, same system, detached item copies) opened
as a new tab; whole-session and selection-fork semantics unchanged, hidden turns
still carried with their flag. New = createSession(null, '') = a new tab, 0
confirm (the current session survives as its own tab -- the old confirm guarded a
switch that could lose the view) and 0 window.open. Clear keeps its confirm
(it destroys content, not a view).

FILES: modified -- useSession.ts, useFork.ts, App.vue, Header.vue, i18n/app.ts,
styles/app.css (tab styles keyed to --sc-*, with the N1 cross-fade pair on the
tab buttons; the active tab carries a --sc-border outline because on the now
#ffffff day page a background alone would be invisible). ADDED --
TabBar.vue, session-tabs.test.ts. REWRITTEN -- useFork.test.ts,
fork-carries-whole-session.test.ts, useSession.test.ts. REMOVED --
ForkNav.vue, fork-session-switch.test.ts, new-confirms.test.ts,
fork-pending-transfer.test.ts (their mechanism is gone; session-tabs.test.ts
covers switching + New and pins that 0 Previous/Next button survives).

TEST COUNTS, re-taken, not inherited: the set moved from 19 files / 98 tests to
17 files / 93 tests -- 3 files out (6 tests), 1 file in (3 tests), useFork 10 ->
8, useSession 10 -> 10, fork-carries-whole-session 1 -> 1. The live verifier
block still carries its stale number -- named long before this act, still owed
the owner's word.

FINDINGS NAMED, 0 touched: the three fork localStorage keys may stand dead in a
browser that used an older build (no code reads them today); the ForkPayload
interface in src/types.ts now has 0 consumers (kept, 0 deletion, the ledger row
of dead keys is the owner's standing ruling question).

Checks at this landing: vue-tsc 0, eslint 0 errors / 7 pre-existing warnings,
vitest 17 files / 93 tests, vite build ok; dist CSS carries the tab-bar rules.

---

### 2026-12-17 -- tab rename: double-click or the pencil at the row end; inline input; the title persists on the Session record (owner's word "Ok the user should be able to rename the tab")

DESIGN DEFAULTS (the shape this act landed):

1. Two ways in: double-click any tab, or press the pencil at the END of the tab
   row -- the pencil renames the ACTIVE tab (the reachable alternative to
   double-click). The pencil is disabled while a rename is open or when no
   session is active.
2. The tab in rename mode becomes an inline input; Enter or blur saves, Esc
   cancels. One tab at a time: editingId holds the session id, so the input
   edits that session's own title, not a positional index. The Enter handler
   clears editingId before the input blurs -- the blur guard turns the second
   save trip into 0 work.
3. Label priority: 1) the stored title, 2) the derived label (first visible
   user message, one line, cut at 24 chars -- unchanged), 3) the localized word
   + position. A stored title is cut at 24 chars the same way.
4. Empty text clears the title (delete target.title): the derived label returns.
5. Persistence: new optional title field on Session (types.ts). renameSession
   (useSession.ts) trims, sets or deletes, saveSession, bumps the signal.
   Subtlety named in the code: when the renamed session is the ACTIVE one, the
   mutation lands on the reactive session object itself -- the deep save-watch
   ships that object whole, so writing only the store copy would be overwritten
   by the next save of the stale object.

FILES modified, numstat re-taken: TabBar.vue 66/13 (input + pencil + labelFor
priority + startRename/saveRename), useSession.ts 17/1 (renameSession), App.vue
2/1 (renameSession destructured, @rename wired to TabBar), types.ts 3/0
(title?), i18n/app.ts 10/0 (renameTab key x9), styles/app.css 37/0
(.tab-rename-input + .tab-rename-btn: same 12px font / 8px corners / --sc-*
keys as the tab pills; the input carries a visible border so an editable tab
reads as editable at once; pencil hover + disabled rules), session-tabs.test.ts
52/0 (2 tests + a clickAria helper).

STUMBLE, fixed and re-verified before this landing: the fr renameTab value was
first written with an unescaped apostrophe inside a single-quoted string -- the
check round before this record went red (recorded in HANDOFF.md: 7 test files
failed). The escaped value is proven in the file at i18n/app.ts:349
('Renommer l\'onglet'), and all four checks were re-run after the fix.

TEST COUNTS, re-taken, not inherited: 17 files -> 17 files; 93 tests -> 95
tests. The 2 added tests in session-tabs.test.ts: (a) rename lands on the tab,
persists in the store, survives a later message; (b) the pencil opens rename on
the active tab, Esc cancels, clear + Enter falls back to the derived label.

FINDINGS NAMED, 0 touched: the pencil's q-icon is the only Quasar component in
TabBar.vue -- the native-render ruling otherwise stands, and the header already
proves q-icon renders in jsdom (named in the TabBar comment).

Checks at this landing: vue-tsc 0, eslint 0 errors / 7 pre-existing warnings,
vitest 17 files / 95 tests, vite build ok.

---

### 2026-12-17 -- the mobile menu becomes Quasar's OWN q-drawer, NoteNode as the guideline (owner's word "The mobile menu is not ok, have a look how it is done in NoteNode and use it as guideline to fix the ScopedChat2 one")

GUIDELINE, read whole: NoteNode's BrowseChrome.vue :51-62 -- q-drawer with
v-model on the chrome flag, side left, overlay, behavior mobile, bordered,
width 260, swipe-open, swipe-close; its toggle is the lt-md q-btn at :6-15
(icon navigation). ScopedChat2's toggle already matched; its drawer was a
hand-rolled copy (slice 3): backdrop div + v-if aside + hand fixed CSS.

MECHANISM landed:
1. OUT: the backdrop div, the v-if aside, and their CSS (hand z-indexes 29/30,
   inset backdrop, hand border-right + box-shadow -- the bordered prop draws the
   border now, exactly as NoteNode's un-elevated drawer). IN: q-drawer in
   Header.vue with NoteNode's exact props.
2. Slice 3's own comment named two gaps, both closed: the drawer now mounts ONCE
   (expansion state survives between opens; shut, the aside parks at
   translateX(-260px) carrying q-layout--prevent-focus) and Quasar's slide +
   swipe-open/swipe-close answer (the gestures stay unreadable to jsdom -- the
   same named limit as slice 3).
3. QDrawer hard requirement, read in quasar src: outside a layout the layoutKey
   inject falls to emptyRenderFn and QDrawer logs "QDrawer needs to be child of
   QLayout" and renders nothing -- so App.vue wraps the shell in q-layout. It is
   a plain block div here (.q-layout { width: 100% } -- quasar.css:3001-3004);
   it manages 0 child (no q-header/q-page in use) and the drawer positions
   itself: measured stacking aside q-drawer--on-top z 3000 (:3078-3080) over
   .q-header's 2000 (:3066-3068), backdrop z 2999 (:3138-3140) closing on tap
   (QDrawer.js renders onClick: hide), swipe strip the 15px q-drawer__opener
   z 2001 (:3142-3146).
4. Token paint unchanged, 0 new color: QDrawer's render routes attrs.class onto
   the CONTENT div, so the class menu-drawer lands on q-drawer__content and the
   --sc-* rules + drawer group rules keep keying on it.

jsdom FINDING, named and fixed: the test suite never installed the Quasar plugin
and never registered 0 component -- vitest's appConfig.plugins is browser-mode
only, and test.setup's createApp patch cannot reach VTU's own createApp import:
q-icon rendered as an inert custom element in EVERY test (proved with a
throwaway probe, since removed). q-drawer does real work, so test.setup now
registers q-layout + q-drawer through VTU's config.global.components and
installs Quasar through config.global.plugins -- Quasar without the components
option registers 0 component (quasar.client.js prepareApp checks
uiOpts.components), so q-icon stays inert in jsdom: 0 existing textContent pin
touched. jsdom ships no ResizeObserver and QLayout observes itself
(quasar.client.js:7994) -- an inert stub added. main.ts registers q-layout +
q-drawer the way its q-icon is registered manually.

TEST RE-PINS (measured, not inherited): drawer tests pin the parked/open aside
via the prevent-focus marker + translateX; the role=dialog pin is GONE (NoteNode
passes 0 role to its drawer -- Quasar's aside IS the landmark); the backdrop test
clicks Quasar's div.q-drawer__backdrop; the bar helpers scope to .menu-bar (the
shut drawer's group-button twin now stands in the DOM).

FILES modified, numstat re-taken: App.vue 72/64 (q-layout wrap + template
re-indent), Header.vue 21/12, main.ts 6/1, test.setup.ts 29/1, styles/app.css
20/26, menu-bar.test.ts 33/14.

Checks at this landing: vue-tsc 0, eslint 0 errors / 7 pre-existing warnings,
vitest 17 files / 95 tests, vite build ok.

STILL OWED: the drawer's look and the 1024px bar-for-drawer swap to the owner's
browser reading (row C).

---

### 2026-12-17 -- the drawer's CONTENT becomes NoteNode's own Quasar markup (owner's word "Not ok, does not behave like the NoteNode one, style issue to be fixed, review and adapt")

REVIEW, both sides read whole:
1. The reference: NoteNode's MenuList.vue :101-157 -- q-list padding >
   q-expansion-item (:icon, :label, expand-separator) per group > q-list dense >
   clickable v-ripple q-item leaves (avatar q-icon + a text section); a row that
   carries `items` is a NESTED dense q-expansion-item, tap-opened like its group;
   the `disable` thunk is bound on parents AND children (their ask 29 rule). And
   the measured style fact: MenuList.vue carries 0 style block -- the drawer face
   is quasar.css defaults, nothing custom.
2. What this app's drawer was: a native MIMIC. Three gaps this act closed:
   (a) its rows inherited the app's global bordered `button` rule -- the drawer
   drew bordered pills, not flat 48px headers / 32px dense rows; (b) it drew the
   arrow_drop_down caret at BOTH levels -- the deviation app.css itself named;
   (c) a LEAF press shut every group -- NoteNode's drawer leaves the expansions
   open after a run.

LANDED:
1. MenuBar.vue: the DRAWER branch renders NoteNode's markup prop for prop. The
   BAR branch is 0 byte changed -- the slice 1 reason for native ("a Quasar menu
   is untestable here, test.setup registers 0 components") is exactly what the
   same day's mobile-drawer act fixed. openGroups/openSubLabel now drive the bar
   only; the drawer's open state belongs to QExpansionItem. runLeaf = run, 0
   close (drawer only). The document click-outside and Escape shutters are
   bar-only: Quasar's expansion items answer no keys and NoteNode's drawer
   answers none.
2. app.css: the two mimic blocks OUT (the .menu-drawer-body flex pair, the
   full-width group pair, the static panel, the static sub -- their markup is
   gone; the hand 48px/32px pair with its both-levels caret note). Defaults ride
   the rows now: q-item 48px / 8-16 padding (quasar.css :2848-2852), dense
   32px / 2-16 (:2944-2947), expand-separator opacity 0 -> 1 when open (:1926,
   :1950), caret pick keyboard_arrow_down normal / arrow_drop_down dense
   (QExpansionItem.js:147-151). 1 token rule kept: the separators paint
   --sc-border (q-separator paints its background, :3717-3723). The content
   div's hand padding left too -- q-list's own 8px --padding inset is what
   NoteNode's drawer has.
3. main.ts + test.setup.ts: q-list / q-expansion-item / q-item / q-item-section
   registered beside the drawer pair, plus the ripple directive for v-ripple.

jsdom FINDINGS, named and fixed:
1. jsdom ships no Web Animations API and QExpansionItem slides its body with
   el.animate (quasar.client.js :14295) -- a TypeError broke the body's render
   mid-expansion until an inert stand-in was added to test.setup.ts (onfinish /
   cancel / reverse, the only members Quasar touches; its 330ms timer fallback
   settles the style).
2. jsdom truth measured: expansion bodies are ALWAYS mounted (collapsed rides
   display:none on the content div); a header is a .q-item div role=button
   aria-expanded; a LEAF row carries 0 .q-item__label -- its text sits in the
   main q-item-section. The test helpers were written to that truth.

TESTS (menu-bar.test.ts): group/leaf pins moved to QExpansionItem truth
(headers read via .q-item__label, open state via the --expanded class, leaves
via main-section text). Two new behavior pins, both NoteNode parity: a leaf
press ('Restore from context', safe on a fresh session) leaves both open
expansions open; Escape shuts the BAR and answers NOTHING to the drawer's
expansions. pressGroupIn left with the mimic markup. 0 bar-side pin touched;
the drawer shell pins (parked aside, backdrop) held unchanged.

FILES modified, numstat re-taken: MenuBar.vue 102/3, styles/app.css 20/46,
menu-bar.test.ts 60/17, test.setup.ts 31/2, main.ts 9/1.

Checks at this landing: vue-tsc 0, eslint 0 errors / 7 pre-existing warnings,
vitest 17 files / 95 tests, vite build ok.

STILL OWED: the owner's browser reading -- the drawer now rides the same
components and defaults as NoteNode's, so their faces should match; the
day/night faces inside the drawer are part of that reading.

---

### 2026-12-17 -- many tabs on mobile: the tab bar becomes a one-line scrolling strip and the active tab is scrolled into view (owner's word "In mobile mode, if there are several tabs, we need a way to compress the content and may be put a scrolling mechanism so we can still focus on the content")

THE FAULT, read from the stylesheet: .tab-bar carried flex-wrap: wrap -- below 1024px
every extra session tab added ANOTHER ROW, each one stealing viewport height from the
chat. No scroll mechanism existed; the content, not the bar, was what got squeezed.

SHAPE LANDED:
1. Below the same 1024px threshold the file already uses for the bar/drawer swap, the tab
   row is a ONE-LINE horizontal strip: 0 wrap, overflow-x auto. Tabs carry flex 0 0 auto
   -- without it a nowrap flex row SHRINKS every pill toward zero instead of overflowing.
   The strip keeps the single 32px + 6px rhythm, so the chat keeps the rest of the page.
2. Compression: pill max-width 220 -> 140px (the ellipsis the pills already carry cuts the
   label), padding 4px 12px -> 4px 10px. Rename input joins the flex/max-width pair.
3. Scroll quality: scroll-snap x proximity (rows land near, readable mid-drag),
   overscroll-behavior-x contain (a fling at the strip's end does not hand scroll to the
   page), touch momentum on iOS. The pencil snaps at the strip's END.
4. Focus, the component half (TabBar.vue): a watch on activeId + the sessions list asks
   the strip to scroll the aria-selected tab into view (scrollIntoView, inline nearest,
   block nearest) -- after New / Fork / any switch the active tab is on-screen, which is
   what "still focus on the content" needs from the bar side. jsdom ships no
   scrollIntoView: a typeof guard makes the ask 0 work there.

TEST, re-taken counts: session-tabs.test.ts +1 test (96 total, 17 files): it stubs
scrollIntoView on Element.prototype, records the asks through New and a tab click back to
'session A', expects 'session A' among the records, and RESTORES the prototype so no other
suite sees the stub. All 17 files / 96 tests pass.

FILES modified, numstat re-taken: TabBar.vue 20/1 (navRef + watch + guarded scroll),
styles/app.css 37/0 (the mobile strip block, measured against the existing tab rules),
session-tabs.test.ts 21/0.

Checks at this landing: vue-tsc 0, eslint 0 errors / 7 pre-existing warnings, vitest
17 files / 96 tests, vite build ok.

STILL OWED: the owner's browser reading -- the strip's drag, the snap feel and the
active-tab follow-through are jsdom-unreadable CSS/gestures (row C).

---

### 2026-12-17 -- tab strip gets left/right arrow buttons and the pencil moves outside the scroll area (owner's word "Better than nothing. May be we can put a left and right arrow and make a component that is moving the tabs without using a scroller, also we need to have the renaming button visible also")

SHAPE LANDED:
1. The tabs moved into their own .tab-strip div (TabBar.vue). THREE things now sit on the
   fixed outer row, OUTSIDE the scroll area: left chevron button, right chevron button,
   rename pencil. The pencil is therefore visible at EVERY scroll position -- the ask's
   second half, true by construction, 0 measuring needed.
2. The arrows ARE the moving component: each press calls the strip's scrollBy with a step
   of 80% of the strip's own width, smooth -- tabs move without the user dragging anything.
   Each arrow disables at its own end of the strip, measured from scrollLeft /
   clientWidth / scrollWidth on the strip's scroll event, on mount, on resize, and after
   every active-tab move. A stale arrow could at worst press harmlessly: a browser clamps
   scrollBy at the ends.
3. role=tablist moved from the nav onto the strip div -- the tabs are its direct children,
   the a11y shape the role wants. role=tab / aria-selected pins all held unchanged.
4. Desktop: the strip flexes and WRAPS exactly like the old bar; arrows display: none
   there (0 need, 0 show). Below 1024px the strip itself is the scroller (nowrap, overflow-x
   auto, snap, overscroll containment, touch momentum -- the trio the previous block put on
   .tab-bar now stands inert: with the strip inside at min-width 0 / flex 1, the .tab-bar
   row cannot overflow, history kept 0 rewrite). Chevrons: 32px transparent squares,
   --sc-muted, hover to --sc-fg, dimmed 0.4 when disabled -- the pencil's own vocabulary.
5. i18n: two new keys (scrollTabsLeft / scrollTabsRight) x 9 locales, used as the arrows'
   aria-label + title.

jsdom FINDING (named): jsdom measures clientWidth / scrollWidth / scrollLeft as 0 for
0 laid-out element, so the arrows measure shut-at-both-ends in tests -- the guards keep 0
crash. The new test GIVES the strip real widths via defineProperty (300 / 900), stubs
Element.prototype.scrollBy to record the steps, drives the state through the strip's own
scroll event, and pins: left shut at scrollLeft 0, right open; right press records a
positive step; parked at 600 (900 - 300) the pair flips; left press records a negative
step. It also pins the pencil as a SIBLING of the strip (present .tab-bar >
.tab-rename-btn, absent .tab-strip > .tab-rename-btn). Prototype restored in finally --
0 leakage to other suites.

FILES modified, numstat re-taken: TabBar.vue 91/29 (strip div, two arrow buttons,
measure/scrollStep/lifecycle wiring; the 29 deleted lines are the old nav-body re-indented
by eslint --fix, the App.vue precedent), app.css 63/0 (strip + chevrons block, mobile media
pair), session-tabs.test.ts 43/0, i18n/app.ts 20/0 (2 keys x 9 + the union pair).

TEST COUNTS, re-taken: 17 files / 97 tests (1 test added). Checks at this landing: vue-tsc
0, eslint 0 errors / 7 pre-existing warnings, vite build ok.

STILL OWED: the owner's browser reading -- the arrows' step feel, the snap/drag combo, the
pencil standing fixed while tabs slide (row C).

---

### 2026-12-17 -- 0 visible scrollbar under the tabs (owner's word "Not bad now remove the horizontal scroller under the tabs and it will be perfect")

The strip KEEPS its scrollable overflow -- arrows, touch drag, snap and overscroll
containment all still drive it -- but it now draws no scrollbar chrome: scrollbar-width
none (Firefox family), -ms-overflow-style none (legacy), the ::-webkit-scrollbar pseudo
zeroed (Chromium / WebKit -- the bar the owner saw on a Windows browser). 0 behavior
change: scrollBy / scrollIntoView read the same overflow with the bar hidden. Scoped to
the same 1023.98px mobile pair as the strip block; the desktop strip wraps and owns 0
scroller to begin with.

Measured proof in the built CSS: dist carries scrollbar-width:none inside the mobile
media pair (grep, 2 hits). FILES modified, numstat re-taken: styles/app.css 21/0.

Checks at this landing: vue-tsc 0, eslint 0 errors / 7 pre-existing warnings, vitest 17
files / 97 tests, vite build ok.

---

### 2026-12-17 -- 8px bottom padding on the tab bar (owner's word "great, now add a small margin/padding on the bottom of the bar")

The bar's padding stood 6px 8px 0 -- the tab row sat flush on the ChatList seam. A later
rule, equal weight: padding-bottom 8px on .tab-bar, matching the 8px its sides and row
rhythm already use; applies at every width. Measured in the built CSS: dist carries
.tab-bar{padding-bottom:8px}. FILES modified, numstat re-taken: styles/app.css 9/0.
Checks at this landing: vue-tsc 0, eslint 0 errors / 7 pre-existing warnings, vitest 17
files / 97 tests, vite build ok.

---

### 2026-12-17 -- long tab names show their FULL text in the hover tooltip (owner's word "When the name of the tab is long, I want to have the tool tip displaying the long name")

THE FAULT, read from the component: TabBar.labelFor cut every label at 24 chars IN JS,
before the browser saw it -- so the tab's title attribute (the tooltip) could only ever
carry the cut version, ellipsis included.

LANDED: the two 24-char JS cuts are OUT. The full label reaches the DOM; the pill's own
CSS does the visual clipping (max-width 220px desktop / 140px mobile + nowrap + overflow
hidden + text-overflow ellipsis -- all rules that already stood), and the title attribute
carries the WHOLE name: hover a clipped tab, the tooltip shows the long name in full.
Derived labels (first user message, first line) get the same treatment.

TEST, re-taken counts: session-tabs.test.ts +1 test (98 total, 17 files): rename to an
80-char name, pin title attr = the whole string, tab text = the whole string, 0 '...' in
the text (the clipping is CSS-only now). All 17 files / 98 tests pass.

FILES modified, numstat re-taken: TabBar.vue 10/2, session-tabs.test.ts 18/0.

Checks at this landing: vue-tsc 0, eslint 0 errors / 7 pre-existing warnings, vite build
ok. OWED: the hover itself -- native title tooltips are browser furniture, jsdom draws 0.

---

### 2026-12-17 -- About dialog: a View-group row opens a small native overlay (owner's ASK answered "do it")

SHAPE (as proposed and accepted): an About ROW (leaf, icon 'info', last in View) in
menuGroups.ts -- ONE builder, so the row answers in the desktop bar AND the mobile drawer
at once. The command raises a single flag in App.vue (composition root -- the row exists
in four renderings; the flag has one owner). AboutDialog.vue (new) is a native overlay on
the settings dialog's proven vocabulary: full-screen tap-to-close backdrop, token-painted
panel (380px max 100%, 8px corners, head/body/foot divided by --sc-border lines), Close
button. Content: t('about') title, one description line, the version, the license line
(BSD Zero-Clause, matching LICENSE), Close.

VERSION, 0 hand-copied number: vite.config.ts + vitest.config.ts inject
import.meta.env.VITE_APP_VERSION from package.json (define); the component reads it with
a 'dev' fallback arm. Proven in the shipped bundle: dist/assets carries 0.2.0.

Z-BAND (measured, named): the about backdrop rides z 4000 -- above the drawer pair
(aside 3000, backdrop 2999 -- quasar.css:3078-3080, :3138-3140), because an About opened
from the DRAWER must sit ON TOP of it; the drawer stays open behind, closing the dialog
never touches the drawer flag (pinned). Settings keeps its 1000 band (0 drawer
involvement there).

i18n: 5 new keys (about / aboutBody / aboutVersion / aboutLicense / closeAbout) x 9
locales; every string asked at render time, so a mid-dialog language change re-draws --
NoteNode's R8.3 dialog habit, measured in their AboutDialog.vue this day (their shape:
titled card, version line, Close -- the precedent the proposal cited; 0 logo/author
fields here, this app carries 0 logo asset).

TESTS: NEW suite about.test.ts, 3 tests -- bar path (dialog names version 0.2.0 +
BSD Zero-Clause, Close shuts), backdrop tap shuts, DRAWER path raises the SAME dialog and
leaves the drawer open. menu-bar.test.ts: two pins follow the new View row (the View row
list gains 'About', the language-test item count 5 -> 6). Re-taken: 18 files / 101 tests.

FILES: ADDED src/components/AboutDialog.vue, src/__tests__/about.test.ts. Modified,
numstat re-taken: App.vue 12/0, Header.vue 3/0 (prop forward, both MenuBar instances),
MenuBar.vue 2/0 (prop + handler pass), menuGroups.ts 10/0 (handler + row), i18n/app.ts
50/0, styles/app.css 53/0, menu-bar.test.ts 3/3, vite.config.ts 9/0, vitest.config.ts
6/0.

Checks at this landing: vue-tsc 0, eslint 0 errors / 7 pre-existing warnings, vite build
ok. OWED: the dialog's face + the drawer-on-top stacking to the owner's browser reading
(row C).

---

### 2026-12-17 -- About dialog gains the repo link + the copyright notice (owner's word "Ok put a link to the github repo, and the copyright notice and it is ok")

Two lines added to the About body: the link https://github.com/boucaron/ScopedChat2
(target _blank, rel noopener noreferrer; the URL mirrors git remote origin, read this day)
and "Copyright (c) 2026, ScopedChat contributors" -- the LICENSE file's line 1, verbatim.
Both are CONSTANTS in the component, 0 i18n keys: a URL and a legal notice say the same in
every language -- the same handling the license string already gets. CSS: the link paints
--sc-accent and wraps (overflow-wrap anywhere) so a long URL never punches the 380px panel.
about.test.ts extended: href pinned to the exact URL, the copyright line pinned verbatim.
Re-taken: 18 files / 101 tests; vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vite
build ok -- dist/assets carries the URL. FILES: AboutDialog.vue 13/0, styles/app.css 6/0,
about.test.ts 6/0.

---

### 2026-12-17 -- logo asset integrated: README + About dialog + derived icons (owner's word "I want to integrate this asset in high resolution, the readme of ScopedChat2, and put it in the about dialog and you create icons for it")

THE ASSET: C:/Users/admin/Downloads/201c9bc1-4f53-4ed2-accd-f3ee9b98061f.png -- PNG
1254x1254, 8-bit/color RGB, non-interlaced, 1,426,852 bytes. Committed byte-exact as
public/logo.png (SHA-256 both sides re-taken with certutil: 0b2cb527ee96e250e7b6f48ce
6ba9686761b08c7a66ee4c320d510c1ace06488). The Downloads original stands untouched.

ICONS (the "create icons" half): derived from public/logo.png by a scratch script through
the already-present playwright-core Chromium canvas (0 new dependency; imageSmoothingQuality
high), written to public/icons/: logo-16.png 837 B, logo-32.png 2,565 B, logo-48.png
5,131 B, logo-180.png 53,292 B, logo-192.png 59,970 B, logo-512.png 319,496 B.
index.html gains favicon (32) + apple-touch-icon (180) links.

README: the full-resolution asset embedded at the top center div -- 1254x1254 committed
bytes, 0 downscale, same habit as the root screenshot line.

ABOUT DIALOG: <img class="about-logo"> above the head, alt = brand constant (0 i18n, the
repo-URL habit). FINDING: the first shape used a static template src="/logo.png" -- Vue
rewrites static <img src> into a Vite asset import, and under vitest that resolution dies
with "The argument 'filename' must be a file URL object, file URL string, or absolute path
string. Received 'file:///logo.png'" -- 8 suites (all that mount the app) failed at load:
Test Files 8 failed | 10 passed, Tests 70. Fixed by the bound constant LOGO_SRC = '/logo.png'
(runtime string, skips the rewrite). CSS: .about-logo 128px block, height auto, rounded.

TESTS: about.test.ts first test extended with three DOM pins (img exists, src '/logo.png',
alt 'ScopedChat2'). Re-taken: 18 files / 101 tests.

Checks at this landing: vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vite build ok
-- dist/logo.png + dist/icons/ carry the asset. FILES, numstat re-taken: README.md 5/0,
index.html 4/0, AboutDialog.vue 15/0, styles/app.css 11/0, about.test.ts 8/0; ADDED
public/logo.png + public/icons/ x6. OWED to the owner's browser eye: the logo face in the
About dialog (and the README rendering on github).

---

### 2026-12-17 -- header logo: an icon just before the brand wordmark (owner's word "Also add the icon on the top left just before 'ScopedChat2'")

Header.vue: <img class="app-logo"> sits directly before <strong>{{ t('brand') }}</strong>
-- top left on desktop; on mobile it follows the drawer-toggle button, still before the
wordmark. The src is the BOUND constant LOGO_SRC = '/icons/logo-48.png' -- the DERIVED
copy, not the 1.4 MB original: a 24px slot reads 48px crisp at 2x DPR for 5,131 bytes.
The bound-constant habit (the AboutDialog vitest finding above) applies to every <img> in
a template. CSS: .app-logo 24px fixed square, border-radius 6, header flex gap spaces it.
alt = brand constant, 0 i18n.

TESTS: menu-bar.test.ts gains one test -- img.app-logo exists, src '/icons/logo-48.png',
alt 'ScopedChat2', and document order puts it BEFORE the strong wordmark
(compareDocumentPosition bit 4). Re-taken: 18 files / 102 tests.

Checks at this landing: vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vite build
ok. FILES, numstat re-taken: Header.vue 12/0, styles/app.css 8/0, menu-bar.test.ts 14/0.
OWED to the owner's browser eye: the header logo face (both surfaces).

---

### 2026-12-17 -- tab bar carries the same logo, pinned at its left end (owner's word "We reuse the technique for the mobile version on the tab bar, also on the desktop variant")

TabBar.vue: <img class="tab-logo"> is the FIRST child of nav.tab-bar -- before the left
chevron and the strip, so it is pinned outside the scroll area (the pencil's twin at the
other end) and one bar shape serves BOTH variants: visible on desktop and under 1024px.
src = the same bound constant LOGO_SRC = '/icons/logo-48.png' (bound-constant habit, see
the header/About sections). CSS: .tab-bar .tab-logo 20px square, radius 5, flex 0 0 auto
-- 0 shrink, scrolling strips can never push it out; the mobile .tab-bar block leaves it
untouched. alt = brand constant, 0 i18n.

TESTS: session-tabs.test.ts gains one test -- img.tab-logo exists, src '/icons/logo-48.png',
alt 'ScopedChat2', document order BEFORE the strip. Re-taken: 18 files / 103 tests.

Checks at this landing: vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vite build ok.
FILES, numstat re-taken: TabBar.vue 13/0, styles/app.css 11/0, session-tabs.test.ts 15/0.
OWED to the owner's browser eye: the tab-bar logo face in both variants (jsdom reads no CSS).

---

### 2026-12-17 -- CORRECTION: the tab bar logo (e7a5763) was this hand's misreading -- code out (owner's word "No I don't mean to put the logo. I mean to use the left and right arrows and display on a single line if there are many many tabs !")

The section "tab bar carries the same logo" above stands as committed, but what it built
was a misread: the owner's "we reuse the technique ... on the tab bar" meant the strip's
SINGLE-LINE + ARROWS behavior for the DESKTOP variant (next section), not a logo. This
commit removes the tab-bar logo: TabBar.vue img + LOGO_SRC out, styles/app.css .tab-logo
rule out, session-tabs.test.ts pin test out (18 files / 102 tests re-taken). 0 revert of
history: e7a5763 stands committed; the HEADER logo (ff3b488) and the About logo (fd66fdb)
stand -- they were asked for in their own words.

---

### 2026-12-17 -- the tab strip is one line + arrows AT EVERY WIDTH (the real ask: "I mean to use the left and right arrows and display on a single line if there are many many tabs !")

The strip's mobile vocabulary is PROMOTED to the base (styles/app.css, the STRIP AT EVERY
WIDTH block): .tab-bar nowrap; .tab-strip = flex 1 1 auto + min-width 0 + nowrap +
overflow-x auto + snap + overscroll containment + touch; .tab-scroll-btn = inline-flex
(32px squares, hover/disabled vocabulary copied from before) -- the chevrons now stand in
the row on DESKTOP too, end-of-strip dimming stays TabBar.vue's scrollLeft/clientWidth/
scrollWidth measurement (0 CSS work, 0 logic change). Base pills get flex 0 0 auto +
scroll-snap-align nearest, the rename input flex 0 0 auto, the pencil flex 0 0 auto +
snap-align end -- FOUND DURING THE PROOF: without flex 0 0 auto at the base the desktop
pills SHRANK to fit (scrollable false) instead of overflowing into the scroller.
Scrollbar hiding loses its media pair -- hidden chrome at every width. The mobile media
blocks keep only what is width-specific: the compressed 140px pills (and the inert-older
.tab-bar overflow rule stands as written).

PROOF (headless Chromium, 1280x800, 12 seeded tabs): 12 pills in 1 row (1 distinct top),
strip 32px tall, scrollable TRUE, both arrows computed display flex, right-arrow click
moves scrollLeft. Scratch script lives outside the repo (home/admin/tmp).

Checks at this landing: vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vitest 18
files / 102 tests (CSS-only landing, 0 DOM change); vite build ok. FILES, numstat
re-taken: styles/app.css 52/43. OWED to the owner's browser eye: the one-line strip +
arrows face at desktop widths (jsdom reads no CSS; the headless proof counts as behavior
evidence only).

---

### 2026-12-17 -- CLOSE TAB: a Session row with a validation dialog (owner's word "What is missing now is a close on a session for a given tab, add a menu entry, with a validation dialog")

MENU: Session group gains the last row -- Close tab ('close' glyph) -- one builder, so bar
AND drawer carry it (menuGroups.ts + MenuHandlers.closeTabNow; MenuBar + Header forward the
prop; App.vue owns the flag at the composition root, the About habit). The row raises the
dialog and does 0 store work.

DIALOG: src/components/CloseTabDialog.vue, NEW -- the About dialog's native vocabulary
(backdrop outside-tap cancels, token panel, head/body/foot, z 4000 over an open drawer).
Head = the closeTab key; body = closeTabConfirm sentence + the tab's OWN name
(.closetab-name); foot = the existing cancel key + the closeTab key -- only the close verb
emits 'confirm'. I18N: keys x2 (closeTab, closeTabConfirm) in all 9 locales, 18 value
lines + 2 union entries; the French strings keep the file's 0-apostrophe habit.

REMOVAL (the confirmed act): store.ts gains deleteSession (0-op on unknown ids);
useSession.ts gains closeSession -- deletes, and when the closed tab was active moves the
active pointer to the NEIGHBOR in store order (the tab before, or the next when the first
tab closes); closing the LAST standing tab lands on the boot state: ensure() creates one
fresh empty tab. All the moves happen in one synchronous pass, so no watcher ever sees a
dangling active id.

SHARED LABEL: TabBar's labelFor logic moved to src/ui/tabLabel.ts (NEW) -- the pill, the
tooltip and the dialog now spell a tab's name with the same function; TabBar delegates
(the FULL-NAME tooltip ruling of the same day stands untouched).

CSS: .closetab-* restates the About panel family under its own names; the confirm button
paints --sc-accent, the only loud thing in the panel.

TESTS: NEW suite close-tab.test.ts, 6 tests -- row raises the dialog naming the active
tab while the store stands untouched; Cancel changes 0 byte; backdrop tap cancels;
CONFIRM removes s_2 from localStorage, drops the tab, active moves to s_1 (aria-selected
proved); closing the LAST tab yields exactly one FRESH session (new id, 'Session 1'
label); the DRAWER row raises the SAME dialog. menu-bar.test.ts follows the new row in
four pins (Session row lists x2, drawer leaves x2 -- 4 -> 5). Two test-side signature
slips (texts() called with a wrapper instead of a selector) were caught by vue-tsc and
fixed at this landing; a first-pass CloseTabDialog <p> shape added 2 eslint warnings and
was re-formatted -- eslint back to the 7 pre-existing.

Checks at this landing: vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vite build
ok. FILES, numstat re-taken: App.vue 29/0, menu-bar.test.ts 6/6, Header.vue 3/0,
MenuBar.vue 2/0, TabBar.vue 4/7, useSession.ts 22/2, i18n/app.ts 20/0, store.ts 8/0,
styles/app.css 59/0, menuGroups.ts 9/0; ADDED CloseTabDialog.vue, close-tab.test.ts,
ui/tabLabel.ts. Re-taken: 19 files / 108 tests. OWED to the owner's browser eye: the
dialog face (both surfaces, day/night) and the closed-tab tab-bar behavior.

---

### 2026-12-17 -- composer DROP + PASTE GUARD: text and text-files in, images rejected (owner's word "Now check if we can have a drag and drop of text, or a file (if an image we will reject it) in the editor panel" then "Do it")

THE CHECK (headless Chromium on the built app, scratch probe home/admin/tmp/sc2-drop-probe.mjs,
PROVED before any code): external plain-text drop onto the editor -- today nothing
(Vditor's dropEvent, public/vditor/dist/index.js:9624, answers only Files/text/html);
.txt file drop -- nothing; IMAGE drop -- ACCEPTED today: Vditor's paste path inserted
`![pixel.png](data:image/png;base64,...)` into the draft (hasImg true) -- the opposite of
the owner's ruling; and src/ carried 0 window-level dragover/drop handlers, so a file
dropped outside the composer lets Chromium NAVIGATE THE TAB away (the probe could not
exercise the navigation itself -- synthetic events carry no default action; the guard
stands on the documented default).

THE BUILD (Composer.vue): the footer answers dragover/drop/paste on the CAPTURE side --
capture fires on the ancestor BEFORE Vditor's editor-element handlers, and the guard's
stopPropagation means Vditor never sees the handled shapes (the base64 door is shut for
drop AND paste). Rules: text/plain -> appended to the draft (one newline after existing
text); text-like files (text/* or a txt/md/markdown/json/csv/log name) -> File.text()
read, appended; image/* -> REJECTED with the inline hint line (new key dropImageRejected,
9 locales; fr keeps the file's 0-apostrophe habit); other files -> silently swallowed
(preventDefault, no navigate-away); Vditor-INTERNAL drags (the editor marks its own
dataTransfer 'application/editor', index.js:9632) pass through UNTOUCHED -- 0
preventDefault, 0 stopPropagation, so the browser's native contenteditable move and
Vditor's re-render stand. Paste: ONLY the image shape is intercepted -- text pastes stand
on Vditor's own proven path. App.vue: window dragover+drop guard preventDefaults
everything that reaches the window EXCEPT the 'application/editor' shape (preventing that
would break in-editor drag-to-move -- a fault this hand put in during the act and caught
at its own test before the gate). CSS: .native-composer gains flex-wrap + the hint takes
the full first row (flex 1 0 100%); FINDING at this landing: the first CSS insert split
the .native-composer rule (the Cap-comment tail dangled without a selector) and vite
build failed in lightningcss minify -- repaired; a partial dist left the preview 404
mid-act (restarted on the rebuilt dist; the older preview process was killed by a
blanket `taskkill //IM node.exe` this hand issued -- named as sloppy: it also killed 0
app processes of note but it was a sledgehammer where a PID kill stood ready).

PROOF (headless Chromium on the BUILT app after the landing, scratch
sc2-drop-proof.mjs): text drop -> draft reads 'DROPPED TEXT ABC'; .txt drop -> appended
after a newline; image drop -> 0 draft change, hint line answers (no base64 anywhere);
image PASTE -> rejected the same way; location unchanged. 0 proof stands for a REAL
in-editor selection drag (synthetic events cannot forge a trusted native drag) -- the
jsdom pin proves only that the guard is transparent to that shape (defaultPrevented
false); owed to the owner's browser eye.

TESTS: NEW suite drop-composer.test.ts, 6 tests -- text append; text-file read+append;
image drop rejected + exact hint string; image paste rejected; internal drag passes
UNTOUCHED (no prevent, no hint, no draft write); window guard prevents a foreign drop.
jsdom implements NO DataTransfer -- the suite hand-builds dataTransfer-shaped stubs
attached via VTU trigger options (said plain, 0 pretending). Re-taken: 20 files / 114
tests.

Checks at this landing: vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vite build
ok (dist/index.html + assets stand after the repair). FILES, numstat re-taken: App.vue
27/1, Composer.vue 87/0, i18n/app.ts 10/0, styles/app.css 10/0; ADDED drop-composer.test.ts.
OWED to the owner's browser eye: real drag-to-composer gestures (desktop app -> editor),
the hint face (day/night), and a real in-editor selection drag moving text.

---

### 2026-12-17 -- vite dev server CORS now names localhost:5174 beside 5173 (owner's word "Update the vite conf to allow the cors on the localhost:5174 also")

vite.config.ts: server.cors gains an explicit origin list -- http://localhost:5173,
http://127.0.0.1:5173, http://localhost:5174, http://127.0.0.1:5174 -- 5174 being the
second instance Vite opens when 5173 is busy. NAMED in the config comment too: an
explicit list REPLACES Vite's permissive any-origin default, so a page served from a LAN
IP asking cross-origin is now refused (extend the list if that day comes); and the
proxied /v1 responses still carry whatever CORS the LLM server itself sends -- this
governs only what THIS dev server answers. The loopback/remote precedence note above the
block stands untouched.

PROOF (live, dev server on 5173, curl re-taken): Origin http://localhost:5174 ->
`Access-Control-Allow-Origin: http://localhost:5174` + 200; Origin http://127.0.0.1:5174
-> echoed too; stranger Origin http://localhost:9999 -> 0 ACAO header (refused). Test
dev server killed by its PID.

Checks at this landing: vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vitest 20
files / 114 tests (config outside the suites); vite build ok. FILES, numstat re-taken:
vite.config.ts 17/0.

---

### 2026-12-17 -- About logo gets an 8px top margin (owner's word "In the about dialog, put a top margin/padding above the logo")

styles/app.css: .about-logo margin 0 auto 8px -> 8px auto 8px -- the logo no longer sits
flush on the panel's top border; 8px is the rhythm the panel already uses. PROOF (headless
Chromium on the built app via preview :4173, View -> About opened through the real bar):
panel-box top to logo top = 9px = the new 8px margin + the 1px panel border.
Probe side-finding worth knowing: in a REAL browser the bar buttons' textContent carries
the Material Icons ligature ("visibilityViewarrow_drop_down") -- the jsdom suites read 0
glyph text, which is why the probe needed substring matching. Checks at this landing:
vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vitest 20 files / 114 tests (CSS-only
landing); vite build ok. FILES, numstat re-taken: styles/app.css 4/1.

---

### 2026-12-17 -- the code-highlight palette now follows the day/night flag (owner's word "In the dark mode the text above is black this is a problem" + the devtools quote ".vditor-readonly .vditor-reset code")

MEASURED BEFORE THE FIX (contrast sweep, headless Chromium on the built app, WCAG math,
once the lazy highlighter had landed): IR fence-preview tokens rode the github-LIGHT theme
on the night panel -- .hljs body text #24292e at 1.34:1 on #3a3a42, keyword #d73a49 1.48,
number #005cc5 1.30, title #6f42c1 1.37, comment #6a737d 1.77. That IS the owner's
"black text", and it is the REMAINS row's named "code-highlight palette taste item"
showing its real face. Earlier same-session probes explain why it hides: before the
highlighter finishes loading, code reads clean (containers inherit --sc-fg) -- the fault
appears only after lazy highlight lands.

MECHANISM (read in public/vditor/dist/index.js): a mounted instance merges options DEEP
(the recursive merge at :4786; a partial preview block is safe); the IR fence-preview
panels highlight through options.preview.hljs (:5558), whose default style is 'github'
(HLJS_OPTIONS :2723, defaults block :14838); the theme CSS is a per-DOCUMENT singleton
(style#vditorHljsStyle, re-added on href change :3165-3170 / :4328-4333). So VEditor.vue's
mount options gain `preview: { hljs: { style: isDark.value ? 'github-dark' : 'github' } }`
(15 lines, comment included) and the existing destroy+remount re-theme path swaps the
singleton for every instance at once. 'github-dark' is in Vditor's CODE_THEME list (:2662)
and the css is vendored under public/vditor -- 0 network. Same palette family both sides.

PROOF (re-taken on the rebuilt app): dark boot -- hljs href github-dark.min.css, base code
text #c9d1db at 7.3:1 (was 1.34), worst token ratio 3.66 (was 1.30); light unchanged
(github.min.css, base 10.8:1). LIVE FLIP -- boot day (href github.min.css), press Night
Mode, href becomes github-dark.min.css, base color #c9d1db.

CHECKS: vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vitest 20 files / 114 tests
(CSS/options landing, 0 DOM change); vite build ok. FILES, numstat re-taken:
VEditor.vue 15/0. OWED to the owner's browser eye: a fenced-code message in night face.
NAMED FINDING, 0 action (new, wait its place in the sequence): the same sweep flagged the
Send button -- white label/icon on the accent-painted button at ~2.6:1 WCAG in the dark
face; recorded, untouched.

---

### 2026-12-17 -- README screenshot refreshed in place (owner's word "Integrate this updated screenshot in the README")

ScopedChat2.png (repo root, the file README's Screenshot line already points at) replaced
byte-exact with the owner's new capture: PNG 1248x1326 RGBA, 110,865 bytes (SHA-256
802d2183c48b46a37cdf42b44bd235ff8a00f812ab79e2eb833e5481abbc03ee matched source and repo
side with certutil) -- the old 6 Dec frame (113,148 B) is out of the working tree, its
blob stands in history. 0 README edit needed: line 67 already embeds this path. The
original stands untouched in Pictures\Screenshots.

---

### 2026-12-17 -- ASK 1 CUT: the dead i18n keys darkMode + languageLabel are out (owner's word "cut")

ASK 1, unanswered since mid-session 6 (REMAINS row 1), ruled at the owner's word "cut".
Re-taken before the act, 0 inherited: src/i18n/app.ts 842 lines; union entries
| 'darkMode' (line 23) and | 'languageLabel' (line 96), both read whole; value lines
darkMode: x9 + languageLabel: x9, one per locale (9 locales) = 18. Uses outside the
file: 0 -- exact greps for the quoted key forms answer 0, t('...') call greps answer 0,
no non-literal .t( construction in src/; the 12 bare-word darkMode hits elsewhere are
the separate src/darkMode.ts module (imports, comments) and the $darkMode test-inject
name, all untouched.

ACT: 20 lines cut from src/i18n/app.ts (2 union + 18 value), file 842 -> 822. After:
grep for all four key forms in the file answers 0. A named slip on the way: the first
sed rewrote the working copy LF (this file's committed blob is CRLF, i/crlf -- the
house exception) and the diff showed a whole-file 822/842; fixed with unix2dos, eol
re-proven i/crlf w/crlf, diff re-taken 0 added / 20 removed, 20 minus-lines 0 plus-lines.

CHECKS, gate green: vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vitest 20
files / 114 tests passed; vite build ok. SESSION 6 REMAINS row 1 CLOSED. HANDOFF.md
stays uncommitted per the owner's word; 0 push -- ahead now 1, push is his word alone.

---

### 2026-12-17 -- ASK 2: the Verifier block's test count corrected in place (owner's words "yes")

ASK 2, REMAINS row 2 item 1, ruled at the owner's word "yes" (ask restated in plain
English at his word "plain english please"). The block line, read whole at 1813, read
"npx vitest run -> 75/75", a number two earlier hands had named stale but never mended.
Truth re-taken green the same day as the ASK 1 cut: 20 files / 114 tests.

ACT: that one line now reads "npx vitest run -> 20 files / 114 tests" (arrow glyph kept,
as its three neighbour lines carry it). The two older dated notes that flagged the
staleness stand untouched in history. The file's header line 19 still reads "Vitest
75/75 across 16 files" -- named, 0 action taken here, it waits its place in the sequence.

CHECKS: docs-only edit; gate re-run green: vue-tsc 0; eslint 0 errors / 7 pre-existing
warnings; vitest 20 files / 114 tests passed; vite build ok. 0 push.

---

### 2026-12-17 -- ASK 3: fr 'Restaurer du contexte' -> 'Rétablir dans le contexte' (owner's word "Yes")

ASK 3, REMAINS row 2 item 2, ruled at the owner's word "Yes" -- the hand's proposed
wording stands (his override door, as with 'Dériver', unused this time). The line,
read whole at src/i18n/app.ts:359, read restoreFromContext: 'Restaurer du contexte'
-- odd French, named 17 Dec by the 'Enlever du contexte' section as "reads odd French
too... awaiting its own word". Live use proven before the act: src/ui/menuGroups.ts:82
builds the menu label t('restoreFromContext'); 0 test pins the string.

ACT: one line changed, value now 'Rétablir dans le contexte' -- the clean opposite of
the owner's own 'Enlever du contexte', 'Rétablir' being standing French UI for restore.

CHECKS: gate green (vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vitest 20
files / 114 tests; vite build ok); diff re-taken 1 added / 1 removed in app.ts, file
still 822 lines, eol still i/crlf w/crlf. 0 push.

---

### 2026-12-17 -- ASK 5: the badge words (sending)/(receiving)/(error) now follow the language (owner's word "Recommendation")

ASK 5, REMAINS row 2 item 4, ruled at the owner's word "Recommendation" -- the hand's
recommendation (translate) stands as the order. Named 17 Dec by the role-badge section
as "the thinking-state words are still raw enum text". Re-taken before the act: the
badge template (ChatList.vue, whole-line read) built ' (' + it.state + ')' from the raw
enum; ReplyState = sending | receiving | complete | error (types.ts:12); 0 tests pin
the bracket words (exact greps answered 0).

ACT: 3 keys (stateSending / stateReceiving / stateError) added to src/i18n/app.ts --
3 union entries + 27 value lines (9 x 3), file 822 -> 852, CRLF kept (i/crlf w/crlf).
Words: en sending/receiving/error (0 change for English faces), de Senden/Empfangen/
Fehler, es enviando/recibiendo/error, fr envoi/reception/erreur, ja, ko, pt, ru, zh
localized beside each locale's existing role pair. ChatList.vue: a stateLabel() helper
mirrors roleLabel() (anything outside the three states still passes through raw) and
the template now calls it -- comparisons and the wire enum keep the English words, per
the standing payload rule. English face renders byte-identical to before.

CHECKS: gate green (vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vitest 20
files / 114 tests; vite build ok); built bundle dist/assets/index-CY3__jLH.js carries
the new strings (grep proven). OWED to the owner's eye: a send in French or another
language, night and day faces. 0 push.

---

### 2026-12-17 -- ASK 6: dead ForkPayload interface cut (owner's word "Recommendation")

ASK 6, REMAINS row 2 item 5, ruled at the owner's word "Recommendation" -- the hand's
recommendation (cut) stands as the order, same rule as the ASK 1 dead-key cut. The row
was named 17 Dec by the fork-transfer section: "kept, 0 deletion, ... the owner's
standing ruling question" -- today that question got its ruling.

Re-taken before the act: grep ForkPayload across src/ (tests included) = 1 hit, the
definition itself at src/types.ts:41; 0 consumers. Definition read whole (lines 40-44:
one doc comment + interface body with system + items). Fork-window handoff exists in 0
code today -- only a name-mention in a useSession.ts comment and one test asserting the
old storage slot empty; both stand untouched.

ACT: 6 lines out of src/types.ts (81 -> 75): the comment, the interface line, its two
fields, its brace, plus one separating blank. File stays LF (i/lf w/lf). 0 behavior
change possible -- nothing imported it.

CHECKS: gate green (vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vitest 20
files / 114 tests; vite build ok). 0 push.

---

### 2026-12-17 -- ASK 8: night Send button gets dark ink, contrast fixed (owner's word "Recommendation")

ASK 8, REMAINS row 3 (the named Send-button finding), ruled at the owner's word
"Recommendation" -- option B of three stands as the order: paint the label+icon with
dark ink in the night face only.

Re-taken before the act: .send-btn paints background var(--sc-accent) with color #fff
(app.css:145, read whole); night accent #6ea0ff (app.css:67), day #2f6feb (app.css:38).
Ratios recomputed with a fresh calculation: white on night accent 2.58:1 (fails WCAG
4.5), white on day accent 4.57:1 (passes, 0 touched), dark ink #10161f on night accent
7.03:1. Shared accent var stands: 12+ rules use it, 0 changed.

ACT: one rule added in src/styles/app.css beside the existing pair --
body.body--dark .send-btn { color: #10161f; } -- with a short comment naming the
numbers. File 1432 -> 1436 lines. Day face untouched; hover rule untouched.
(My first write said 1437; mended to the re-taken 1436 before the commit.)

CHECKS: gate green (vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vitest 20
files / 114 tests; vite build ok). OWED to the owner's eye: the Send button in the
night face, ready send and hover. 0 push.

---

### 2026-12-17 -- ASK 9-fix + 9-fix-b: the Send button's hover was erasing its own blue (owner re-check order + two "recommendation" words)

The owner passed rows 1-3 of the reading list ("tested ok / ok / ok") then ordered a
re-check of the ASK 8 contrast landing ("...last modification for the constrast are so
so recheck"). Re-check method: headless Chromium (playwright-core 1.66, machine-installed
chromium-1259) against the live dev :5174, scratch scripts in AppData\Local\Temp --
0 files in this repo, 0 page writes; screenshots decoded and pixel-measured.

WHAT THE LIVE PAGE SHOWED: ASK 8 itself holds (night resting measured 6.59:1 -- the
7.03 I computed was the static pair, pixel-rendering lands a hair lower). The real
culprit is OLDER than ASK 8: app.css:137 `button:hover { background:
rgba(128,128,128,0.14) }` -- a generic wash meant for plain buttons -- out-ranks
.send-btn (specificity 0,1,1 vs 0,1,0), so hover replaced the accent blue with faint
gray in BOTH faces: measured night hover 1.36:1 (dark ink on gray), day hover ~1.2:1
(white on near-white). Pre-existing under the ink change; the ink change only made it
visible. Named 0 fixed: the disabled-idle wash (measured 3.25:1 night) -- WCAG 1.4.3
excuses inactive controls.

ASK 9-fix (word "recommendation"): .send-btn:hover re-asserts background:
var(--sc-accent) (0,2,0 beats 0,1,1). Night hover measured 7.10:1. Day hover measured
3.99:1 -- my promised ~5.2 was wrong arithmetic, brightness 1.08 brightens the blue
AWAY from white text (4.57 un-hovered -> 3.99 hovered), named slip.

ASK 9-fix-b (word "Recommendation"): day hover darkens instead --
.send-btn:hover { ... filter: brightness(0.95) } + body.body--dark .send-btn:hover
{ filter: brightness(1.08) }. Measured after: day hover 5.00:1 (white on rgb(45,105,
223); my 5.9 prediction was high -- the measured 5.00 stands), night hover stays
7.10:1, night resting 6.59:1, day resting 4.57:1. app.css 1436 -> 1444 lines; the whole
ASK 9-fix + 9-fix-b landing numstat: 9 added / 1 removed (2 rules rewritten into 3 +
the two dated comments).
(My first draft of this section said "+2 ... 4 added / 1 removed" -- mended to the
re-taken 9/1 and 1444 before the commit.)

CHECKS: gate green (vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vitest 20
files / 114 tests; vite build ok). OWED to the owner's eye: hover the Send button,
day and night. 0 push.

---

### 2026-12-17 -- ordered fix: the night composer placeholder was invisible (owner's word "For the night mode the placeholder 'Message...(Ctrl/Cmd+Enter to send)' is not readable fix that")

Re-taken before the act, live page (headless Chromium, scratch scripts in AppData\Local\Temp,
repo 0 touched by the probe): the empty-editor placeholder is a ::before painted
`color: var(--second-color)` (vditor index.css:1528 wysiwyg / :1808 ir), and this app's
dark remap (app.css body.body--dark .vditor block) sets --second-color: var(--sc-border)
= #3a3a42 -- measured computed rgb(58,58,66) on the panel rgb(47,54,61) (#2f363d):
1.09:1. Effectively invisible.

ACT: one scoped rule added after the remap block in src/styles/app.css:
body.body--dark .vditor pre.vditor-reset:empty::before { color: #c9d1db; } -- the
app's standing night-palette text token (the code-fence face), computed 7.94:1 on
#2f363d. --second-color NOT moved: its other jobs (resize handle, borders) unchanged.
Both composer pre.vditor-reset elements re-probed after: computed rgb(201,209,219);
the visible one (1172x60) shows the placeholder content; footer pixel-scan found 301
glyph pixels near #c9d1db. Day face NAMED 0 fixed: its placeholder (vditor's own
rgba(88,96,105,0.36) default) measures 1.72:1 on white -- waits its place in the
sequence.

CHECKS: gate green (vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vitest 20
files / 114 tests; vite build ok). OWED to the owner's eye: look at the empty composer
in night mode. 0 push.

---

### 2026-12-17 -- ordered UI move: the selection checkbox now shares the role-label line (owner's word "move the Checkbox above the User/Assistant to the same level ... to avoid wasting the height for nothgin")

Before (re-taken): .msg-role was flex COLUMN (app.css:242) stacking input, head,
content -- the checkbox burned its own line on every message row. 0 tests pinned the
old position (grep checkbox/msg-role in src/__tests__ answered 0).

ACT: src/components/ChatList.vue -- the <input type="checkbox"> moved INSIDE
.msg-role-head, before the <strong>; 0 DOM behavior change (same label wrap, same
:checked/toggle wiring, same head flex). No CSS edit needed: the head row already
carries display:flex align-items:center gap:6px (app.css:245).

PROOF (live page, scratch DOM probe in the real .native-list): input center and strong
center both land at 146.83 -- same line, vertically centered; 6px gap kept. Per-row
height saved: one line (~21px incl the old 8px gap).

CHECKS: gate green (vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vitest 20
files / 114 tests; vite build ok). OWED to the owner's eye: a message list with a few
items, tick one. 0 push.

---

### 2026-12-17 -- correction block: commit b2e8136 message carries a wrong count and sloppy wording

The checkbox-move landing itself is true (numstat re-taken from the commit: ChatList.vue
5 added / 5 removed; internal.md 21/0). But its commit MESSAGE read "ChatList.vue 11
added / 11 removed hmm see numstat in follow-up" -- 11/11 was written before the
numstat was re-taken and is WRONG (truth 5/5), and "hmm see numstat in follow-up" is
sloppy prose that does not belong in a message. Per the no-rewrite rule the committed
message stands; this block is its correction. Standing lesson re-earned: measure the
numstat, THEN write the message -- never after.

Also re-taken beside it: origin/main now 48bf92c -- the owner pushed the earlier 8
commits between turns, 0 push by this hand; ahead now 1.

---

### 2026-12-17 -- Select all / Unselect all join the Context menu (owner's ask "let's add a Select All/Unselect All somewhere, where will you put that, don't do it yet, just thinking", then "Your pick is right implements it")

Thinking first at his word: four options weighed (menu rows beside the consuming commands
/ shift-click ranges / controls-row buttons / a master checkbox row above the list). The
master-row idea was rejected for the reason he himself had just given -- it re-adds the
permanent line the checkbox move deleted. Pick A (menu rows, Context group) accepted.

LANDING (8 tracked paths, staged by their own paths, 0 -A):
i18n/app.ts 20 added (2 union + 9 x 2 values; pair sits beside each locale's
restoreFromContext line); useFork.ts +13/-1 (selectAll() = every item of the active
session, hidden included -- their checkboxes stand enabled and Restore can only un-hide
what is checked; unselectAll() empties the set; +2 lines on UseForkReturn -- vue-tsc
caught the missing face on the first gate run, mended before the commit); menuGroups.ts
+9 (2 rows last in Context, icons select_all + deselect, MenuHandlers pair);
MenuBar.vue +4, Header.vue +6, App.vue +3/-1 -- the pass-through chain.

TESTS: useFork.test.ts +2 pins (select all ticks [1,2] hidden included; unselect empties
and moves 0 flag); menu-bar.test.ts 5 pins re-pointed in the same commit per house rule
(Context now 4 rows x3 arrays, group count 2 -> 4, one title). Suite now 20 files /
116 tests.

ICONS PROVEN: vendored full Material Icons font, ligature audit live -- select_all and
deselect render 13px like the standing glyphs; an unknown name renders 156px literal.

CHECKS: gate green (vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vitest 20/116;
vite build ok). OWED to the owner's eye: open Context -- the two new rows and their
glyphs, and a press of Select all over a few messages. Named 0 fixed, waits its turn:
the 'Select items first' alert those commands raise is untranslated English.
0 push.

---

### 2026-12-17 -- Shift+click range select on the message checkboxes (owner's ordered ask "add the power user version with Shift + Click on the checkbox, performing the selection of items (and on unselect the reverse)")

SHAPE: ChatList.vue only. lastCheckSeq remembers the last row touched (dies with the
session id -- a range can never reach across tabs). noteShift records the shift state of
the CLICK event; the change event that follows answers no modifiers anywhere (jsdom
scratch proven: click carries shiftKey, generated change carries none), so the click
keeps it and onCheck spends it. Shift+click then applies the pressed box's new state to
the CONTIGUOUS block between the remembered row and the pressed row, inclusive, both
directions: press an unchecked box to tick the block, a checked one to untick it. Plain
clicks behave exactly as before. 0 hint line, 0 height spent, 0 i18n, 0 CSS.

TESTS: src/__tests__/shift-select.test.ts NEW -- 4 pins over the whole App mounted
attached to the document over a seeded 3-item session: plain regression, forward block,
backward block, and the reverse (shift un-ticks the whole block). Suite 21 files / 120.

TWO PLUMBING FACTS learned the hard way on the first runs, named here 0 hidden:
1. VTU's default mount stands in a DETACHED div, and jsdom runs a checkbox's activation
   (the generated input+change) only for CONNECTED elements -- first 4 pins rode a change
   event that could never fire. Probe matrix proved it: same hand-made input, silent
   inside the app subtree, obedient at document.body. mount now attaches to the document.
2. VTU trigger('click', { shiftKey }) builds an event whose shiftKey never arrives; the
   pins dispatch real window.MouseEvent instead.
Temporary debug prints used during the hunt lived in working files only and were stripped
before staging -- 0 trace in history.

CHECKS: gate green (vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vitest 21/120;
vite build ok). OWED to the owner's eye: in the browser -- click row 1, Shift+click row
4 (the block ticks), Shift+click a checked row (the block unticks). 0 push.

---

### 2026-12-18 -- composer footer overflow: the 50vh cap finally gets a bar (owner's ordered ask: "check whether ScopedChat2 is impacted by the assistant-footer overflow defect just fixed in NoteNode, and if so fix it there")

IMPACTED: yes -- the same shape as NoteNode's assistant composer, and the sibling fix is
NoteNode `68f04d9` (bar on the footer + bounded max-height with overflow-y:auto on the editor
mount inside it). Both rules were read whole first:

- `.native-composer` (`src/styles/app.css:563-577`) caps the footer with `max-height: 50vh`
  (:576) and carries **0 overflow line** -- a cap with no bar.
- `.vditor-composer-vditor` (:598-606), the footer's Vditor mount (VEditor.vue's default
  `mountClass` at :41, rendered at :196), carries **0 max-height and 0 overflow line**.

Its height is content-driven; the vendor `.vditor-reset { overflow: auto }`
(`public/vditor/dist/index.css:825-834`, the `auto` at :830) scrolls only a BOXED height and
the mount has none, so a long draft grew the mount past 50vh and -- visible overflow paints
past its box -- the spill landed outside the footer's edge. Machine proof the pins below
catch the defect rather than decorate it: a node read of `git show HEAD:src/styles/app.css`
answered `overflow-y: auto` = false in BOTH blocks before this commit.

THE FIX (1 tracked path): an append-only dated block at the tail of `src/styles/app.css`
(1471 -> 1514 lines, 43 added / 0 removed, 0 standing line rewritten, numstat proof). It adds
`overflow-y: auto` to `.native-composer` and `max-height: calc(50vh - 13px); overflow-y: auto`
to `.vditor-composer-vditor`. Both new rules sit AFTER the standing ones at the same 0,1,0
specificity, so the later rule wins and **0 `!important` was needed**. The 50vh cap, both
min-heights, every padding and the Send row stand untouched.

THE 13px, taken from this file's own numbers -- 0 copy of NoteNode's 12px. box-sizing is
border-box app-wide (`quasar.css:3-5` `*, *:before, *:after { box-sizing: inherit }` fed by
:20-21 `html, body { box-sizing: border-box }`; app.css carries 0 box-sizing line of its own),
so the footer's 50vh BOX spends its 1px `border-top` (:568) plus its `padding: var(--sc-pad)`
= `6px 8px` (:40 -- 6 top + 6 bottom = 12). Inner content area = 50vh - 13px; the mount cap is
set to exactly that. The mount then spends its own 12px padding + 2px border (:601-602) before
its text starts -- stated, 0 moved. With the drop hint showing (`.composer-drop-hint` takes
flex-basis 100% and `gap: var(--sc-gap)` :566 adds a 6px ROW gap once the footer wraps) the
footer rows can exceed 50vh together -- the footer's own bar answers that case.

TESTS: `src/__tests__/composer-overflow.test.ts` NEW, 2 pins -- one per rule, each asserting
the cascade carries the cap AND a bar. Suite 21 files / 120 tests -> **22 files / 122 tests**.
Why a stylesheet read rather than a mounted render, and why from disk: this suite has 0 CSS-read
pin of its own (jsdom reads no CSS -- `menu-bar.test.ts` names it; `vitest.config.ts` says
"tests assert DOM/behavior, not styles"), and a mounted render cannot see max-height or
overflow at all. Two idioms were probed and rejected in the open: `../styles/app.css?raw`
returned a string of LENGTH 0 (Vitest stubs CSS imports -- its `css` option stands off and this
config never turns it on; 0 config was flipped to feed one test), and
`new URL('../styles/app.css', import.meta.url)` threw "The URL must be of scheme file" under
jsdom. The pin therefore reads the file from the repo root with `node:fs` -- the same file
`main.ts:11` imports last, after quasar.css and vditor's own css.

CHECKS: gate green (vue-tsc 0; eslint 0 errors / 7 pre-existing warnings; vitest 22 files /
122 tests; vite build ok). 0 CR added: app.css carried 1120 CR bytes before and 1120 after --
it is a mixed-EOL file as committed, and the 43 new lines carry 0 CR; the new suite carries 0
CR and 0 non-ASCII (app.css's 6 pre-existing non-ASCII lines stand untouched). OWED to the
owner's eye, 0 fixed here: `overflow-y: auto` computes overflow-x visible -> auto (the lesson
this file already recorded for the menu panel at app.css:1006-1020), so a very narrow viewport
could draw a horizontal bar on the composer -- 0 measure taken, jsdom reads no CSS. The inline
edit box was inspected and NOT touched: it lives inside `.native-list` (:228-234, the bar at
:231), which already carries `overflow-y: auto`, and it carries 0 vh cap of its own -- a
different situation, 0
defect claimed. 0 push.

---

## Verifier commands

```bash
npx vue-tsc --noEmit   # → exit 0
npx eslint .           # → 0 errors
npx vitest run         # -> 22 files / 122 tests (re-taken 2026-12-18; the line stood 20/114, stale the same way 2c1e326 corrected 75/75)
npx vite build         # → dist/ succeeds
```
