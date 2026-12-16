// Pinned behavior of the ported NoteNode decision (src/darkMode.ts): the
// boot reader answers YES / NO / NOTHING / BROKEN, and only YES is dark.
import { describe, expect, it } from 'vitest'

import {
  PREFERS_DARK_QUERY,
  editorTheme,
  isDark,
  prefersDarkAtBoot,
  setDayMode,
  setNightMode,
} from '../darkMode'

describe('prefersDarkAtBoot', () => {
  it('YES: a reader whose matches is exactly true', () => {
    expect(prefersDarkAtBoot(() => ({ matches: true }))).toBe(true)
  })

  it('NO: matches false stays light', () => {
    expect(prefersDarkAtBoot(() => ({ matches: false }))).toBe(false)
  })

  it('NOTHING: no reader at all (node run, SSR) fails safe to light', () => {
    expect(prefersDarkAtBoot()).toBe(false)
  })

  it('BROKEN: a throwing reader fails safe to light', () => {
    expect(
      prefersDarkAtBoot(() => {
        throw new Error('no matchMedia in this environment')
      }),
    ).toBe(false)
  })

  it('NOTHING-ISH: an answer with no matches property is not dark', () => {
    expect(prefersDarkAtBoot(() => ({}) as { matches: boolean })).toBe(false)
  })

  it('the query is the value Quasar asks, copied not called', () => {
    expect(PREFERS_DARK_QUERY).toBe('(prefers-color-scheme: dark)')
  })
})

describe('editorTheme', () => {
  it('maps the flag the way NoteNode maps it', () => {
    expect(editorTheme(true)).toBe('dark')
    expect(editorTheme(false)).toBe('classic')
  })
})

describe('mode writers (the one-owner pair)', () => {
  it('setNightMode moves the flag and the body--dark class together', () => {
    setNightMode()
    expect(isDark.value).toBe(true)
    expect(document.body.classList.contains('body--dark')).toBe(true)
  })

  it('setDayMode is the mirror', () => {
    setDayMode()
    expect(isDark.value).toBe(false)
    expect(document.body.classList.contains('body--dark')).toBe(false)
  })
})
