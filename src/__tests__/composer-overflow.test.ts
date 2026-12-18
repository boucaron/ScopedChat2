import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

// COMPOSER FOOTER OVERFLOW PINS (2026-12-18, the owner's ordered ask: "check whether
// ScopedChat2 is impacted by the assistant-footer overflow defect just fixed in NoteNode,
// and if so fix it there"). These two pins guard the dated block at the tail of
// src/styles/app.css; the sibling fix is NoteNode 68f04d9.
//
// WHY A STYLESHEET READ, AND WHY FROM DISK. This suite has 0 CSS-read pin of its own --
// jsdom reads no CSS (menu-bar.test.ts names it outright), vitest.config.ts states "Quasar /
// Vditor CSS is not needed in jsdom tests (tests assert DOM/behavior, not styles)", and every
// style claim the repo does make rides an INLINE style attribute (session-tabs.test.ts
// border-radius, menu-bar.test.ts translateX). A mounted render therefore cannot see
// max-height or overflow AT ALL -- those rules live only in the stylesheet -- so a render pin
// would prove 0 of this fix. Two source-read idioms were probed before this one was kept:
//   - `import css from '../styles/app.css?raw'` -> probe: a string of LENGTH 0. Vitest stubs
//     CSS imports (its `css` option stands off by default and this config never turns it on),
//     so Vite's `?raw` never reaches the file. 0 config was changed to force it: flipping
//     `css` on for every suite to feed one test is a wider blast radius than this fix.
//   - `new URL('../styles/app.css', import.meta.url)` -> probe: TypeError "The URL must be of
//     scheme file". Under the jsdom environment import.meta.url is not a file: URL.
// So the pin reads the file from disk at the project root (vitest runs with cwd = repo root)
// -- the SAME file main.ts:11 imports last, after quasar.css and vditor's own css, i.e. the
// cascade the browser ships. 0 selector is re-declared in code and 0 computed style is faked:
// the pin only asks whether the cascade carries the cap AND a bar. Every block of a selector
// is read, because the fix is append-only -- the cap and the bar stand in separate blocks.

const css: string = readFileSync(path.resolve(process.cwd(), 'src/styles/app.css'), 'utf8')

/** Every `{...}` body written for `selector` across the whole file, in file order. */
function blocks(selector: string): string[] {
  const needle = `${selector} {`
  const out: string[] = []
  let i = css.indexOf(needle)
  while (i >= 0) {
    const end = css.indexOf('\n}', i)
    out.push(css.slice(i, end))
    i = css.indexOf(needle, end)
  }
  return out
}

describe('composer footer overflow (2026-12-18)', () => {
  it('the 50vh footer cap carries a bar -- .native-composer caps AND scrolls', () => {
    const all = blocks('.native-composer').join('\n')
    // The standing cap (app.css:576) must survive untouched...
    expect(all).toContain('max-height: 50vh')
    // ...and a bar must now stand with it: a cap with 0 overflow IS the defect.
    expect(all).toContain('overflow-y: auto')
  })

  it('the composer Vditor mount is bounded and scrolls inside the footer', () => {
    const all = blocks('.vditor-composer-vditor').join('\n')
    // 13px = the footer's own 12px padding (--sc-pad: 6px 8px) + its 1px border-top --
    // the inner content area of a 50vh border-box footer; arithmetic in the dated block.
    expect(all).toContain('max-height: calc(50vh - 13px)')
    // The mount needs its OWN bar, or the cap only moves where the spill paints.
    expect(all).toContain('overflow-y: auto')
  })
})
