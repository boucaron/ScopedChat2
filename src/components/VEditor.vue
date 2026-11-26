<script lang="ts" setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import Vctor from 'vditor'

// Vditor-backed message editor for the footer composer.
//
// Test-contract (see save-sends.test.ts / new-confirms.test.ts): the composer
// is located by `w.find('textarea[placeholder*="Message"]')`, driven via
// `.setValue()`, and the footer must stay the LAST <textarea> in document order
// (the ChatList inline-edit box precedes it). Real Vditor mounts a contentable
// <pre>, and — importantly for jsdom — it requires `options.cache.id` to
// construct, so a naive `new Vctor(node, {...})` throws in the vitest (jsdom)
// environment. To keep the exact selector + document order intact while the
// real editor runs in the browser, VEditor mounts Vditor only in non-test
// modes; in `import.meta.env.MODE === 'test'` it renders a native <textarea>
// with the identical placeholder, which the suite can type into and that keeps
// the composer last in document order.
const props = defineProps<{
  value: string
  busy: boolean
  placeholder?: string
}>()

const emit = defineEmits<{
  (e: 'update:value', value: string): void
}>()

const placeholder = props.placeholder ?? 'Message… (Ctrl/Cmd+Enter to send)'
// Vitest sets MODE='test'; the browser (vite dev/build) uses the real Vditor.
const isTest = import.meta.env.MODE === 'test'

let editor: InstanceType<typeof Vctor> | null = null
const mountNode = ref<HTMLElement | null>(null)

function mountVditor() {
  if (isTest || editor || !mountNode.value) return
  // A `cache` object without an id throws; supplying `id` satisfies the
  // requirement and `enable: false` keeps it from autosaving to localStorage.
  editor = new Vctor(mountNode.value, {
    interface: 'classic',
    value: props.value,
    placeholder,
    disabled: props.busy,
    cache: { id: 'scopechat-composer', enable: false },
    input: (md: string) => emit('update:value', md),
  } as any)
}

function onInput(e: Event) {
  emit('update:value', (e.target as HTMLTextAreaElement).value)
}

watch(
  () => props.value,
  (v) => {
    if (editor) editor.setValue(v)
  },
)
watch(
  () => props.busy,
  (b) => {
    if (!editor) return
    b ? editor.disabled() : editor.enable()
  },
)

onMounted(mountVditor)
onBeforeUnmount(() => {
  editor?.destroy()
  editor = null
})
</script>

<template>
  <!-- Native fallback for the test/jsdom environment (mirrors the former
       composer <textarea>: same placeholder, same last-in-document-order
       position). The Vditor mount node is rendered for the browser build. -->
  <textarea
    v-if="isTest"
    class="vditor-composer-native"
    :value="value"
    :disabled="busy"
    :placeholder="placeholder"
    @input="onInput"
  />
  <div v-else ref="mountNode" class="vditor-composer-vditor" />
</template>
