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

defineProps<{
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
