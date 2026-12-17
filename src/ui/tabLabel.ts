import type { AppKey } from '../i18n/app'
import type { Session } from '../types'

/** One tab label for EVERY surface that names a tab (extracted 17 Dec 2026 from
 *  TabBar.vue so the Close-tab dialog names the tab with the exact words the tab
 *  itself wears): stored title first, else the first visible user message's first
 *  line, else the localized 'Session N'. 0 clipping here -- visual ellipsis is CSS
 *  work (the tooltip-carrying rule of 17 Dec stands untouched). */
export function tabLabel(s: Session, i: number, t: (key: AppKey) => string): string {
  const stored = (s.title || '').trim()
  if (stored) return stored
  const first = s.items.find((it) => it.role === 'user' && !it.hidden && it.content.trim())
  const text = first ? first.content.trim().split('\n')[0] : ''
  if (!text) return `${t('sessionTab')} ${i + 1}`
  return text
}
