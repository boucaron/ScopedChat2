<script lang="ts" setup>

// The footer composer: a native message textarea bound to msgInput and the Send
// button. Pure presentational — forwards to App.vue's composable refs (msgInput,
// busy) and the send handler. Native <textarea> keeps the exact placeholder
// selector working; the footer is Quasar-skinned via the q-footer class.
const props = defineProps<{
  msgInput: string
  busy: boolean
  send: () => Promise<void>
}>()

const emit = defineEmits<{
  (e: 'update:msgInput', value: string): void
}>()

function onInput(e: Event) {
  emit('update:msgInput', (e.target as HTMLTextAreaElement).value)
}
</script>

<template>
  <footer class="q-footer native-composer">
    <textarea
      :value="msgInput"
      @input="onInput"
      :rows="3"
      :disabled="busy"
      placeholder="Message… (Ctrl/Cmd+Enter to send)"
    />
    <button
      @click="send"
      :disabled="busy || !msgInput.trim()"
      aria-label="Send"
      class="q-btn send-btn"
    >{{ busy ? '…' : 'Send' }}</button>
  </footer>
</template>
