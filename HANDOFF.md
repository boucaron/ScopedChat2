# ScopedChat2 handoff (written 2026-12-17 09:06, session end -- NOT committed, owner's call)

State re-taken at writing: ScopedChat2 HEAD df1afc1, `## main...origin/main [ahead 3]`, 0 dirty
tracked path, 1 untracked (this file), 63 commits, 69 tracked files, checks green (vue-tsc 0, eslint
0 errors / 7 pre-existing no-explicit-any warnings, vitest 18 files / 89 tests, vite build ok).
NoteNode HEAD 4ee812a on `master`, 1,450 commits, clean tree, 0 remote configured (`git remote -v`
empty), its gate green at logs/gate/20261217-084512.

## DONE this session (all local, 0 pushed)

ScopedChat2, 3 commits:
1. 898fbae -- the 3 hardcoded strings joined i18n (ChatList 'Modify' -> t('modify'); LanguageSwitch
   aria-label -> the dead key 'languageLabel'; VEditor composer placeholder -> 'composerPlaceholder'
   through a computed, so the locale watcher re-mounts in the new language). 18 new table lines x 9
   locales + 2 AppKey lines in src/i18n/app.ts. en 'modify' stays exactly 'Modify' and the en
   placeholder stays verbatim -- 11 selector lines `textarea[placeholder*="Message"]` in 6 suites.
2. 75ddcc1 -- Ctrl/Cmd+Enter really sends: keydown guard on the composer footer in Composer.vue
   (@keydown.ctrl.enter.prevent + @keydown.meta.enter.prevent -> trySend(), guard identical to the
   Send button's `busy || !msgInput.trim()`). Not on <VEditor>: fragment root. Vditor is safe: every
   Enter branch is gated on !isCtrl (dist/index.js:4495, Enter at :6848/:10396/:10501/:11069). New
   suite src/__tests__/ctrl-enter-sends.test.ts, 5 tests; negative control run then reverted.
3. df1afc1 -- dark-mode row N1 copied FROM NoteNode: `transition: background-color 0.3s, color 0.3s`
   over 15 selectors in src/styles/app.css (:36 comment, rule :58-74), 40 added / 0 removed,
   605 -> 645 lines. The file carried 0 transition before. border-color still snaps (NoteNode's
   list is 2 properties); 0 transition added inside Vditor internals; button:hover now fades 0.3s too;
   0 prefers-reduced-motion guard (NoteNode carries none).
docs/internal.md carries one dated section per change (now 372 lines; the N1 section is at :326).

NoteNode, 1 write + 1 revert: 395aa98 extended the read-only fade cancel to the two note editors
(style.css +35 lines) and was REVERTED at the owner's word "Revert the last commit on NoteNode
immediatly !" -- 4ee812a; style.css re-reads 154 lines, byte-identical to 858442f, STATE.md 532 lines,
gate green. Both commits stand in history; 0 line of 395aa98 survives in the tree.

WHY THE NOTE NODE ACT HAPPENED: the ask read "align the dark mode of NoteNode to ScopedChat2" and was
acted on in that direction; the owner then said the copy runs NoteNode -> ScopedChat2. Direction fixed:
NOTE NODE IS THE SOURCE, ScopedChat2 IS THE TARGET.

## REMAINS

A. THE LIVE JOB -- reuse NoteNode's top menu bar in ScopedChat2. Recommended shape (ruled 0 yet):
   native render, NoteNode's model.
   - NoteNode side, measured: MenuItem/MenuGroup data model (src/models/MenuModel.ts:9, :11-46,
     :48-52); one renderer two variants (MenuList.vue bar :12-76 with q-btn-dropdown + q-list/q-item +
     <q-menu hover> submenu at :55; drawer :102-157 with q-expansion-item); rendered by
     BrowseChrome.vue:35 (bar, class="gt-sm" -- hidden below 1024px) and :51-61 (q-drawer, 260px);
     0 CSS of its own (grep -c "menu" src/style.css answers 0); 6 groups / 30 rows + 9 submenu
     children; 11 of 30 rows carry disable(); 0 keyboard key on any row (global Alt layer lives in
     useShortcuts.ts:85-120); tests pin group order + counts (useMenu.test.ts:229, :264, :350-367;
     useMenuGreyouts.test.ts:94; BrowseChrome.test.ts:349).
   - ScopedChat2 side, measured: Header.vue is 184 lines with 10 buttons (8 with visible text --
     New, Clear, Fork, Fork selection, Remove from context, Restore from context, Export, Import --
     plus icon-only dark toggle and gear), plus the language select and a hidden file input.
     main.ts:28 registers 0 Quasar component but q-icon; test.setup.ts:8 installs Quasar with 0
     `components`, so q-btn-dropdown/q-menu/q-list/q-item would NOT resolve under mount(App) in
     vitest -- a Quasar-component menu is untestable here without touching test.setup.ts too. Hence
     the recommendation: reuse the MODEL and the grouping, render native.
   - Slice 1 (recommended first, 0 part built yet): new src/ui/menuModel.ts + src/ui/menuGroups.ts
     (Session / Context / View) + src/components/MenuBar.vue (native: button + panel, aria-expanded,
     role=menu / menuitem, disable() -> :disabled); Header.vue sheds the 8 text buttons; ~25 lines in
     src/styles/app.css keyed to --sc-* (the N1 transition already covers them); ~6 new i18n keys x 9
     locale files; re-point 6 test click sites (fork-session-switch.test.ts:71, :76, :81, :96;
     new-confirms.test.ts:48, :62; fork-carries-whole-session.test.ts:54) and add one test pinning
     group order + rows. 0 package.json change, 0 test.setup.ts change. Checks: vue-tsc / eslint /
     vitest / vite build.
   - Slice 2: Day/Night + the 9-locale language select move into View as NoteNode has them.
   - Slice 3: the mobile surface (NoteNode: bar hidden < 1024px + drawer + q-expansion-item;
     ScopedChat2 today: .native-header flex-wrap only).
   - Open taste items untouched from the earlier cross-check: code-highlight keeps the github-light
     palette in dark mode in BOTH apps; callout subtypes are flattened to one accent here
     (src/styles/app.css:343 ::before). 0 keyboard shortcut layer exists here beyond Ctrl/Cmd+Enter.
B. N2, recommended and 0 started: the contrast audit NoteNode writes as measured ratios
   (1.20:1 broken -> 8.30:1 fixed, NoteNode style.css:80-98) against this app's pairs --
   --sc-fg on --sc-item-bg, --sc-muted on --sc-page-bg and on --sc-item-bg, --sc-muted on
   --sc-item-bg; 0 ratio is measured in this repo today (grep WCAG/contrast answers 0).
C. The browser reading owed for N1: computed 0.3s fade in both faces, and what the flip does to a
   live composer. No vite dev server and no 9224 door were up this stop (curl -m 4 answers 000 at
   5173/5174 and 9224). 0 browser act taken.
D. 3 commits ahead of origin/main, 0 pushed -- push is the owner's word only.
E. HANDOFF.md itself: untracked, owner decides delete or commit; 0 hand commits it unprompted.
F. NoteNode side, named and 0 fixed there: a read-only NOTE editor still paints at opacity 0.3 with
   cursor not-allowed (vendor rules dist/index.css:1523-1526 and :1803-1806; disabled() called at
   noteReadOnly.ts:96 and useHistoryPreview.ts:121; the cancel is History-only at style.css:121-125);
   and 5 stale claims recorded in NoteNode STATE.md section 51 (noteReadOnly.ts:14 quotes 3.11.3
   against an installed 4.0.1; style.css:88/:115 name the import order as main.ts:15 then :17 while it
   is :30 then :32; useHistory.test.ts:2181 claims the cancel is History-only; TagPickerBar.vue:41
   claims the app never turns Quasar dark mode on against Dark.set(true) at useLayoutPanels.ts:311 and
   quasar/src/plugins/dark/Dark.js:41-42; useMarkdownEditor.ts:174 still says "always 'classic' at
   mount"). NoteNode rows ruled 0 copy: setTheme-in-place (this app's destroy+remount is an owner
   ruling of 16 Dec for mermaid), my-app-dark/my-app-day dual key + PrimeNG tokens, the explicit-id
   read-only scope, the menu test depth (NoteNode 5 dark rows, here 9 in darkMode.test.ts).

## HOUSE NOTES FOR THE NEXT HAND

- ScopedChat2 HAS a remote (origin boucaron/ScopedChat2); 3 commits sit unpushed. Push = owner's word.
- NoteNode has 0 remote. Its ledger is docs/STATE.md (append a new numbered section, never rewrite a
  committed one); its gate is `bash scripts/gate.sh frontend|backend` writing logs/gate/<stamp>.
- ScopedChat2 ledger is docs/internal.md, one dated `###` section per change, inserted BEFORE the
  `## Verifier commands` block. Its verifier block still reads "75/75" -- stale committed text; the
  re-taken counts are 18 files / 89 tests.
- Checks here: npx vue-tsc --noEmit; npx eslint .; npx vitest run; npx vite build.
- Tests mount App with the Quasar plugin only; q-icon is unresolved in jsdom, so suites match by
  visible text or aria-label -- keep every label a suite matches verbatim, or re-point the suite in
  the same commit.
- Vditor 4.0.1 measured: options `interface` and `disabled` do not exist; default mode ir
  (dist/index.js:14829); options.keydown is called at :9684 for ir :12178 / source :12808 /
  wysiwyg :15251; `cache: { id, enable: false }` is set here.
- House rules that held all session: ASCII, stage by path, 0 `-A`, append-dont-rewrite in docs, never
  inherit a number, ordered work commits without an ask, tags/branches/merges/pushes need his word.
- One more measured note: the earlier claim "Header.vue 219 lines" was wrong -- it is 184 lines.

## SESSION 2 (2026-12-17, later) -- slices 2 + 3 COMMITTED; a NEW ORDER opened: ALIGN THE BAR STYLE TO NOTE NODE

State at this stop, re-taken: HEAD bc4534a, `## main...origin/main [ahead 6]`, 0 dirty tracked
path, HANDOFF.md untracked (this file). Checks green at 19 files / 98 tests. 0 push taken.

### DONE this session (committed, all local)
- f5d58e0 -- slice 1 (native MenuBar, Session/Context/View, 8 text buttons out of Header).
- 260ebd6 -- slice 2 + slice 3 in ONE commit (they share Header/MenuBar/app.css/pin suite):
  Day Mode + Night Mode rows and the Language opening (9 native-name children) in View;
  LanguageSwitch.vue git-rm'd; variant="drawer" MenuBar + toggle/backdrop/260px aside in
  Header below 1023.98px; 2 new keys x 9 locales; suite now 19 files / 98 tests.
- bc4534a -- ledger correction block (ahead 5 at landing; 6 now).
- docs/internal.md carries three dated sections + the correction block (573 lines).
- Findings named in the ledger, 0 fixed: 'darkMode' and 'languageLabel' keys carry 0 consumer;
  swipe-open 0 built; drawer re-mounts fresh (v-if); Escape closes menus not drawer.

### THE LIVE ORDER (the owner's word verbatim): "There are various differences on the menubar
### for the style (size, alignment and so on): align based on NoteNode" -- MEASURED, 0 WRITTEN.

Measurements taken this stop (all re-read, citable):
- Both apps run Quasar 2.36.0 (NoteNode package.json:25 pins it; ScopedChat2 ^2.35.6 resolves
  to installed 2.36.0) -- ScopedChat2's own node_modules/quasar/dist/quasar.css is the table.
- QBtn size="sm" = font-size 24px inline (src/composables/private.use-size/use-size.js:2-9,
  applied at src/components/btn/use-btn.js:114; passed through by QBtnDropdown.js:308).
- quasar.css: .q-btn :379-393 (transparent bg, border 0, font 14px, UPPERCASE, weight 500,
  padding 4px 16px, min-height 2.572em); .q-btn--dense :472-475 (padding 0.285em, min-height
  2em); .q-btn--round :460-465; .q-btn--dense.q-btn--round :476-480; dense .on-left 6px
  :481-483; .q-item min-height 48px padding 8px 16px :2848; .q-item--dense /
  .q-list--dense>q-item min-height 32px padding 2px 16px :2944; .q-pa-xs 4px :11279;
  .text-caption 12px / weight 400 :11858; .q-gutter-sm children margin 8px :9922-9931;
  .q-toolbar__title flex 1 1 0% :6031 (that is WHY NoteNode's menus sit at the RIGHT);
  .q-menu :3322 (width max-content, max-height 65vh, overflow auto, radius 4px, shadow
  0 1px 5px umbra / 0 2px 2px penumbra / 0 3px 1px -2px ambient; --q-shadow-color #000 ->
  rgba(0,0,0,.2/.14/.12); dark variant --q-dark-shadow-color #fff); hover overlay =
  q-focus-helper currentColor at opacity 0.15 :12196-12201; .q-icon 1em inherits font-size.
- QBtnDropdown.js: main button FORCED round:false (~:286-293) + a SEPARATE arrow button
  (arrow_drop_down) ~:300-316 -- so NoteNode's bar pills are NOT 50% round; their corners come
  from NoteNode's own Vite-template button{} rule (src/style.css:36-42: border-radius 8px,
  transparent 1px border) because .q-btn declares no border-radius.
- NoteNode bar look, computed: 24px UPPERCASE labels, weight 500, transparent bg, 0 border,
  radius 8px, dense padding 0.285em (~6.8px), min-height 48px, icon inherits 24px, 8px between
  buttons, arrow glyph beside each. Panel: content width, rows 4px padding / 32px tall / 12px
  NORMAL-case text weight 400, transparent rows, Quasar triple shadow. Drawer (q-expansion
  habit): ~body-size NORMAL-case labels, rows 2px 16px padding / 32px tall.

STILL TO WRITE (the whole act, none started):
1. src/styles/app.css -- a dated ALIGNMENT block appended: .native-header .menu-group-btn
   (font 24px, line-height 1.715em, padding 0.285em, min-height 2em, radius 8px, transparent
   bg, border 0, 6px icon gap); .menu-bar gap 8px; .menu-panel (width max-content, 0 min-width,
   0 padding, 0 gap, max-height 65vh, overflow-y auto, the Quasar triple shadow + a
   body.body--dark line swapping to rgba(255,255,255,.2/.14/.12)); .menu-panel rows (padding
   4px, min-height 32px, 12px, weight 400, text-transform NONE, transparent, 0 border, 0
   radius; hover color-mix(in srgb, currentColor 15%, transparent)); .menu-drawer overrides
   (group headers + rows per the drawer row above); the slice-1 border-triangle rules
   .menu-caret / .menu-caret-right die in this block (0 leftovers).
2. src/components/MenuBar.vue template -- group q-icon drops size="16" (inherits); caret spans
   become <q-icon name="arrow_drop_down">; keep size="16" on ITEM icons (faithful for bar rows;
   drawer approximates -- name it). RULING THIS HAND MADE: submenu PARENT rows DO carry the
   arrow glyph (NoteNode's bar parents carry none because they open on hover; native opens on
   press -- the affordance is a named deviation, restackable).
3. src/components/Header.vue -- <div class="spacer" /> before <MenuBar> (the .native-header
   .spacer flex rule already exists) = the q-toolbar__title right-alignment mirror.
4. Run the four checks (expect: 19 files / 98 tests unchanged -- suites match text/roles, 0
   CSS), grep the built CSS for the new rules as proof, numstat + CR + non-ASCII measures, one
   dated ASCII docs/internal.md section citing the quasar.css line numbers above, commit by
   path. 0 push. Named deviations for the ledger: one button vs NoteNode's button+arrow split;
   drawer icons 16 vs inherited; dark panel bg is the --sc-* token vs Quasar #fff; 0 swipe.
5. Still open beside it: row C browser reading (bar look NOW changed -- an even stronger reason
   for the owner's eye), rows 3/5/6/8 from the table session (N2, dead keys, hover, HANDOFF.md,
   verifier "75/75" staleness).

## CLOSE NOTE (2026-12-17, appended when the owner ordered this file committed -- append-only,
## the text above stands as written at 10:03)

- THE LIVE ORDER (align the menubar to NoteNode) IS WRITTEN: 769e419 + three same-day fixes
  3d56f91 / 6e4e6a2 / a34cdc0; then i18n fixes 8bc21b0 ('Enlever du contexte'), b7fbbc7
  ('De river' fork), 7d9b427 (roleUser/roleAssistant x 9 locales) and the rule ff5b3cf (commit
  messages: one line, no babble). Each has its dated section in docs/internal.md -- READ THAT,
  not the plan lines above.
- MEASUREMENT ERROR SUPERSEDED: the "QBtn size sm = 24px" line in STILL TO WRITE above is
  WRONG -- QBtn/QBtnDropdown ride use-btn.js defaultSizes (xs 8, sm 10, md 14...): the bar pill
  is 10px. Proven by the owner's browser (style attribute font-size: 10px) and a scratch jsdom
  mount. See docs/internal.md, CORRECTION of 17 Dec.
- State at this close (re-taken): HEAD 7d9b427, [ahead 14] before this file joins; this commit
  makes 15. 0 pushed. Owner's eye still owed (row C): the bar at 10px, inward-opening panels.

## SESSION 3 CLOSE (2026-12-17 10:57, written at the owner's order; this file stays UNCOMMITTED
## per his word -- do not commit it; state re-taken: HEAD 0466c8a, [ahead 22], 0 pushed)

DONE this session -- 12 commits, all local, checks green at every landing (vue-tsc 0, eslint
0 errors / 7 pre-existing warnings, vitest 19 files / 98 tests, vite build). Each has a dated
section in docs/internal.md -- READ THAT, 0 numbers here are to be inherited.

- Menubar aligned to NoteNode (the live order): 769e419 (alignment block + q-btn__content row
  spans + arrow_drop_down glyphs + Header spacer) + 3 owner-prompted fixes: 3d56f91 (10px pills,
  not 24px -- QBtn size rides use-btn.js defaultSizes), 6e4e6a2 (0 panel clip: Language flyout
  opens again), a34cdc0 (panels open inward: .menu-panel right:0, .menu-sub right:100% -- 0
  display scrollbar).
- Rule ff5b3cf: commit messages one line, no babble.
- i18n: 8bc21b0 fr 'Enlever du contexte'; b7fbbc7 fr fork 'De river' (with accent in the code);
  7d9b427 roleUser/roleAssistant x 9 locales (ChatList roleLabel; 2 test pins re-pointed);
  7c2e8a4 settings labels + tooltips (3 tip keys x 9); 5d02431 'Endpoint URL' x 9; 14aaf5f
  'Model (required)' + capitalized es/fr/pt/ru; 138d1af dialog 546 -> 720px; f799a64 model
  input flex-grow 2; 94b0cb6 tipOpenaiMode says unchecked = llama.cpp default; 0466c8a that
  tooltip now two lines (\n seam).

REMAINS (nothing started, in order of the owner's likely next word):
1. Row C -- the owner's browser eye on the new bar: 10px pills, inward panels, left-opening
   Language flyout, drawer. jsdom cannot see layout; several fixes were closed by his eye.
2. Named findings awaiting a word: fr :299 'Restaurer du contexte' reads odd; 'system' role
   passes untranslated; thinking-state words (sending)/(receiving) are raw enum; my non-en
   tooltip/label phrasings are overrulable by the owner's word.
3. Open from the table session: N2 contrast audit (ratios, NoteNode-style); dead keys
   ('darkMode','languageLabel'); code-highlight palette taste item; verifier block's stale
   "75/75" (re-taken truth: 19 files / 98 tests).
4. Push: 22 commits ahead of origin/main -- the owner's word only.
5. This HANDOFF.md is MODIFIED-TRACKED, uncommitted by order; the next hand leaves it so until
   the owner says otherwise, and re-takes all numbers itself.
