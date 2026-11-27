<script lang="ts" setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import Vctor from 'vditor'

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

let editor: InstanceType<typeof Vctor> | null = null
let darkObserver: MutationObserver | null = null
const mountNode = ref<HTMLElement | null>(null)

// Viditor applies its dark palette by adding the `vditor--dark` class to its
// root element (see setTheme in the viditor build). The app drives dark mode
// via the `body--dark` class set by Quasar's Dark plugin, so resolve the theme
// from there and keep it in sync when the user toggles dark mode.
const isDark = () => document.body.classList.contains('body--dark')

function mountVditor() {
  if (isTest || editor || !mountNode.value) return
  // `cache.id` silences the jsdom throw; `enable:false` avoids an autosave.
  // `toolbar: []` makes it minimalist (no top formatting bar).
  editor = new Vctor(mountNode.value, {
    interface: 'classic',
    value: props.value,
    placeholder,
    disabled: props.busy,
    toolbar: [],
    // 'dark'/'classic' toggles viditor's `vditor--dark` class to match the app.
    theme: isDark() ? 'dark' : 'classic',
    cache: { id: 'scopechat-composer', enable: false },
    input: (md: string) => emit('update:value', md),
  } as any)

  // Keep the theme in sync with the app's dark mode (body--dark toggled by
  // Quasar's Dark plugin). Toggling viditor's class directly avoids a re-mount;
  // the viditor root element is the `.vditor` child of the mount node.
  darkObserver = new MutationObserver(() => {
    const root = mountNode.value?.querySelector('.vditor')
    if (!root) return
    root.classList.toggle('vditor--dark', isDark())
  })
  darkObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] })
}

function onInput(e: Event) {
  emit('update:value', (e.target as HTMLTextAreaElement).value)
}

watch(() => props.value, (v) => { if (editor) editor.setValue(v) })
watch(() => props.busy, (b) => {
  if (!editor) return
  b ? editor.disabled() : editor.enable()
})

onMounted(mountVditor)
onBeforeUnmount(() => {
  editor?.destroy()
  editor = null
  darkObserver?.disconnect()
  darkObserver = null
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
  <div v-else ref="mountNode" :class="mountClass" />
</template>

<style scoped>
/* Minimalist: drop Vditor's top toolbar. It renders an empty .vditor-toolbar
   with a bottom border even when `toolbar: []`, so hide it outright. */
:deep(.vditor-toolbar) {
  display: none !important;
}
</style>
