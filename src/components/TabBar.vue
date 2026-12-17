<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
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

// MOBILE FOCUS (17 Dec 2026, the owner's word "In mobile mode, if there are several tabs,
// we need a way to compress the content and may be put a scrolling mechanism so we can
// still focus on the content"): below 1024px the strip scrolls sideways (app.css, the
// tab-bar mobile block). When the ACTIVE tab moves -- New, Fork, a switch -- and it sits
// off-screen, ask the strip to bring it into view. jsdom ships no scrollIntoView: the
// typeof guard makes this 0 work there, and a test stubs the method to pin the ask.
//
// ARROWS (same day, the owner's word "Better than nothing. May be we can put a left and
// right arrow and make a component that is moving the tabs without using a scroller, also
// we need to have the renaming button visible also"): the two chevron buttons move the
// strip by one page of its own width (80%) through scrollBy -- no drag needed. They sit
// OUTSIDE the scrolling strip, as do the pencil, so the pencil is visible at any scroll
// position (the ask's second half). Each arrow disables at its own end of the strip,
// measured from scrollLeft / clientWidth / scrollWidth on the strip's own scroll event,
// on mount and on resize; a browser clamps 0 of these numbers at the ends anyway, so a
// stale arrow could press harmlessly at worst. jsdom measures 0 everywhere: the guards
// keep 0 crash, and a test defines the three widths + scrollBy to pin the whole shape.
const navRef = ref<HTMLElement | null>(null)
const stripRef = ref<HTMLElement | null>(null)
const atStart = ref(true)
const atEnd = ref(true)
function scrollActiveIntoView(): void {
  const el = navRef.value?.querySelector('[aria-selected="true"]') ?? null
  if (el && typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }
}
function measureStrip(): void {
  const strip = stripRef.value
  if (!strip) return
  atStart.value = strip.scrollLeft <= 0
  atEnd.value = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1
}
function scrollStep(dir: number): void {
  const strip = stripRef.value
  if (!strip || typeof strip.scrollBy !== 'function') return
  strip.scrollBy({ left: dir * Math.max(1, strip.clientWidth * 0.8), behavior: 'smooth' })
}
watch(
  [() => props.activeId, sessions],
  () => { nextTick(() => { scrollActiveIntoView(); measureStrip() }) }
)
onMounted(() => {
  window.addEventListener('resize', measureStrip)
  nextTick(measureStrip)
})
onBeforeUnmount(() => { window.removeEventListener('resize', measureStrip) })

function labelFor(s: Session, i: number): string {
  // FULL-NAME TOOLTIP (17 Dec 2026, the owner's word "When the name of the tab is long,
  // I want to have the tool tip displaying the long name"): the two 24-char JS cuts that
  // stood here are OUT. They clipped the label BEFORE the browser saw it, so the title
  // attribute -- the tooltip -- could only ever carry the cut version. The full label now
  // reaches the DOM: the pill's own CSS (max-width 220px desktop / 140px mobile, nowrap,
  // overflow hidden, text-overflow ellipsis, styles/app.css) does the visual clipping in
  // the browser, and the title attribute carries the WHOLE name -- long names show their
  // full text on hover.
  const stored = (s.title || '').trim()
  if (stored) return stored
  const first = s.items.find(it => it.role === 'user' && !it.hidden && it.content.trim())
  const text = first ? first.content.trim().split('\n')[0] : ''
  if (!text) return `${t('sessionTab')} ${i + 1}`
  return text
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

// Tab bar logo (17 Dec 2026, the owner's word "We reuse the technique for the mobile
// version on the tab bar, also on the desktop variant"): the same derived
// /icons/logo-48.png the header carries, pinned at the bar's left end OUTSIDE the strip
// -- it never scrolls, the pencil's twin on the other side. Same BOUND-constant habit as
// Header.vue / AboutDialog.vue (a static template src is rewritten to a Vite asset import
// and breaks every vitest suite that mounts the app).
const LOGO_SRC = '/icons/logo-48.png'
</script>

<template>
  <nav
    ref="navRef"
    class="tab-bar"
    :aria-label="t('sessionTabs')"
  >
    <img
      class="tab-logo"
      :src="LOGO_SRC"
      alt="ScopedChat2"
    >
    <button
      type="button"
      class="tab-scroll-btn tab-scroll-left"
      :aria-label="t('scrollTabsLeft')"
      :title="t('scrollTabsLeft')"
      :disabled="atStart"
      @click="scrollStep(-1)"
    >
      <q-icon
        size="16"
        name="chevron_left"
      />
    </button>
    <div
      ref="stripRef"
      class="tab-strip"
      role="tablist"
      @scroll="measureStrip"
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
    </div>
    <button
      type="button"
      class="tab-scroll-btn tab-scroll-right"
      :aria-label="t('scrollTabsRight')"
      :title="t('scrollTabsRight')"
      :disabled="atEnd"
      @click="scrollStep(1)"
    >
      <q-icon
        size="16"
        name="chevron_right"
      />
    </button>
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
