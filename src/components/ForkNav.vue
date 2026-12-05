<script lang="ts" setup>

// Back / forward navigation shown only inside a fork window. Pure presentational
// rendering of the two header chevrons; behavior lives in the parent's handlers.
// Native buttons with exact aria-labels (matched by the fork session-switch
// suite). Strings are localized; en_US (the i18n fallback) keeps the default
// test locale's labels identical to the original English text.
import { useAppLocale } from '../i18n/app'

const { t } = useAppLocale()

defineProps<{
  forkMode: boolean
  prevForkSession: () => void
  nextForkSession: () => void
}>()
</script>

<template>
  <button
    v-if="forkMode"
    :aria-label="t('prevSession')"
    :title="t('prevSessionBack')"
    class="q-btn nav-btn"
    @click="prevForkSession"
  >
    <q-icon name="chevron_left" />
  </button>
  <button
    v-if="forkMode"
    :aria-label="t('nextSession')"
    :title="t('nextSessionForward')"
    class="q-btn nav-btn"
    @click="nextForkSession"
  >
    <q-icon name="chevron_right" />
  </button>
</template>
