<script lang="ts" setup>

// Back / forward navigation shown only inside a fork window. Pure presentational
// rendering of the two header chevrons; behavior lives in the parent's handlers.
// Native buttons with exact aria-labels (matched by the fork session-switch suite).
defineProps<{
  forkMode: boolean
  prevForkSession: () => void
  nextForkSession: () => void
}>()
</script>

<template>
  <button
    v-if="forkMode"
    @click="prevForkSession"
    aria-label="Previous session"
    title="Previous session (back)"
    class="q-btn nav-btn"
  >‹</button>
  <button
    v-if="forkMode"
    @click="nextForkSession"
    aria-label="Next session"
    title="Next session (forward)"
    class="q-btn nav-btn"
  >›</button>
</template>
