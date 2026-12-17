<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useAppLocale } from '../i18n/app'
import { buildMenuGroups } from '../ui/menuGroups'
import type { MenuItem } from '../ui/menuModel'

// Native top menu bar (row A slice 1, 17 Dec 2026): NoteNode's model and grouping habit
// (src/models/MenuModel.ts + features/ui/menuGroups.ts there) rendered with NATIVE
// elements -- button + panel + role=menu/menuitem -- not a Quasar-component menu, because
// the vitest mount here cannot resolve q-btn-dropdown/q-menu/q-list/q-item (src/test.setup.ts
// installs Quasar with 0 components), so a Quasar menu would be untestable in this repo
// without touching test.setup.ts. One model, one renderer -- NoteNode's decision D15 shape.
//
// A group opens on a press of its button (NoteNode opens its bar menus on hover; a native
// button has no hover panel -- the mobile surface and any hover reading are slice 3's).
// One group is open at a time. A row carrying disable() renders :disabled -- dark, drawn,
// pressing nothing (NoteNode ask 29) -- and a programmatic click on it does nothing either.
// Escape and a press outside the open group close it, the least a native panel owes.
const props = defineProps<{
  newNow: () => void
  clearSession: () => void
  fork: (isSel?: boolean) => void
  remove: () => void
  restore: () => void
  exportAll: () => void
  onFile: (e: Event) => void
}>()

const { t } = useAppLocale()

// The Import row is an opening, not a press: it clicks the hidden file input at the end of
// this bar; the press is the input's @change, which is App.vue's onFile through Header.
// (The input moved here with the row -- Header.vue no longer carries it.)
const fileRef = ref<HTMLInputElement | null>(null)

const groups = computed(() => buildMenuGroups(t, {
  newNow: props.newNow,
  clearSession: props.clearSession,
  fork: props.fork,
  remove: props.remove,
  restore: props.restore,
  exportAll: props.exportAll,
  importNow: () => fileRef.value?.click(),
}))

const openLabel = ref<string | null>(null)
function isOpen(label: string): boolean {
  return openLabel.value === label
}
function toggle(label: string): void {
  openLabel.value = isOpen(label) ? null : label
}
function close(): void {
  openLabel.value = null
}
function run(item: MenuItem): void {
  // A disabled row is drawn but cannot be taken -- the renderer guards itself too.
  if (item.disable?.()) return
  item.command?.()
  openLabel.value = null
}

// Click-outside and Escape live on the document: the panel's own presses stop at the group
// wrapper (@click.stop), so only an outside press reaches these.
function onDocClick(): void {
  close()
}
function onDocKey(e: KeyboardEvent): void {
  if (e.key === 'Escape') close()
}
onMounted(() => {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onDocKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onDocKey)
})
</script>

<template>
  <nav
    class="menu-bar"
    :aria-label="t('menuBar')"
  >
    <div
      v-for="g in groups"
      :key="g.label"
      class="menu-group"
      @click.stop
    >
      <button
        class="q-btn menu-group-btn"
        type="button"
        :aria-haspopup="true"
        :aria-expanded="isOpen(g.label)"
        @click="toggle(g.label)"
      >
        <q-icon
          size="16"
          :name="g.icon"
          class="q-mr-xs"
        /><span>{{ g.label }}</span><span
          class="menu-caret"
          aria-hidden="true"
        />
      </button>
      <ul
        v-if="isOpen(g.label)"
        class="menu-panel"
        role="menu"
      >
        <li
          v-for="item in g.items"
          :key="item.label"
          role="none"
        >
          <button
            class="q-btn menu-item-btn"
            type="button"
            role="menuitem"
            :disabled="item.disable?.()"
            @click="run(item)"
          >
            <q-icon
              size="16"
              :name="item.icon"
              class="q-mr-xs"
            /><span>{{ item.label }}</span>
          </button>
        </li>
      </ul>
    </div>
    <input
      ref="fileRef"
      type="file"
      accept="application/json"
      style="display:none"
      @change="onFile"
    >
  </nav>
</template>
