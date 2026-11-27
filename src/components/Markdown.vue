<script lang="ts" setup>
import VEditor from './VEditor.vue'

const props = defineProps<{ content: string }>()

// Read-only message rendering, reusing the SAME VEditor/Vditor instance the
// inline-edit box mounts (classic interface, `disabled` → read-only). Edit and
// read-only both render through Vditor, so the read-only message renders all
// Markdown features and follows the editor look / dark-mode theming path — the
// old md2html + `.md-content` surface did not render several features.
//
// Test contract (all app-mount suites): VEditor's real instance only mounts in
// the browser. Under `import.meta.env.MODE === 'test'` it would fall back to a
// native <textarea> whose value is NOT in textContent, so read-only items would
// report empty text. No content in the suite is Markdown, so plain text is
// rendered synchronously in a <span> under test mode — the suite never mounts a
// Vditor instance for read-only.
const isTest = import.meta.env.MODE === 'test'

// Escape for v-html so plain text is displayed verbatim (never injected).
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
</script>

<template>
  <!-- Read-only: the SAME Vditor instance as the edit box (read-only, `busy`).
       mountClass is kept off the composer rule so the read-only message does not
       inherit the footer composer's flex/border styling. Under test/jsdom the
       plain <span> keeps item text in textContent. -->
  <VEditor
    v-if="!isTest"
    :value="content"
    :busy="true"
    :placeholder="''"
    :mountClass="'vditor-readonly'"
  />
  <span v-else v-html="esc(content)" />
</template>
