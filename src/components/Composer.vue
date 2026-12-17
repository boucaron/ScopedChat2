<script lang="ts" setup>

import VEditor from './VEditor.vue'
import { useAppLocale } from '../i18n/app'

// The footer composer: a Vditor message editor bound to msgInput and the Send
// button. Pure presentational — forwards to App.vue's composable refs (msgInput,
// busy) and the send handler. The <VEditor> renders a native <textarea> in the
// test (jsdom) environment, which preserves the exact placeholder selector the
// suites type into and the footer's last-in-document-order <textarea> position;
// the browser build renders the full Vditor editor instead. The Send button
// label is localized; en_US keeps the default test locale's label as "Send".
const { t } = useAppLocale()

const props = defineProps<{
  msgInput: string
  busy: boolean
  send: () => Promise<void>
}>()

const emit = defineEmits<{
  (e: 'update:msgInput', value: string): void
}>()

// Ctrl/Cmd+Enter sends: the composer's placeholder text promises it (key
// 'composerPlaceholder' in src/i18n/app.ts) and this is where the promise is
// kept. The listener sits on the footer, not on <VEditor>: the composer's editor
// lives inside this footer (the jsdom <textarea>, or the browser's Vditor
// <pre>) and keydown bubbles, so one handler covers both builds. <VEditor> has
// a v-if/v-else fragment root, so a listener on the tag itself would not attach
// at all (Vue drops non-emit listeners on fragment roots).
// Guard = exactly the Send button's guard (`busy || !msgInput.trim()`): a chord
// can never send what the button would refuse. Plain Enter and Shift+Enter are
// untouched -- Vue's key guards only call this on ctrl+Enter or meta+Enter.
function trySend(): void {
  if (props.busy || !props.msgInput.trim()) return
  void props.send()
}
</script>

<template>
  <footer
    class="q-footer native-composer"
    @keydown.ctrl.enter.prevent="trySend"
    @keydown.meta.enter.prevent="trySend"
  >
    <VEditor
      :value="msgInput"
      :busy="busy"
      @update:value="emit('update:msgInput', $event)"
    />
    <button
      :disabled="busy || !msgInput.trim()"
      :aria-label="t('send')"
      class="q-btn send-btn"
      @click="send"
    >
      <q-icon
        name="send"
        class="q-mr-xs"
      /><span>{{ busy ? t('thinking') : t('send') }}</span>
    </button>
  </footer>
</template>
