<script lang="ts" setup>
import { useAppLocale } from '../i18n/app'

// The About dialog (17 Dec 2026, the owner's word "do it" on the About-dialog ask):
// a small, native overlay built on the Settings dialog's proven vocabulary -- backdrop
// that closes on an outside tap, a token-painted panel, a Close button. Opened from the
// About row of the View menu group (bar AND drawer share that builder; App.vue owns the
// one flag). NoteNode's precedent measured this day (AboutDialog.vue:1-22 there): titled
// dialog, a version line, a Close -- 0 logo/author fields here (this app carries 0 logo
// asset, and 0 author string is kept by hand).
// Every string is asked from the locale at RENDER time, so a language change mid-dialog
// re-draws it -- the same R8.3 habit NoteNode applies to its dialogs.
defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
}>()

const { t } = useAppLocale()

// The version is INJECTED at build time (define VITE_APP_VERSION in vite.config.ts and
// vitest.config.ts, read from package.json) -- 0 hand-copied number can drift. The 'dev'
// arm answers only if some run forgot the define.
const version: string = import.meta.env.VITE_APP_VERSION ?? 'dev'

// The logo path is a BOUND constant, not a static template src (finding, 17 Dec 2026):
// Vue rewrites a static <img src="/logo.png"> into a Vite asset import, and under vitest
// that resolution dies with "'filename' must be ... 'file:///logo.png'" -- every suite
// that mounts the app fails at load. A runtime string skips the rewrite entirely.
const LOGO_SRC = '/logo.png'
</script>

<template>
  <div
    v-if="open"
    class="about-backdrop"
    @click="emit('update:open', false)"
  >
    <div
      class="about-dialog"
      role="dialog"
      aria-modal="true"
      :aria-label="t('about')"
      @click.stop
    >
      <!-- The app logo (17 Dec 2026, the owner's word "...and put it in the about dialog").
         The SAME asset the README carries -- public/logo.png, served at / -- superseding the
         "0 logo asset" line in the header comment above. The alt text is the brand name,
         a constant like the repo URL below, 0 i18n. -->
      <img
        class="about-logo"
        :src="LOGO_SRC"
        alt="ScopedChat2"
      >
      <div class="about-head">
        {{ t('about') }}
      </div>
      <div class="about-body">
        <p>{{ t('aboutBody') }}</p>
        <p>{{ t('aboutVersion') }}: {{ version }}</p>
        <p>{{ t('aboutLicense') }}: BSD Zero-Clause</p>
        <!-- The repo link + the copyright line (17 Dec 2026, the owner's word "Ok put a link
             to the github repo, and the copyright notice and it is ok"): both are constants,
             not i18n keys -- a URL and a legal notice say the same in every language, the
             same handling the license string already gets. The URL mirrors git remote (origin,
             read this day); the copyright is the LICENSE file's first line, verbatim. -->
        <p>
          <a
            href="https://github.com/boucaron/ScopedChat2"
            target="_blank"
            rel="noopener noreferrer"
          >https://github.com/boucaron/ScopedChat2</a>
        </p>
        <p>Copyright (c) 2026, ScopedChat contributors</p>
      </div>
      <div class="about-foot">
        <button
          type="button"
          @click="emit('update:open', false)"
        >
          {{ t('closeAbout') }}
        </button>
      </div>
    </div>
  </div>
</template>
