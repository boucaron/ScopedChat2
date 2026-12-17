<script lang="ts" setup>

import { onBeforeUnmount, ref } from 'vue'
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

// --- DROP + PASTE GUARD (17 Dec 2026, the owner's word "Now check if we can have a drag
// and drop of text, or a file (if an image we will reject it) in the editor panel" then
// "Do it"). The footer answers dragover/drop/paste on the CAPTURE side -- capture fires
// on this ancestor BEFORE Vditor's own handlers on the editor element (measured in
// public/vditor/dist/index.js: dropEvent at :9624 binds drop on the editor and answers
// only Files/text/html; its paste path -- the headless probe PROVED -- inserted a
// dropped PNG into the draft as `![pixel.png](data:image/png;base64,...)`). Capturing +
// stopPropagation here means Vditor never sees the shapes this guard handles.
// The rules, as ordered:
//   text/plain        -> appended to the draft (one newline between existing text and drop)
//   text-like files   -> read with File.text() and appended (text/* or a txt/md/json/csv/log name)
//   image/*           -> REJECTED with an inline hint line (drop AND paste -- the owner's
//                        "(if an image we will reject it)" closed both doors)
//   other files       -> silently swallowed (preventDefault stops navigate-away)
//   Vditor-internal drags (the editor marks its own dataTransfer 'application/editor',
//   index.js constants DROP_EDITOR at :9632 -- moving a selection inside the editor)
//   pass through UNTOUCHED: 0 preventDefault, 0 stopPropagation, so the browser's native
//   contenteditable move and Vditor's re-render both stand.
const DROP_EDITOR = 'application/editor'
const dropHint = ref('')
let hintTimer: ReturnType<typeof setTimeout> | undefined

function showDropHint(): void {
  dropHint.value = 'image'
  clearTimeout(hintTimer)
  hintTimer = setTimeout(() => { dropHint.value = '' }, 4000)
}
onBeforeUnmount(() => clearTimeout(hintTimer))

function isTextLike(f: File): boolean {
  return f.type.startsWith('text/') || /\.(txt|md|markdown|json|csv|log)$/i.test(f.name)
}

function appendDraft(text: string): void {
  if (!text) return
  const cur = props.msgInput
  emit('update:msgInput', cur ? cur.replace(/\s+$/, '') + '\n' + text : text)
}

function isInternalDrag(e: DragEvent): boolean {
  const dt = e.dataTransfer
  return !!dt && Array.from(dt.types).includes(DROP_EDITOR)
}

function onDragOver(e: DragEvent): void {
  if (isInternalDrag(e)) return
  // Without a prevented dragover the browser refuses the drop outright.
  e.preventDefault()
  e.stopPropagation()
}

function onDrop(e: DragEvent): void {
  if (isInternalDrag(e)) return
  const dt = e.dataTransfer
  if (!dt) return
  e.preventDefault()
  e.stopPropagation()
  const files = dt.files ? Array.from(dt.files) : []
  if (files.some((f) => f.type.startsWith('image/'))) { showDropHint(); return }
  const textFiles = files.filter(isTextLike)
  if (textFiles.length) {
    void Promise.all(textFiles.map((f) => f.text())).then((parts) => appendDraft(parts.join('\n')))
    return
  }
  appendDraft(dt.getData('text/plain'))
}

function onPaste(e: ClipboardEvent): void {
  // Only the image shape is intercepted -- text pastes stand on Vditor's own proven path.
  const files = e.clipboardData ? Array.from(e.clipboardData.files) : []
  if (files.some((f) => f.type.startsWith('image/'))) {
    e.preventDefault()
    e.stopPropagation()
    showDropHint()
  }
}
</script>

<template>
  <footer
    class="q-footer native-composer"
    @dragover.capture="onDragOver"
    @drop.capture="onDrop"
    @paste.capture="onPaste"
    @keydown.ctrl.enter.prevent="trySend"
    @keydown.meta.enter.prevent="trySend"
  >
    <p
      v-if="dropHint"
      class="composer-drop-hint"
    >
      {{ t('dropImageRejected') }}
    </p>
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
