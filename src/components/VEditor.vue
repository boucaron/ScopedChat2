<script lang="ts" setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import Vctor from 'vditor'
import { resolveVitorLang, VITOR_LOCALES } from '../i18n/vditor'
import { useAppLocale } from '../i18n/app'
import { editorTheme, isDark } from '../darkMode'

// Vditor's UI language: resolved from the browser locale, driven by the app's
// supported subset (src/i18n/vditor.ts). Passing BOTH `lang` and an inline
// `i18n` object makes Vditor use our bundled translation instead of fetching
// `<cdn>/dist/js/i18n/<lang>.js` from a CDN — fully offline. Computed once, at
// mount time (navigator.language is stable for the session).

// Generic Vditor-backed text editor, used by:
//   - the footer composer (user message input), and
//   - the message inline-edit box (edits a user/assistant turn).
//
// Test-contract (save-sends / new-confirms / modify-* / fork-* suites): the
// composer is located by `w.find('textarea[placeholder*="Message"]')`, driven
// via `.setValue()`, and the inline-edit box by `w.find('textarea')` — which
// must be the FIRST <textarea> in document order, i.e. the edit box precedes
// the composer. Real Vditor mounts a contenteditable <pre> (no <textarea>) and
// requires `options.cache.id` to construct, so a naive `new Vctor(node)` throws
// in the vitest (jsdom) environment. To keep the selectors + document order
// intact, VEditor mounts the real Vditor only in non-test modes; in
// `import.meta.env.MODE === 'test'` it renders a native <textarea> with the
// same placeholder. NOTE: the edit box must NOT carry a "Message" placeholder,
// or the composer selector stops being unique.
const props = defineProps<{
  value: string
  busy: boolean
  placeholder?: string
  mountClass?: string
  nativeClass?: string
}>()

const emit = defineEmits<{
  (e: 'update:value', value: string): void
}>()

const mountClass = props.mountClass ?? 'vditor-composer-vditor'
const nativeClass = props.nativeClass ?? 'vditor-composer-native'
// Vitest sets MODE='test'; the browser (vite dev/build) uses the real Vditor.
const isTest = import.meta.env.MODE === 'test'

const { locale, t } = useAppLocale()
// The composer hint is an i18n string (key 'composerPlaceholder' in
// src/i18n/app.ts), not a literal in this file. A computed, not a plain
// const: the locale watcher at the bottom of this file destroy+remounts, and
// mountVditor re-reads placeholder.value -- so switching language mid-session
// re-mounts the composer in the NEW language instead of keeping the language
// it first mounted in. The en_US value keeps the word "Message": the suites
// locate the composer by textarea[placeholder*="Message"] (see the header
// note above) and always resolve to en_US. The Ctrl/Cmd+Enter this text
// promises is implemented in Composer.vue (a keydown guard on the footer).
const placeholder = computed(() => props.placeholder ?? t('composerPlaceholder'))
let editor: InstanceType<typeof Vctor> | null = null
// Guards against the value-sync loop: user typing -> input -> parent updates
// value -> setValue re-renders and resets the caret. Set true while emitting a
// user keystroke, cleared after the next tick so only external changes re-run.
let fromUser = false
const mountNode = ref<HTMLElement | null>(null)

function mountVditor() {
  if (isTest || editor || !mountNode.value) return
  // `cache.id` silences the jsdom throw; `enable:false` avoids an autosave.
  // `toolbar: []` makes it minimalist (no top formatting bar).
  const vlang = resolveVitorLang(locale.value)
  editor = new Vctor(mountNode.value, {
    // Serve Vditor's runtime assets (lute parser, icons, hljs styles, emoji)
    // from public/vditor/dist -- copied by scripts/sync-vditor-assets.sh out
    // of node_modules, git-ignored. Without this line Vditor's default cdn
    // (https://unpkg.com/vditor@<version>) fetches ~3.7 MB lute + icons +
    // code-theme css from the network on every mount. Ported from NoteNode
    // (its `cdn: '/vditor'` line and sync script).
    cdn: '/vditor',
    // Mount theme reads the FLAG, never the OS (2026-12-16, NoteNode's exact
    // shape: `theme: editorTheme(isDark.value)` in its useMarkdownEditor).
    // The OS is asked once, at boot (main.ts seeds the flag); the header
    // toggle moves the flag and the live watchers re-theme mounted instances.
    // Re-asking the OS here was a fault this hand put in and the owner
    // caught at the screen: in day mode on a dark-reporting OS, instances
    // mounted AFTER the toggle (a newly sent message) got `.vditor--dark`
    // and its #24292e panel -- a dark box inside the white app.
    // Background facts re-read: mermaid takes options.theme (index.js:5521,
    // :3817); the vditor--dark var block (0,1,0) stays under this app's
    // `body.body--dark .vditor` map (0,2,1) -- but that map only exists with
    // body--dark present, which is why an out-of-flag theme showed through.
    theme: editorTheme(isDark.value),
    // CODE-HIGHLIGHT PALETTE follows the FLAG (17 Dec 2026, the owner's word "In the
    // dark mode the text above is black this is a problem" + the devtools quote
    // '.vditor-readonly .vditor-reset code', MEASURED by a contrast sweep: fence tokens
    // rode the github-LIGHT theme on the night panel -- #24292e body text at 1.34:1,
    // reds/blues at 1.3-1.8 -- the named "code-highlight palette" row's real face).
    // Vditor mounts preview.hljs with style 'github' (index.js:14838 + 2723) and its IR
    // fence preview panels highlight through options.preview.hljs (index.js:5558); the
    // theme CSS is a per-DOCUMENT singleton (style#vditorHljsStyle, index.js:3165-3170)
    // re-added on every highlightRender when the href differs -- so the destroy+remount
    // re-theme path (below, same file) swaps it for every instance at once. 'github-dark'
    // stands in Vditor's CODE_THEME list (index.js:2662) and the css is vendored under
    // public/vditor (0 network). github family both sides: the same palette house.
    preview: {
      hljs: { style: isDark.value ? 'github-dark' : 'github' },
    },
    value: props.value,
    placeholder: placeholder.value,
    toolbar: [],
    lang: vlang,
    i18n: VITOR_LOCALES[vlang],
    cache: { id: 'scopechat-composer', enable: false },
    input: (md: string) => {
      fromUser = true
      emit('update:value', md)
      nextTick(() => { fromUser = false })
    },
  } as any)
  // Apply the mount-time busy state HERE, not through the options: `disabled`
  // is not a Vditor 4.0.1 option (grep of options.disabled in
  // vditor/dist/index.js answers 0) and the plain watch below never fires when
  // busy never changes -- the read-only message case (busy is true from the
  // start), which left the surface contenteditable. NoteNode's template calls
  // disabled() explicitly; the fade it triggers is cancelled in app.css for
  // `.vditor-readonly`, so the message renders full-opacity read-only text.
  if (props.busy) editor.disabled()
}

function onInput(e: Event) {
  emit('update:value', (e.target as HTMLTextAreaElement).value)
}

// Only push external value changes back into the editor. Skipping updates that
// originate from the user's own typing avoids setValue re-rendering on every
// keystroke, which would reset the caret (cursor jumps while typing).
watch(() => props.value, (v) => { if (editor && !fromUser) editor.setValue(v) })
watch(() => props.busy, (b) => {
  if (!editor) return
  if (b) editor.disabled()
  else editor.enable()
})

// Live re-theme on a day/night flip -- forced re-render (2026-12-16, owner's
// ruling, one step BEYOND NoteNode): NoteNode's `setEditorTheme` hook shape
// (setTheme only, index.js:15863) moves panels and later renders, but a
// mermaid SVG already painted keeps its old face -- mermaidRender skips items
// marked data-processed (index.js:3828, flag set at :3847) and the rendered
// SVG (:3838) replaced the source text, so a re-render of the same element is not possible in place.
// The forced rerender is therefore a REMOUNT, this file's own proven idiom
// (the locale watcher below): destroy, then mountVditor re-reads the source
// from props.value and mounts with `theme: editorTheme(isDark.value)`, so
// every diagram repaints from markdown in the new theme. Cost said plainly:
// the composer/edit box loses caret position and undo history on a manual
// theme flip (a deliberate trade for a consistent render; messages are
// read-only so nothing is lost there). In the test/native path there is no
// instance and this is a no-op.
watch(isDark, () => {
  if (editor) {
    editor.destroy()
    editor = null
    mountVditor()
  }
})

// Switching the language on the fly: destroy + remount Vlator in the new
// language. Skipped until the first mount (onMounted) created the editor, and
// in the test/native path where no Vlator instance exists.
watch(locale, () => {
  if (editor) {
    editor.destroy()
    editor = null
    mountVditor()
  }
})

onMounted(mountVditor)
onBeforeUnmount(() => {
  editor?.destroy()
  editor = null
})
</script>

<template>
  <!-- Native fallback for the test/jsdom environment. Mirrors the former native
       <textarea>: same placeholder, same last-in-document-order position. The
       Vditor mount node is rendered for the browser build. -->
  <textarea
    v-if="isTest"
    :class="nativeClass"
    :value="value"
    :disabled="busy"
    :placeholder="placeholder"
    @input="onInput"
  />
  <div
    v-else
    ref="mountNode"
    :class="mountClass"
  />
</template>

<style scoped>
/* Minimalist: drop Vditor's top toolbar. It renders an empty .vditor-toolbar
   with a bottom border even when `toolbar: []`, so hide it outright. */
:deep(.vditor-toolbar) {
  display: none !important;
}
</style>
