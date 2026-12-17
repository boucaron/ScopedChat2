<script lang="ts" setup>
import { computed } from 'vue'
import { useAppLocale } from '../i18n/app'
import type { Session } from '../types'

// The tab bar (17 Dec 2026, session-mechanic act, owner's word "start" on the
// tab plan): one tab per stored session, click = switch, all on the same page.
// Native buttons with ARIA (role=tablist / role=tab / aria-selected) -- the same
// native-render ruling the MenuBar carries; 0 Quasar component, so jsdom tests
// mount it without touching test.setup.ts. Tab order = store order = creation
// order. Label: the session's first visible user message, on one line, cut at
// 24 chars; an empty session reads the localized word + its position.
const props = defineProps<{
  activeId: string | null
  sessionList: () => Session[]
}>()

const emit = defineEmits<{
  (e: 'switch', id: string): void
}>()

const { t } = useAppLocale()

// sessionList() reads the store-change signal, so this computed re-runs when a
// session is created or the set is imported.
const sessions = computed(() => props.sessionList())

function labelFor(s: Session, i: number): string {
  const first = s.items.find(it => it.role === 'user' && !it.hidden && it.content.trim())
  const text = first ? first.content.trim().split('\n')[0] : ''
  if (!text) return `${t('sessionTab')} ${i + 1}`
  return text.length > 24 ? text.slice(0, 24) + '...' : text
}
</script>

<template>
  <nav
    class="tab-bar"
    role="tablist"
    :aria-label="t('sessionTabs')"
  >
    <button
      v-for="(s, i) in sessions"
      :key="s.id"
      type="button"
      role="tab"
      class="tab-btn"
      :aria-selected="s.id === activeId"
      :title="labelFor(s, i)"
      @click="emit('switch', s.id)"
    >
      {{ labelFor(s, i) }}
    </button>
  </nav>
</template>
