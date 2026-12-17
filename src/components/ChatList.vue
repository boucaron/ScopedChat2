<script lang="ts" setup>
import { ref, watch, nextTick } from 'vue'
import Markdown from './Markdown.vue'
import VEditor from './VEditor.vue'
import { useAppLocale } from '../i18n/app'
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

const { t } = useAppLocale()

// (17 Dec 2026, the owner's word "also 'user' and 'assistant' are not translated in all
// languages => should be translated") The msg-role badge used to print the internal role enum
// whole -- the label goes through the locale table now (roleUser / roleAssistant, 9 locales).
// 0 else is touched: every it.role COMPARISON and the wire payload keep the English enum (the
// payload keys must stay English); a role outside user/assistant (e.g. 'system') passes
// through untranslated -- a named finding, 0 fixed here.
function roleLabel(role: string): string {
  if (role === 'user') return t('roleUser')
  if (role === 'assistant') return t('roleAssistant')
  return role
}

// (17 Dec 2026, ASK 5 at the owner's word) the bracketed in-flight state words go
// through the locale table too (stateSending / stateReceiving / stateError, 9 locales).
// 0 else is touched: the wire enum and every it.state COMPARISON keep the English words.
function stateLabel(state: string): string {
  if (state === 'sending') return t('stateSending')
  if (state === 'receiving') return t('stateReceiving')
  if (state === 'error') return t('stateError')
  return state
}

// (17 Dec 2026, owner's ordered ask "add the power user version with Shift + Click on
// the checkbox, performing the selection of items (and on unselect the reverse)"):
// shift+click behaves like a click on the box you pressed, applied to the CONTIGUOUS
// BLOCK between the last clicked row and this one, inclusive, in listed order.
// Direction comes from the pressed box itself: shift-click an unchecked box ticks the
// block; shift-click a checked box unticks it. 0 hint line, 0 height added -- the
// owner's standing ruling against wasted rows. lastCheckSeq dies with the session
// (watch below) so a range can never reach across tabs.
const lastCheckSeq = ref<number | null>(null)
let shiftHeld = false
watch(() => props.session.id, () => { lastCheckSeq.value = null })

// The shift state rides the click event; the change event that follows answers no
// modifiers in any browser, so the click records it and the change consumes it.
// Space on a focused box dispatches a real click too, so keyboard paths obey.
function noteShift(e: MouseEvent): void {
  shiftHeld = e.shiftKey
}

function onCheck(it: SessionItem, e: Event): void {
  const checked = (e.target as HTMLInputElement).checked
  const shift = shiftHeld
  shiftHeld = false
  const prev = lastCheckSeq.value
  lastCheckSeq.value = it.seq
  if (!shift || prev === null || prev === it.seq) { props.toggle(it.seq); return }
  const seqs = props.session.items.map(x => x.seq)
  const a = seqs.indexOf(prev), b = seqs.indexOf(it.seq)
  if (a === -1 || b === -1) { props.toggle(it.seq); return }
  for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
    const s = seqs[i]
    if (props.sel(s) !== checked) props.toggle(s)
  }
}

// Copies a message's raw markdown to the clipboard. Uses the async Clipboard
// API when available (localhost/HTTPS) and falls back to execCommand in a
// non-secure context. A transient `Copied` label confirms the action for its
// seq; jsdom has no clipboard and no test clicks the button, so this is inert
// in the suite.
const copiedSeq = ref<number | null>(null)
// Same transient confirmation, tracked per reasoning panel ('Copy thinking').
const copiedReasoningSeq = ref<number | null>(null)

// The list container, used to auto-follow the newest message.
const listRef = ref<HTMLElement | null>(null)

// Auto-scroll: when a new message is pushed (array length grows) always follow;
// when only an existing message's content changes (streaming reply), follow only
// if the user is already near the bottom so reading history isn't yanked.
watch(
  () => props.session.items,
  async (newItems, oldItems) => {
    await nextTick()
    const el = listRef.value
    if (!el) return
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 64
    const appended = !oldItems || newItems.length > oldItems.length
    if (appended || nearBottom) {
      try { el.scrollTo({ top: el.scrollHeight }) } catch { /* non-scrollable env */ }
    }
  },
  { deep: true }
)

// A message is "thinking" while it holds a live assistant reply that has not
// settled — show a spinner beside its role label during sending/receiving.
function isThinking(it: SessionItem): boolean {
  return it.role === 'assistant' && (it.state === 'sending' || it.state === 'receiving')
}

// Per-item collapse state for the streaming reasoning/thinking tokens. The
// watch below auto-expands the latest reply once tokens arrive; the button
// toggles it in/out either way.
const expandedReasoning = ref<Record<number, boolean>>({})
function reasonExpanded(seq: number): boolean { return !!expandedReasoning.value[seq] }
function toggleReasoning(seq: number) {
  expandedReasoning.value = { ...expandedReasoning.value, [seq]: !expandedReasoning.value[seq] }
}
function reasoningTokenCount(text?: string): number {
  return text ? (text.match(/\S+/g) || []).length : 0
}

// Auto-expand the latest assistant reply's reasoning panel as soon as thinking
// tokens stream in, so the thinking is visible by default. Collapsible via the
// toggle button; once expanded it never re-collapses on its own. The explicit
// collapse stays in the user's hand.
watch(
  () => props.session.items,
  (items) => {
    const withTokens = items.filter((i) => i.role === 'assistant' && reasoningTokenCount(i.reasoning) > 0)
    const latest = withTokens[withTokens.length - 1]
    if (latest && !expandedReasoning.value[latest.seq]) {
      expandedReasoning.value = { ...expandedReasoning.value, [latest.seq]: true }
    }
  },
  { deep: true }
)

// Write text to the clipboard: async Clipboard API when available
// (localhost/HTTPS), execCommand fallback in non-secure contexts.
async function writeClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    // Non-secure context fallback.
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.top = '-1000px'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.focus()
    ta.select()
    try { document.execCommand('copy') } catch { /* clipboard unavailable */ }
    document.body.removeChild(ta)
  }
}

// Copies the raw thinking/reasoning text of an assistant reply; the transient
// 'Copied' label is tracked per reasoning panel (copiedReasoningSeq).
async function copyThinking(it: SessionItem) {
  if (!it.reasoning) return
  await writeClipboard(it.reasoning)
  copiedReasoningSeq.value = it.seq
  window.setTimeout(() => { if (copiedReasoningSeq.value === it.seq) copiedReasoningSeq.value = null }, 1500)
}

async function copyContent(text: string, seq?: number) {
  await writeClipboard(text)
  if (seq != null) {
    copiedSeq.value = seq
    window.setTimeout(() => { if (copiedSeq.value === seq) copiedSeq.value = null }, 1500)
  }
}
</script>

<template>
  <div
    ref="listRef"
    class="native-list"
  >
    <div
      v-for="it in session.items"
      :key="it.seq"
      class="msg-item"
      :style="{ borderRadius: '6px' }"
    >
      <div
        v-if="editingSeq === it.seq"
        class="msg-edit"
      >
        <VEditor
          :value="editDraft"
          :busy="false"
          :placeholder="t('editPlaceholder')"
          mount-class="vditor-edit"
          native-class="vditor-edit-native"
          @update:value="emit('update:editDraft', $event)"
        />
        <div class="q-toolbar msg-actions">
          <button @click="copyContent(editDraft, it.seq)">
            <q-icon
              name="content_copy"
              class="q-mr-xs"
            /><span>{{ t('copy') }}</span>
          </button>
          <button @click="saveEdit(it)">
            <q-icon
              name="save"
              class="q-mr-xs"
            /><span>{{ t('save') }}</span>
          </button>
          <button @click="cancelEdit">
            <q-icon
              name="close"
              class="q-mr-xs"
            /><span>{{ t('cancel') }}</span>
          </button>
        </div>
      </div>
      <label
        v-else
        class="msg-role"
      >
        <div class="msg-role-head">
          <input
            type="checkbox"
            :checked="sel(it.seq)"
            @click="noteShift"
            @change="onCheck(it, $event)"
          >
          <strong>{{ it.role === 'assistant' && it.state && it.state !== 'complete' ? roleLabel(it.role) + ' (' + stateLabel(it.state) + ')' : roleLabel(it.role) }}</strong>
          <span
            v-if="isThinking(it)"
            class="thinking-spinner"
            role="status"
            aria-hidden="true"
          />
        </div>
        <span
          class="msg-content"
          :style="{ opacity: it.hidden ? 0.4 : 1 }"
        ><Markdown :content="it.content" /></span>
        <!-- Always-visible show/hide control for the thinking phase on assistant
             replies. Collapsed by default until tokens arrive, when the watch
             above auto-expands it; the button then hides it again. An assistant
             reply with no reasoning tokens shows a clear empty state. -->
        <div
          v-if="it.role === 'assistant'"
          class="reasoning-box"
        >
          <button
            type="button"
            class="reasoning-toggle"
            @click="toggleReasoning(it.seq)"
          >
            {{ reasonExpanded(it.seq) ? t('hideThinking') : t('showThinking') }}<span v-if="reasoningTokenCount(it.reasoning) > 0"> ({{ reasoningTokenCount(it.reasoning) }})</span>
          </button>
          <div
            v-if="reasonExpanded(it.seq)"
            class="reasoning-body"
          >
            <span v-if="!it.reasoning">{{ t('noThinking') }}</span>
            <template v-else>
              <Markdown :content="it.reasoning" />
              <button
                type="button"
                class="reasoning-copy"
                @click.stop="copyThinking(it)"
              ><q-icon
                name="content_copy"
                class="q-mr-xs"
              /><span>{{ copiedReasoningSeq === it.seq ? t('copied') : t('copyThinking') }}</span></button>
            </template>
          </div>
        </div>
        <div class="q-toolbar msg-actions">
          <button
            type="button"
            class="copy-btn"
            @click="copyContent(it.content, it.seq)"
          ><q-icon
            name="content_copy"
            class="q-mr-xs"
          /><span>{{ copiedSeq === it.seq ? t('copied') : t('copy') }}</span></button>
          <button
            v-if="it.role === 'user'"
            class="modify-btn"
            @click="modify(it.seq)"
          ><q-icon
            name="edit"
            class="q-mr-xs"
          /><span>{{ t('modify') }}</span></button>
        </div>
      </label>
    </div>
    <div
      v-if="!session.items.length"
      class="msg-empty"
    >
      {{ t('noMessagesYet') }}
    </div>
  </div>
</template>
