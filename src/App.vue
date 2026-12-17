<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, type ComputedRef } from 'vue'
import { buildMessages, type Msg } from './memory'
import type { RequestExtra } from './types'
import { exportAll, importAll, listSessions, setActive } from './store'
import { useSession } from './composables/useSession'
import { useAppLocale } from './i18n/app'
import { useRequestSettings } from './composables/useRequestSettings'
import { useSend } from './composables/useSend'
import { useEditing } from './composables/useEditing'
import { useFork } from './composables/useFork'
import Header from './components/Header.vue'
import ControlsRow from './components/ControlsRow.vue'
import TabBar from './components/TabBar.vue'
import ChatList from './components/ChatList.vue'
import Composer from './components/Composer.vue'
import AboutDialog from './components/AboutDialog.vue'
import CloseTabDialog from './components/CloseTabDialog.vue'
import { tabLabel } from './ui/tabLabel'

// --- composition root -------------------------------------------------------
// Each composable owns a slice of the former App.vue logic with no behavior
// change; App.vue only wires them together (thin) and owns the store-layer
// import/export helper. The template is composed of child SFCs (Header,
// ControlsRow, ChatList, Composer) that forward bindings to these composables.
const st = useSession()
const rt = useRequestSettings(st)

// Exact body the request POSTs, so the working memory always mirrors what's sent.
const payload: ComputedRef<RequestExtra & { messages: Msg[]; stream: boolean }> = computed(() =>
  Object.assign({ messages: buildMessages(st.session.value), stream: true }, rt.requestExtra()))

const sd = useSend({ ...st, payload, requestExtra: rt.requestExtra })
const ed = useEditing({ session: st.session, activeId: st.activeId, sendAll: sd.sendAll })
const fk = useFork({
  session: st.session, selected: st.selected, createSession: st.createSession
})

// --- explicit public bindings (no magic spread) -----------------------------
// --- shared UI state ---
// The settings dialog open flag lives here (composition root) so both the header
// gear button (opener) and ControlsRow (dialog body) share a single source.
const settingsOpen = ref(false)
// The About dialog flag (17 Dec 2026, the owner's word "do it" on the About-dialog ask):
// it lives HERE (composition root) because the About menu row exists in FOUR places -- the
// desktop bar, the drawer's bar twin, and their press handlers all reach this one flag.
// The dialog itself is AboutDialog.vue, mounted once below.
const aboutOpen = ref(false)
function openAbout(): void { aboutOpen.value = true }

// The Close-tab VALIDATION flag (17 Dec 2026, the owner's word "What is missing now is a
// close on a session for a given tab, add a menu entry, with a validation dialog"): the
// Session row raises it HERE (same composition-root habit as About -- the row exists in
// bar AND drawer). Nothing leaves the store until CloseTabDialog answers 'confirm';
// then useSession.closeSession removes the ACTIVE tab's session and moves the active
// tab to its neighbor. The dialog names the tab with the pill's own shared label.
const closeTabOpen = ref(false)
const { t } = useAppLocale()
function openCloseTab(): void { closeTabOpen.value = true }
function confirmCloseTab(): void {
  st.closeSession(st.activeId.value as string)
  closeTabOpen.value = false
}
const closeTabLabel = computed(() => {
  const list = st.sessionList()
  const i = list.findIndex((s) => s.id === st.activeId.value)
  return i >= 0 ? tabLabel(list[i], i, t) : ''
})

// WINDOW DROP GUARD (17 Dec 2026, part of the drop act the owner ordered): with 0 handler
// on the window, Chromium's default for a file dropped OUTSIDE the composer is to NAVIGATE
// THE TAB to that file -- the whole app view (draft included) is lost. The probe could not
// exercise the navigation itself (synthetic events carry no default action) -- the guard
// stands on the documented default. Composer drops never reach these listeners: the
// Composer footer's capture guard stopPropagation()s every non-internal drop it accepts.
function blockForeignDrop(e: DragEvent): void {
  // The ONE shape the window must not swallow: a Vditor-internal drag (the editor marks
  // its own dataTransfer 'application/editor', index.js :9632 -- a selection moved INSIDE
  // the editor). Composer-handled drops stopPropagation before reaching here; internal
  // drags bubble to the window and their NATIVE move must stay free -- preventing them
  // would break in-editor drag-to-move. Everything else reaching the window is foreign:
  // prevented.
  const dt = e.dataTransfer
  if (dt && Array.from(dt.types).includes('application/editor')) return
  e.preventDefault()
}
onMounted(() => {
  window.addEventListener('dragover', blockForeignDrop)
  window.addEventListener('drop', blockForeignDrop)
})
onBeforeUnmount(() => {
  window.removeEventListener('dragover', blockForeignDrop)
  window.removeEventListener('drop', blockForeignDrop)
})

// Each name is pulled from exactly one composable, so there's no cross-composable
// shadowing and every unqualified template binding is traceable. The template is
// byte-identical to before.
const {
  endpoint, msgInput, busy, activeId, keyInput, modelInput,
  session, sessionList, renameSession, onModelInput, setModel, onKeyInput, clearKey, clearModel, sel, toggle
} = st
const { rpProgress, pingInput, useTools, toolsTime, toolsInfo, openaiMode, thinkingLevel, persistSetting, resetRequestSettings } = rt
const { send } = sd
const { editingSeq, editDraft, modify, saveEdit, cancelEdit } = ed
const { fork, remove, restore, selectAll, unselectAll, newNow, clearSession } = fk

// Store-layer import helper (kept here: it reads/writes the shared store, not a
// feature concern that belongs in a composable).
function onFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return
  const r = new FileReader()
  r.onload = () => {
    const text = r.result
    if (typeof text !== 'string') return
    importAll(text)
    const ids = Object.keys(listSessions().reduce<Record<string, number>>((m, s) => (m[s.id] = 1, m), {}))
    if (ids.length) { setActive(ids[0]); activeId.value = ids[0] }
    st.notifySessions()
  }
  r.readAsText(f); (e.target as HTMLInputElement).value = ''
}

// Endpoint lives in the composable as a ref that persists + normalizes itself
// via its own watch, so setting `.value` here (in script, where the ref is not
// auto-unwrapped) is enough to update it — no extra persistence needed.
function setEndpoint(v: string) { endpoint.value = v }

// A tab click: switch the active session in place (one page, tabs -- 17 Dec 2026).
// The store write + the activeId watch carry the rest (selected + sysInput reset;
// useEditing watches activeId too and clears editing).
function switchSession(id: string) { setActive(id); activeId.value = id }
</script>

<template>
  <!-- Keep component order Header → ControlsRow → TabBar → ChatList → Composer
       (TabBar joined the row on 17 Dec 2026, the tab act). The
       ChatList inline-edit VEditor must appear in document order BEFORE the
       composer's VEditor, so w.find('textarea') resolves to the edit box. In
       the test (jsdom) environment both VEditors fall back to a native
       <textarea>; ONLY the composer gets the "Message" placeholder, so
       w.find('textarea[placeholder*="Message"]') stays unique to it — the inline
       edit deliberately carries no "Message" placeholder. The browser build
       renders real Vditor for both. The wrapper is a flex column so the list
       fills the available height. -->
  <!-- 17 Dec 2026 (the mobile drawer act, the owner's word "...use it as guideline..."):
       the shell sits inside q-layout because Header.vue now shells Quasar's q-drawer and
       QDrawer refuses to mount outside a layout (QDrawer.js: "QDrawer needs to be child of
       QLayout"). q-layout is a plain block wrapper here (.q-layout { width: 100% } --
       quasar.css:3001-3004): it manages 0 child (no q-header/q-page in use) and the drawer
       positions itself (fixed, behavior mobile). -->
  <q-layout>
    <div class="app-shell">
      <Header
        :new-now="newNow"
        :clear-session="clearSession"
        :fork="fork"
        :remove="remove"
        :restore="restore"
        :select-all="selectAll"
        :unselect-all="unselectAll"
        :export-all="exportAll"
        :on-file="onFile"
        :about-now="openAbout"
        :close-tab-now="openCloseTab"
        @toggle-settings="settingsOpen = !settingsOpen"
      />
      <ControlsRow
        :endpoint="endpoint"
        :key-input="keyInput"
        :model-input="modelInput"
        :on-endpoint="setEndpoint"
        :on-key-input="onKeyInput"
        :on-model-input="onModelInput"
        :set-model="setModel"
        :clear-key="clearKey"
        :clear-model="clearModel"
        :rp-progress="rpProgress"
        :ping-input="pingInput"
        :use-tools="useTools"
        :tools-time="toolsTime"
        :tools-info="toolsInfo"
        :openai-mode="openaiMode"
        :persist-setting="persistSetting"
        :reset-request-settings="resetRequestSettings"
        :settings-open="settingsOpen"
        :thinking-level="thinkingLevel"
        @update:settings-open="settingsOpen = $event"
        @update:rp-progress="rpProgress = $event"
        @update:ping-input="pingInput = $event"
        @update:use-tools="useTools = $event"
        @update:tools-time="toolsTime = $event"
        @update:tools-info="toolsInfo = $event"
        @update:openai-mode="openaiMode = $event"
        @update:thinking-level="thinkingLevel = $event"
      />
      <TabBar
        :active-id="activeId"
        :session-list="sessionList"
        @switch="switchSession"
        @rename="renameSession"
      />
      <ChatList
        :session="session"
        :editing-seq="editingSeq"
        :edit-draft="editDraft"
        :sel="sel"
        :toggle="toggle"
        :modify="modify"
        :save-edit="saveEdit"
        :cancel-edit="cancelEdit"
        @update:edit-draft="editDraft = $event"
      />
      <Composer
        :msg-input="msgInput"
        :busy="busy"
        :send="send"
        @update:msg-input="msgInput = $event"
      />
      <AboutDialog
        :open="aboutOpen"
        @update:open="aboutOpen = $event"
      />
      <CloseTabDialog
        :open="closeTabOpen"
        :tab-label="closeTabLabel"
        @update:open="closeTabOpen = $event"
        @confirm="confirmCloseTab"
      />
    </div>
  </q-layout>
</template>
