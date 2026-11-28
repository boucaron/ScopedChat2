// Vditor i18n for the app. Vditor ships 12 locales; the app supports a
// curated subset. Each module is generated from node_modules/vditor/dist/js/
// i18n/<lang>.js at the same major version and re-exports the translation
// object, which we pass inline (`i18n`) to Vditor so it never needs to fetch
// `<cdn>/dist/js/i18n/<lang>.js` from a CDN — keeps the build fully offline.
//
// Supported: German, English, Spanish, French, Japanese, Korean, Portuguese
// (Brazil), Russian, Simplified Chinese.
import de_DE from './de_DE'
import en_US from './en_US'
import es_ES from './es_ES'
import fr_FR from './fr_FR'
import ja_JP from './ja_JP'
import ko_KR from './ko_KR'
import pt_BR from './pt_BR'
import ru_RU from './ru_RU'
import zh_CN from './zh_CN'

// Vditor `lang` option values (keyof II18n) that the app supports.
export type VitorLangId =
  | 'de_DE'
  | 'en_US'
  | 'es_ES'
  | 'fr_FR'
  | 'ja_JP'
  | 'ko_KR'
  | 'pt_BR'
  | 'ru_RU'
  | 'zh_CN'

export const VITOR_LOCALES: Record<VitorLangId, Record<string, string>> = {
  de_DE,
  en_US,
  es_ES,
  fr_FR,
  ja_JP,
  ko_KR,
  pt_BR,
  ru_RU,
  zh_CN,
}

// Vlator falls back to `zh_CN`; English is the app's neutral default when the
// browser language isn't in the supported set.
export const DEFAULT_VLANG: VitorLangId = 'en_US'

// Base language tag -> supported Vlator langId. Traditional Chinese variants
// (zh_TW/zh_HK) and unsupported languages fall through to DEFAULT_VLANG.
const BASE_TO_VLANG: Record<string, VitorLangId> = {
  de: 'de_DE',
  en: 'en_US',
  es: 'es_ES',
  fr: 'fr_FR',
  ja: 'ja_JP',
  ko: 'ko_KR',
  pt: 'pt_BR',
  ru: 'ru_RU',
  zh: 'zh_CN',
}

export function resolveVitorLang(input?: string): VitorLangId {
  const base = (input || '').toLowerCase().split(/[-_]/)[0]
  return BASE_TO_VLANG[base] ?? DEFAULT_VLANG
}
