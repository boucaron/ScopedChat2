<script lang="ts" setup>

import VEditor from './VEditor.vue'

// The footer composer: a Vditor message editor bound to msgInput and the Send
// button. Pure presentational — forwards to App.vue's composable refs (msgInput,
// busy) and the send handler. The <VEditor> renders a native <textarea> in the
// test (jsdom) environment, which preserves the exact placeholder selector the
// suites type into and the footer's last-in-document-order <textarea> position;
// the browser build renders the full Vditor editor instead.
const props = defineProps<{
  msgInput: string
  busy: boolean
  send: () => Promise<void>
}>()

const emit = defineEmits<{
  (e: 'update:msgInput', value: string): void
}>()
</script>

<template>
  <footer class="q-footer native-composer">
    <VEditor
      :value="msgInput"
      @update:value="emit('update:msgInput', $event)"
      :busy="busy"
    />
    <button
      @click="send"
      :disabled="busy || !msgInput.trim()"
      aria-label="Send"
      class="q-btn send-btn"
    >{{ busy ? '…' : 'Send' }}</button>
  </footer>
</template>
