<script lang="ts" setup>
import { ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import Vctor from 'vditor'
import { resolveVitorLang, VITOR_LOCALES } from '../i18n/vditor'
import { useAppLocale } from '../i18n/app'
import { PREFERS_DARK_QUERY, editorTheme, isDark, prefersDarkAtBoot } from '../darkMode'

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

const placeholder = props.placeholder ?? 'Message… (Ctrl/Cmd+Enter to send)'
const mountClass = props.mountClass ?? 'vditor-composer-vditor'
const nativeClass = props.nativeClass ?? 'vditor-composer-native'
// Vitest sets MODE='test'; the browser (vite dev/build) uses the real Vditor.
const isTest = import.meta.env.MODE === 'test'

const { locale } = useAppLocale()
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
    // NoteNode's option line reused, whole mapping (2026-12-16): vditor
    // renders mermaid (and smiles/chart/mindmap previews) with
    // `mermaidRender(panel, cdn, options.theme)` (processCodeRender,
    // vditor/dist/index.js:5521) and only `theme === 'dark'` sets mermaid's
    // own `config.theme = 'dark'` (:3817). NoteNode answers the question per
    // mount through `editorTheme(isDark)` with the flag set by
    // `prefersDarkAtBoot`; this app runs the same pair, so a night-OS reload
    // mounts night mermaid and a day-OS reload mounts classic -- the
    // as-expected repaint seen in NoteNode. Cost at init: only the
    // `vditor--dark` class (setTheme.ts, :7053-7061, no fetch); its variable
    // block (0,1,0) stays under this app's `body.body--dark .vditor` map
    // (0,2,1), so --sc-* colors still win.
    theme: editorTheme(prefersDarkAtBoot(() => window.matchMedia(PREFERS_DARK_QUERY))),
    value: props.value,
    placeholder,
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

// Live re-theme on a day/night flip (NoteNode's `setEditorTheme` hook shape,
// `useMarkdownEditor.ts:143-145`): Vditor.prototype.setTheme (index.js:15863)
// updates options.theme AND the vditor--dark class, so panels move at once
// and any later mermaid/code preview render uses the new face. Already-
// rendered diagrams repaint on the next mount -- the same limit NoteNode has.
watch(isDark, (v) => {
  editor?.setTheme(editorTheme(v))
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
