<script lang="ts" setup>
import { computed, ref } from 'vue'
import { useAppLocale } from '../i18n/app'
import type { Session } from '../types'

// The tab bar (17 Dec 2026, session-mechanic act, owner's word "start" on the
// tab plan): one tab per stored session, click = switch, all on the same page.
// Native buttons with ARIA (role=tablist / role=tab / aria-selected) -- the same
// native-render ruling the MenuBar carries; 0 Quasar component beyond the q-icon
// the header already proves in jsdom, so tests mount it without touching
// test.setup.ts. Tab order = store order = creation order.
// Label priority (rename added same day at the owner's word "Ok the user should
// be able to rename the tab"): 1) the stored title, 2) the first visible user
// message on one line cut at 24 chars, 3) the localized word + position.
// Rename: double-click a tab, or press the pencil at the END of the row (it
// renames the ACTIVE tab) -- the tab becomes an inline input; Enter or blur
// saves, Esc cancels, empty text clears the title (the derived label returns).
const props = defineProps<{
  activeId: string | null
  sessionList: () => Session[]
}>()

const emit = defineEmits<{
  (e: 'switch', id: string): void
  (e: 'rename', id: string, title: string): void
}>()

const { t } = useAppLocale()

// sessionList() reads the store-change signal, so this computed re-runs when a
// session is created, saved or renamed.
const sessions = computed(() => props.sessionList())

// The tab currently in rename mode (one at a time; the id, so the input edits
// the session's own title, not a positional index).
const editingId = ref<string | null>(null)

function labelFor(s: Session, i: number): string {
  const stored = (s.title || '').trim()
  if (stored) return stored.length > 24 ? stored.slice(0, 24) + '...' : stored
  const first = s.items.find(it => it.role === 'user' && !it.hidden && it.content.trim())
  const text = first ? first.content.trim().split('\n')[0] : ''
  if (!text) return `${t('sessionTab')} ${i + 1}`
  return text.length > 24 ? text.slice(0, 24) + '...' : text
}

function startRename(id: string | null) {
  if (id) editingId.value = id
}

// One save per rename: the Enter handler clears editingId BEFORE the input
// blurs, so the blur handler's guard below turns the second trip into 0 work.
function saveRename(id: string, value: string) {
  if (editingId.value !== id) return
  editingId.value = null
  emit('rename', id, value)
}
</script>

<template>
  <nav
    class="tab-bar"
    role="tablist"
    :aria-label="t('sessionTabs')"
  >
    <template
      v-for="(s, i) in sessions"
      :key="s.id"
    >
      <input
        v-if="editingId === s.id"
        v-model="s.title"
        class="tab-rename-input"
        type="text"
        autofocus
        :aria-label="t('renameTab')"
        @keydown.enter.prevent="saveRename(s.id, s.title || '')"
        @keydown.esc.prevent="editingId = null"
        @blur="saveRename(s.id, s.title || '')"
      >
      <button
        v-else
        type="button"
        role="tab"
        class="tab-btn"
        :aria-selected="s.id === activeId"
        :title="labelFor(s, i)"
        @click="emit('switch', s.id)"
        @dblclick="startRename(s.id)"
      >
        {{ labelFor(s, i) }}
      </button>
    </template>
    <button
      type="button"
      class="tab-rename-btn"
      :aria-label="t('renameTab')"
      :title="t('renameTab')"
      :disabled="!activeId || editingId !== null"
      @click="startRename(activeId)"
    >
      <q-icon
        size="16"
        name="edit"
      />
    </button>
  </nav>
</template>
