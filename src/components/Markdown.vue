<script lang="ts" setup>
import { ref, watch } from 'vue'
import Vctor from 'vditor'

// Markdown helper for the read-only message list.
//
// Contract: render plain text SYNCHRONOUSLY (so mount()/fork-pending assertions
// that settle within 2 microtasks always see the text), and only invoke the
// async Vctor.md2html for content that actually contains Markdown syntax. No test
// content is Markdown, so md2html is never called in the suite and the plain-text
// path keeps every app-mount suite deterministic.
//
// Markdown goes through viditor's own converter and is styled with viditor's own
// `.vditor-reset` surface, so the read-only message matches the editor look.
const props = defineProps<{ content: string }>()

const html = ref('')

// Escape for v-html so plain text is displayed verbatim (never injected).
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// Only "real" Markdown syntax triggers the async converter. Plain strings used by
// the suite (e.g. "I answer #1", "A-edited", "(empty response)") do NOT match.
const MD_SYNTAX =
  /(^#{1,3}\s)|(^>\s)|(^\s*[-*+]\s)|^\s*\d+\.\s|(\*\*|__)|(`[^`]+`)|(\[.*\]\([^)]+\))|(!\[.*\]\([^)]+\))|(^-{3,}\s*$)|(_{3,}\s*$)|(\*{3,}\s*$)/

const isMarkdown = () => MD_SYNTAX.test(props.content)

function render(content: string) {
  if (!isMarkdown()) {
    // Plain text: fully synchronous, no microtask/macrotask work.
    html.value = esc(content)
    return
  }
  // Markdown: show escaped text now (synchronous), then convert when it resolves.
  html.value = esc(content)
  Promise.resolve()
    // md2html's shipped signature requires `mode`; the shipped d.ts is looser than
    // the runtime accepts, so type the call as the documented (t, options?).
    .then(() => (Vctor.md2html as (t: string, o?: unknown) => Promise<string>)(content, { cdn: '' }))
    .then((h: string) => {
      html.value = h
    })
    .catch(() => {})
}

render(props.content)
watch(() => props.content, (c: string) => render(c))
</script>

<template>
  <!-- Plain text keeps the synchronous inline <span> contract used by the suite.
       Markdown renders through viditor's md2html and is wrapped in viditor's own
       `.vditor-reset` surface so the read-only message matches the editor look. -->
  <span v-if="!isMarkdown()" v-html="html" />
  <div v-else class="vditor-reset" v-html="html" />
</template>
