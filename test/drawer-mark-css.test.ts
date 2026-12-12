// A drawer mark keeps the row's own text weight and colour, with the browser's yellow taken away.
// Computed styles and pixels come from scripts/screens-drawer-finding-ui.mjs; this pins the rule that
// those measurements read.
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const css = readFileSync(new URL('../src/renderer/src/styles.css', import.meta.url), 'utf8')

it('styles marks inside drawer rows without touching the composer mirror', () => {
  const rule = /\.work-row__text mark\s*\{([^}]*)\}/.exec(css)?.[1] ?? ''
  expect(rule).toContain('background-color: transparent')
  expect(rule).toContain('color: inherit')
  expect(rule).toContain('box-shadow: none')
  expect(rule).not.toContain('font-weight')
})
