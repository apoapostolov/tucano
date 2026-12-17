// The work drawer's Steer and Follow pills stay visible in their rows, and the drawer reads as the
// top of the composer field the way 0.7.0's working-line strips do. Computed styles and pixels come
// from the built app; this pins the rules they read.
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const css = readFileSync(new URL('../src/renderer/src/styles.css', import.meta.url), 'utf8')

it('fades Steer and Stop only inside a message, leaving drawer row pills visible', () => {
  const hidden = /\.conversation\s+([^{]+)\s*\{([^}]*opacity:\s*0;[^}]*visibility:\s*hidden;[^}]*)\}/.exec(css)
  expect(hidden?.[1]?.trim()).toBe('.msg :is(.steps__steer-pill, .steps__stop)')
  expect(css).not.toMatch(/\.conversation :is\(\.steps__steer-pill, \.steps__stop\)\s*\{[^}]*opacity:\s*0/)
})

it('attaches the work drawer to the composer like the working-line strips', () => {
  const strip = /\.composer-wrap :is\(([^)]*)\)\s*\{([^}]*)\}/g
  const selectors: string[] = []
  for (const m of css.matchAll(strip)) {
    if ((m[2] ?? '').includes('border-bottom: 0') && (m[2] ?? '').includes('border-radius: 20px 20px 0 0')) selectors.push(m[1] ?? '')
  }
  expect(selectors.at(-1)).toContain('.work-drawer')
  const joined = /\.composer-wrap:has\(> :is\(([^)]*)\)\) \.composer\s*\{([^}]*)\}/.exec(css)
  expect(joined?.[1]).toContain('.work-drawer')
  expect(joined?.[2]).toContain('border-top-left-radius: 0')
})
