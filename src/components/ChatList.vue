<script lang="ts" setup>
import Markdown from './Markdown.vue'
import VEditor from './VEditor.vue'
import type { Session, SessionItem } from '../types'

// The message list. Pure presentational over the reactive session items. Each
// binding forwards to a prop owned by App.vue's composable wiring (session,
// editing state, and the sel/toggle/modify/saveEdit/cancelEdit handlers), so the
// rendered DOM and its behavior are unchanged from the reference.
//
// Contract-critical details:
//   - The list is wrapped in a plain `q-page-container` div (Quasar skin).
//   - Each item is a PLAIN <div> with INLINE `borderRadius: '6px'` (Vue serializes
//     it to `border-radius: 6px`); Quasar components use CSS classes, so this
//     inline style is the ONLY `[style*="border-radius: 6px"]` match per item.
//   - The inline-edit box renders a <VEditor>, which in the test/jsdom env falls
//     back to a native <textarea>. That box must be the FIRST <textarea> (it
//     precedes the footer composer), so `w.find('textarea')` resolves to it; it
//     carries no "Message" placeholder, so `w.find('textarea[placeholder*="Message"]')`
//     stays unique to the composer.
const props = defineProps<{
  session: Session
  editingSeq: number | null
  editDraft: string
  sel: (seq: number) => boolean
  toggle: (seq: number) => void
  modify: (seq: number) => void
  saveEdit: (it: SessionItem) => void
  cancelEdit: () => void
}>()

const emit = defineEmits<{
  (e: 'update:editDraft', value: string): void
}>()
</script>

<template>
  <div class="native-list">
    <div
      v-for="it in session.items"
      :key="it.seq"
      class="msg-item"
      :style="{ borderRadius: '6px' }"
    >
      <div v-if="editingSeq === it.seq" class="msg-edit">
        <VEditor
          :value="editDraft"
          @update:value="emit('update:editDraft', $event)"
          :busy="false"
          placeholder="Type to edit…"
          mountClass="vditor-edit"
          nativeClass="vditor-edit-native"
        />
        <div class="msg-actions">
          <button @click="saveEdit(it)">Save</button>
          <button @click="cancelEdit">Cancel</button>
        </div>
      </div>
      <label v-else class="msg-role">
        <input type="checkbox" :checked="sel(it.seq)" @change="toggle(it.seq)" />
        <strong>{{ it.role === 'assistant' && it.state && it.state !== 'complete' ? it.role + ' (' + it.state + ')' : it.role }}</strong>
        <span class="msg-content" :style="{ opacity: it.hidden ? 0.4 : 1 }"><Markdown :content="it.content" /></span>
        <button v-if="it.role === 'user'" @click="modify(it.seq)">Modify</button>
      </label>
    </div>
    <div v-if="!session.items.length" class="msg-empty">No messages yet.</div>
  </div>
</template>
