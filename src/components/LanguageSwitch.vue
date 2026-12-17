<script lang="ts" setup>
import { useAppLocale, LOCALE_NAMES } from '../i18n/app'
import type { AppLocale } from '../i18n/app'

// Language switcher. Uses the shared app locale, so picking a language updates
// the whole app (UI strings + Vditor) on the fly. A native <select> keeps it
// lightweight and keyboard-accessible; the visible labels are the native
// language names (e.g. "Deutsch", "日本語").
const { locale, setLocale, t } = useAppLocale()

// Native (not RTL, not right-to-left) order: German first, Chinese last.
const ORDERED: AppLocale[] = [
  'de_DE',
  'en_US',
  'es_ES',
  'fr_FR',
  'ja_JP',
  'ko_KR',
  'pt_BR',
  'ru_RU',
  'zh_CN',
]

function onChange(e: Event) {
  setLocale((e.target as HTMLSelectElement).value as AppLocale)
}
</script>

<template>
  <div
    class="lang-switch"
    :title="t('language')"
  >
    <span class="lang-switch__label">{{ t('language') }}</span>
    <select
      class="lang-switch__select native-select"
      :value="locale"
      :aria-label="t('languageLabel')"
      @change="onChange"
    >
      <option
        v-for="l in ORDERED"
        :key="l"
        :value="l"
      >
        {{ LOCALE_NAMES[l] }}
      </option>
    </select>
  </div>
</template>

<style scoped>
.lang-switch {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}
.lang-switch__label {
  color: inherit;
  opacity: 0.75;
}
.lang-switch__select {
  font: inherit;
  padding: 2px 4px;
  border-radius: 4px;
}
</style>
