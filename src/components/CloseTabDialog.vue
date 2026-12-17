<script lang="ts" setup>
import { useAppLocale } from '../i18n/app'

// The Close-tab VALIDATION dialog (17 Dec 2026, the owner's word "What is missing now is
// a close on a session for a given tab, add a menu entry, with a validation dialog"):
// the Session group's Close tab row raises THIS dialog before anything is removed --
// the same native overlay vocabulary the About dialog proved (backdrop closes on an
// outside tap, token-painted panel, head/body/foot), z 4000 so it stands above an open
// drawer like About does. The body names the tab with the exact words the pill wears
// (shared tabLabel) and says plainly that the session goes for good. Foot: Cancel
// (existing key) + the close verb (the menu row's own key) -- only the close verb emits
// 'confirm'; App.vue does the removal.
const props = defineProps<{
  open: boolean
  tabLabel: string
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'confirm'): void
}>()

const { t } = useAppLocale()
void props
</script>

<template>
  <div
    v-if="open"
    class="closetab-backdrop"
    @click="emit('update:open', false)"
  >
    <div
      class="closetab-dialog"
      role="dialog"
      aria-modal="true"
      :aria-label="t('closeTab')"
      @click.stop
    >
      <div class="closetab-head">
        {{ t('closeTab') }}
      </div>
      <div class="closetab-body">
        <p>{{ t('closeTabConfirm') }}</p>
        <p
          class="closetab-name"
        >
          {{ tabLabel }}
        </p>
      </div>
      <div class="closetab-foot">
        <button
          type="button"
          class="closetab-cancel"
          @click="emit('update:open', false)"
        >
          {{ t('cancel') }}
        </button>
        <button
          type="button"
          class="closetab-confirm"
          @click="emit('confirm')"
        >
          {{ t('closeTab') }}
        </button>
      </div>
    </div>
  </div>
</template>
