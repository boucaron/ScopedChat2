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
// button has no hover reading -- 0 taken, 0 built). A row carrying disable() renders
// :disabled -- dark, drawn, pressing nothing (NoteNode ask 29) -- and a programmatic press
// answers nothing either. Escape and a press outside the open group close it, the least a
// native panel owes.
//
// SLICE 2 (17 Dec 2026, same row): ONE LEVEL DEEPER, still one renderer. A row carrying
// `items` is an OPENING, not a press -- it gets aria-haspopup/aria-expanded and opens a
// nested panel on its own press (NoteNode opens the same level with a nested <q-menu hover>
// on the bar; a press is this renderer's shape, and the press belongs to the child, per the
// rule src/ui/menuModel.ts writes). Escape closes the DEEPEST open thing first, the way
// Quasar's nested menus close. The language submenu is what this level was reserved for.
//
// SLICE 3 (17 Dec 2026, same row): the SECOND SURFACE, the same renderer. variant="bar" is
// the desktop bar -- 0 more than ONE group open at a time, panels fly out, click-outside
// shuts them. variant="drawer" is the body of the mobile drawer Header.vue shells (its
// analogue of NoteNode's MenuList variant="drawer", MenuList.vue:102-157, one
// q-expansion-item per group): groups open INDEPENDENTLY there, the way Quasar's expansion
// items are non-exclusive by default -- and 0 document-click shutter, because a press outside
// a Quasar drawer shuts the DRAWER (the overlay), never the opened expansions inside it.
// The markup was shared whole; only the open-semantics and the CSS (scoped .menu-drawer
// rules) differed -- D15 one component, drawn twice.
//
// SLICE 5 (17 Dec 2026, the owner's word "Not ok, does not behave like the NoteNode one,
// style issue to be fixed, review and adapt"): the DRAWER branch stops being a native
// mimic and becomes NoteNode's drawer markup proper -- q-list padding > q-expansion-item
// (icon, label, expand-separator) per group > q-list dense > clickable v-ripple q-item rows
// with an avatar q-icon, nested q-expansion-item for submenus (MenuList.vue:101-157, read
// whole). What the mimic got wrong and this closes: the mimic's rows inherited the app's
// bordered native button (pills inside the drawer, not flat 48px headers / 32px dense rows);
// its arrow glyph stood at BOTH levels (its own named deviation -- Quasar picks
// keyboard_arrow_down for normal headers, arrow_drop_down for dense ones); and a LEAF press
// shut every group, where NoteNode's drawer leaves the expansions open after a run. The bar
// branch is untouched -- the slice 1 opening comment said a Quasar menu was untestable here
// because test.setup registered 0 components; the mobile-drawer act (same day) fixed exactly
// that, so the drawer can now be the real thing.
//
// STYLE ALIGNMENT (17 Dec 2026, the owner's word "There are various differences on the menubar
// for the style (size, alignment and so on): align based on NoteNode"): every button now wraps
// its children in the span a real QBtn writes -- `q-btn__content text-center col items-center
// row no-wrap text-no-wrap` (QBtn.js:395-404; the row / no-wrap half comes from
// use-btn.js:212-218) -- because a bare .q-btn is inline-flex with flex-direction: column
// (quasar.css:380-382) and stacks icon above label above caret; the span lays them in one row,
// and quasar.css styles every class on it (0 new rule). The border-triangle carets are gone:
// the caret is QBtnDropdown's own glyph now, q-icon name="arrow_drop_down"
// (QBtnDropdown.js:209-215; icon set at dist/quasar.client.js:1018), and it rides on PARENT
// rows too -- NoteNode's bar parents carry no arrow because theirs open on hover, but a native
// parent opens on a press, so it shows what a press opens (named deviation, restackable). Group
// icons drop size="16" and inherit 1.715em like NoteNode's bar (quasar.css:401-403); ITEM icons
// keep 16 -- NoteNode's panel rows carry q-icon size="16px" as well (MenuList.vue:34, :68,
// :83). Sizes, gaps, shadows and the panel's shape live in the app.css alignment block, keyed
// line-by-line to quasar.css.
const props = withDefaults(defineProps<{
  newNow: () => void
  clearSession: () => void
  fork: (isSel?: boolean) => void
  remove: () => void
  restore: () => void
  selectAll: () => void
  unselectAll: () => void
  exportAll: () => void
  onFile: (e: Event) => void
  aboutNow: () => void
  closeTabNow: () => void
  variant?: 'bar' | 'drawer'
}>(), { variant: 'bar' })

const { t } = useAppLocale()
const isBar = computed(() => props.variant !== 'drawer')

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
  selectAll: props.selectAll,
  unselectAll: props.unselectAll,
  exportAll: props.exportAll,
  importNow: () => fileRef.value?.click(),
  aboutNow: props.aboutNow,
  closeTabNow: props.closeTabNow,
}))

// Bar: at most one label in the set at a time (toggleGroup clears before opening).
// Drawer: any number -- independent expansions.
const openGroups = ref(new Set<string>())
// 0 more than ONE submenu parent open at a time -- one level deep, the depth the model carries.
const openSubLabel = ref<string | null>(null)

function isGroupOpen(label: string): boolean {
  return openGroups.value.has(label)
}
function isSubOpen(label: string): boolean {
  return openSubLabel.value === label
}
function close(): void {
  openGroups.value.clear()
  openSubLabel.value = null
}
function toggleGroup(label: string): void {
  if (openGroups.value.has(label)) {
    openGroups.value.delete(label)
  } else {
    if (isBar.value) openGroups.value.clear()
    openGroups.value.add(label)
  }
  openSubLabel.value = null
}
// A press on a row: a parent opens (or closes) its level; a leaf runs and the whole surface
// shuts. A disabled row presses nothing, at any level.
function press(item: MenuItem): void {
  if (item.disable?.()) return
  if (item.items) {
    openSubLabel.value = isSubOpen(item.label) ? null : item.label
    return
  }
  run(item)
}
function run(item: MenuItem): void {
  item.command?.()
  close()
}

// A DRAWER leaf press (slice 5): run the command, leave every expansion open -- NoteNode's
// drawer does exactly this (its MenuList runItem touches no expansion state).
function runLeaf(item: MenuItem): void {
  if (item.disable?.()) return
  item.command?.()
}

// Click-outside and Escape live on the document: the panel's own presses stop at the group
// wrapper (@click.stop), so only an outside press reaches these -- and only the BAR answers
// an outside press (a drawer shuts through its toggle or backdrop, never through a stray
// press shutting its expansions). Escape goes deepest first: an open submenu closes before
// any group does (Quasar's nested menus do the same).
function onDocClick(): void {
  if (!isBar.value) return
  close()
}
function onDocKey(e: KeyboardEvent): void {
  // Bar only (slice 5): Quasar's expansion items answer no keys and NoteNode's drawer
  // answers none -- the drawer's open sections now belong to QExpansionItem, not here.
  if (!isBar.value) return
  if (e.key !== 'Escape') return
  if (openSubLabel.value !== null) {
    openSubLabel.value = null
    return
  }
  close()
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
    v-if="isBar"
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
        :aria-expanded="isGroupOpen(g.label)"
        @click="toggleGroup(g.label)"
      >
        <span class="q-btn__content text-center col items-center row no-wrap text-no-wrap"><q-icon
          :name="g.icon"
          class="q-mr-xs"
        /><span>{{ g.label }}</span><q-icon
          class="menu-caret"
          name="arrow_drop_down"
          aria-hidden="true"
        /></span>
      </button>
      <ul
        v-if="isGroupOpen(g.label)"
        class="menu-panel"
        role="menu"
      >
        <li
          v-for="item in g.items"
          :key="item.label"
          role="none"
        >
          <!-- A PARENT (it carries `items`) and a LEAF are drawn apart, the way NoteNode's
               MenuList draws them: the parent opens and presses nothing, the leaf presses. -->
          <template v-if="item.items">
            <button
              class="q-btn menu-item-btn menu-parent-btn"
              type="button"
              role="menuitem"
              aria-haspopup="true"
              :aria-expanded="isSubOpen(item.label)"
              :disabled="item.disable?.()"
              @click="press(item)"
            >
              <span class="q-btn__content text-center col items-center row no-wrap text-no-wrap"><q-icon
                size="16"
                :name="item.icon"
                class="q-mr-xs"
              /><span>{{ item.label }}</span><q-icon
                class="menu-caret"
                name="arrow_drop_down"
                aria-hidden="true"
              /></span>
            </button>
            <ul
              v-if="isSubOpen(item.label)"
              class="menu-panel menu-sub"
              role="menu"
            >
              <li
                v-for="child in item.items"
                :key="child.label"
                role="none"
              >
                <button
                  class="q-btn menu-item-btn"
                  type="button"
                  role="menuitem"
                  :disabled="child.disable?.()"
                  @click="press(child)"
                >
                  <span class="q-btn__content text-center col items-center row no-wrap text-no-wrap"><q-icon
                    size="16"
                    :name="child.icon"
                    class="q-mr-xs"
                  /><span>{{ child.label }}</span></span>
                </button>
              </li>
            </ul>
          </template>
          <template v-else>
            <button
              class="q-btn menu-item-btn"
              type="button"
              role="menuitem"
              :disabled="item.disable?.()"
              @click="press(item)"
            >
              <span class="q-btn__content text-center col items-center row no-wrap text-no-wrap"><q-icon
                size="16"
                :name="item.icon"
                class="q-mr-xs"
              /><span>{{ item.label }}</span></span>
            </button>
          </template>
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
  <!-- Drawer branch (slice 5): NoteNode's MenuList.vue:101-157 markup, prop for prop --
       q-list padding, one q-expansion-item per group (icon + label + expand-separator),
       dense q-list body, clickable v-ripple q-item leaves with an avatar icon, a nested
       dense q-expansion-item for every row that carries `items`, and the same `disable`
       thunk on parents AND children (NoteNode's ask 29 rule: grey-out bound in BOTH
       variants). 0 aria attrs written here: QExpansionItem/QItem write their own. -->
  <q-list
    v-else
    padding
    class="menu-drawer-body"
  >
    <q-expansion-item
      v-for="g in groups"
      :key="g.label"
      :icon="g.icon"
      :label="g.label"
      expand-separator
    >
      <q-list dense>
        <template
          v-for="item in g.items"
          :key="item.label"
        >
          <q-expansion-item
            v-if="item.items"
            :icon="item.icon"
            :label="item.label"
            :disable="item.disable?.()"
            dense
            expand-separator
          >
            <q-list dense>
              <q-item
                v-for="child in item.items"
                :key="child.label"
                v-ripple
                clickable
                :disable="child.disable?.()"
                @click="runLeaf(child)"
              >
                <q-item-section avatar>
                  <q-icon :name="child.icon" />
                </q-item-section>
                <q-item-section>
                  {{ child.label }}
                </q-item-section>
              </q-item>
            </q-list>
          </q-expansion-item>
          <q-item
            v-else
            v-ripple
            clickable
            :disable="item.disable?.()"
            @click="runLeaf(item)"
          >
            <q-item-section avatar>
              <q-icon :name="item.icon" />
            </q-item-section>
            <q-item-section>
              {{ item.label }}
            </q-item-section>
          </q-item>
        </template>
      </q-list>
    </q-expansion-item>
    <input
      ref="fileRef"
      type="file"
      accept="application/json"
      style="display:none"
      @change="onFile"
    >
  </q-list>
</template>
