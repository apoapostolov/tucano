// Item 678: Settings › Notifications › "Use Tucano theme". Off by default; on, the whole enhanced
// card wears the selected 0.9.0 look on the light or dark side the Skin row picked. The neutral OS
// skin keeps its own look when the toggle is off.
import { readFileSync } from 'node:fs'
import { parseHTML } from 'linkedom'
import { act } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLang } from '../src/shared/lang'
import { noticeOf } from '../src/shared/notice'
import { DEFAULT_SKIN, SKINS } from '../src/shared/skins'
import { PERSONAL_SETTINGS } from '../src/core/policy-people'
import { settingsPatchError } from '../src/core/settings-patch'
import { NotificationCard } from '../src/renderer/src/components/Pages'
import type { CoreEvent } from '../src/shared/rpc'
import type { NoticeFeed } from '../src/shared/notice'
import type { Agent, Settings } from '../src/shared/types'

const settings = (over: Partial<Settings['notice']> = {}, skin?: Settings['skin']): Settings =>
  ({ workspaceName: 'Casa', context: '', skin, notice: over }) as Settings
const drawn = (s: Settings): string => renderToStaticMarkup(<NotificationCard settings={s} update={() => {}} />)

const { window, document } = parseHTML('<!doctype html><html><body><div id="root"></div></body></html>')
Object.assign(globalThis, {
  window,
  document,
  HTMLElement: window.HTMLElement,
  Node: window.Node,
  IS_REACT_ACT_ENVIRONMENT: true,
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
})
Object.assign(document, { elementFromPoint: () => null })
Object.assign(globalThis, { requestAnimationFrame: () => 0, cancelAnimationFrame: () => undefined })
Object.assign(window, { requestAnimationFrame: () => 0, cancelAnimationFrame: () => undefined })
const handed: Record<string, (p: unknown) => void> = {}
const mockTucano = {
  testNotify: () => Promise.resolve('shown'),
  notifyState: () => 'on',
  notice: {
    onPush: (cb: (p: unknown) => void) => (handed['push'] = cb),
    onClear: () => undefined,
    onPlace: (cb: (p: unknown) => void) => (handed['place'] = cb),
    onDemo: () => undefined,
    onCursor: () => undefined,
    hit: () => undefined,
    count: () => undefined,
    open: () => undefined,
    pick: () => undefined,
    demo: () => undefined
  }
}
Object.assign(window, { tucano: mockTucano })

const lia: Agent = { id: 'a1', name: 'Lia', handle: 'lia', role: '', color: 'sky', instructions: '', modelId: 'sonnet', effort: 'low', limit: 1_000_000, used: 0, grants: {}, memory: 'auto', computer: false, archived: false, owner: 'ana' }
const feed = (over: Partial<Settings> = {}, notice: Partial<Settings['notice']> = {}): NoticeFeed => ({
  rules: noticeOf({ ...over, notice }),
  language: 'en',
  agents: [lia],
  conversations: [{ id: 'c1', name: 'vendas', kind: 'channel' }],
  inbox: { approvals: [], questions: [] }
})

let current = feed()
const hearing = new Set<(e: CoreEvent) => void>()
vi.mock('../src/renderer/src/rpc', () => ({
  connect: (cb: (e: CoreEvent) => void) => {
    hearing.add(cb)
    return Promise.resolve()
  },
  call: () => Promise.resolve(current)
}))

const { createRoot } = await import('react-dom/client')
const { NoticeWindow } = await import('../src/renderer/src/notice/Notice')

beforeEach(() => {
  setLang('en')
  current = feed()
  hearing.clear()
})
afterEach(() => {
  setLang('pt')
})

describe('the setting', () => {
  it('is off by default, and carries the selected look and the flag in the rules', () => {
    expect(noticeOf({})).toMatchObject({ mode: 'enhanced', theme: false, look: DEFAULT_SKIN, skin: 'system' })
    expect(noticeOf({ skin: 'mata', notice: { theme: true, skin: 'dark' } })).toMatchObject({ theme: true, look: 'mata', skin: 'dark' })
    for (const look of SKINS) expect(noticeOf({ skin: look, notice: { theme: true } }).look).toBe(look)
    // A skin outside the 0.9.0 looks falls back to the default one.
    expect(noticeOf({ skin: 'desconhecido' as Settings['skin'], notice: { theme: true } }).look).toBe(DEFAULT_SKIN)
  })

  it('passes settingsPatchError, stays in personal settings and survives keepOnly', () => {
    expect(settingsPatchError({ notice: { theme: true } })).toBeUndefined()
    expect(settingsPatchError({ notice: { theme: false } })).toBeUndefined()
    expect(settingsPatchError({ notice: 'yes' })).toBeDefined()
    expect(PERSONAL_SETTINGS).toContain('notice')
    const db = readFileSync('src/core/db.ts', 'utf8')
    expect(/private keepOnly[\s\S]*?const kept = new Set\(\[([^\]]*)\]/.exec(db)?.[1]).toContain("'notice'")
    const core = readFileSync('src/core/index.ts', 'utf8')
    expect(/noticeFeed:[\s\S]{0,400}?rules: noticeOf\(mine\)/.test(core)).toBe(true)
  })

  it('draws "Use Tucano theme" above Skin, off by default and on when set', () => {
    const off = drawn(settings())
    const on = drawn(settings({ theme: true }))
    const index = (html: string, word: string): number => html.indexOf(word)
    expect(off).toContain('Use Tucano theme')
    expect(on).toContain('Use Tucano theme')
    expect(index(off, 'Use Tucano theme')).toBeGreaterThan(0)
    expect(index(off, 'Use Tucano theme')).toBeLessThan(index(off, '>Skin<'))
    expect(index(on, 'Use Tucano theme')).toBeLessThan(index(on, '>Skin<'))
    expect(off).toContain('aria-checked="false"')
    expect(on).toContain('aria-checked="true"')
  })
})

describe('the notice page', () => {
  const host = document.createElement('div')
  let root: ReturnType<typeof createRoot>

  const paint = async (s: Settings): Promise<void> => {
    current = feed(s, s.notice ?? {})
    await act(async () => {
      root.render(<NoticeWindow />)
      await new Promise((r) => setTimeout(r, 50))
    })
  }

  beforeEach(() => {
    document.body.appendChild(host)
    root = createRoot(host)
  })
  afterEach(async () => {
    await act(async () => root.unmount())
    host.remove()
  })

  const refresh = async (s: Settings): Promise<void> => {
    current = feed(s, s.notice ?? {})
    await act(async () => {
      for (const hear of hearing) hear({ type: 'settings' } as CoreEvent)
      await new Promise((r) => setTimeout(r, 180))
    })
  }

  it('uses the neutral OS skin when the toggle is off, and the look and side when it is on', async () => {
    await paint(settings({}, 'mata'))
    const rootEl = document.documentElement
    expect(rootEl.dataset['noticeSkin']).toBe('light')
    expect(rootEl.dataset['skin']).toBeUndefined()
    expect(rootEl.dataset['noticeTheme']).toBeUndefined()
    expect(rootEl.dataset['theme']).toBe('light')
    expect(rootEl.style.colorScheme).toBe('light')

    await refresh(settings({ theme: true }, 'mata'))
    expect(rootEl.dataset['skin']).toBe('mata')
    expect(rootEl.dataset['noticeSkin']).toBeUndefined()
    expect(rootEl.dataset['noticeTheme']).toBe('true')
    expect(rootEl.dataset['theme']).toBe('light')

    // Skin chooses the side of the selected look; System follows notice:place.
    await refresh(settings({ theme: true, skin: 'dark' }, 'mata'))
    expect(rootEl.dataset['skin']).toBe('mata')
    expect(rootEl.dataset['theme']).toBe('dark')
    expect(rootEl.style.colorScheme).toBe('dark')

    await act(async () => handed['place']!({ up: true, dark: true, accent: '#d9581a' }))
    await refresh(settings({ theme: true, skin: 'system' }, 'mata'))
    expect(rootEl.dataset['skin']).toBe('mata')
    expect(rootEl.dataset['theme']).toBe('dark')

    // Switching to another look and back to off updates live without leaving the neutral skin marked.
    await refresh(settings({ theme: true, skin: 'light' }, 'praia'))
    expect(rootEl.dataset['skin']).toBe('praia')
    expect(rootEl.dataset['theme']).toBe('light')
    await refresh(settings({ theme: false, skin: 'dark' }, 'praia'))
    expect(rootEl.dataset['skin']).toBeUndefined()
    expect(rootEl.dataset['noticeSkin']).toBe('dark')
    expect(rootEl.dataset['noticeTheme']).toBeUndefined()
    expect(rootEl.dataset['theme']).toBe('dark')
  })
})

describe('the whole card under the look', () => {
  const css = readFileSync('src/renderer/src/notice/notice.css', 'utf8')
  const skins = readFileSync('src/renderer/src/skins.css', 'utf8')

  it('keeps the neutral skin on its own attribute so it cannot fight the looks', () => {
    expect(css).toContain("html[data-notice-skin='light']")
    expect(css).toContain("html[data-notice-skin='dark']")
    expect(css).not.toContain("html[data-skin='light']")
    expect(css).not.toContain("html[data-skin='dark']")
  })

  it('paints the surface, buttons, badges and deck from the look', () => {
    const themed = /html\[data-notice-theme='true'\] .nc \{[\s\S]*?\}/.exec(css)?.[0] ?? ''
    expect(themed).toContain('var(--panel)')
    expect(themed).toContain('var(--border-strong)')
    expect(css).toContain("html[data-notice-theme='true'] .nc .btn--primary,\nhtml[data-notice-theme='true'] .nc-deck__count {\n  background: var(--primary);")
    expect(css).toContain("html[data-notice-theme='true'] .nc-ghost {\n  border-color: var(--border-strong);")
    // The rest of the card is already on the look's tokens.
    for (const part of ['.nc__badge', '.nc-ghost', '.nc-deck__count', '.nc__ring', '.nc__block .ask', '.nc__table', '.nc__tog', '.nc__choice', '.approval__call', '.ask-option'])
      expect(css + readFileSync('src/renderer/src/styles.css', 'utf8')).toContain(part)
  })

  it('defines every 0.9.0 look in light and dark through light-dark()', () => {
    for (const look of SKINS) {
      const start = skins.indexOf(`:root[data-skin='${look}'][data-skin][data-skin],\n.skin-tile[data-skin='${look}'] {`)
      expect(start, look).toBeGreaterThan(0)
      const block = skins.slice(start, skins.indexOf('\n}', start))
      expect(block, look).toContain('--panel: light-dark(')
      expect(block, look).toContain('--text: light-dark(')
      expect(block, look).toContain('--accent: light-dark(')
      expect(block, look).toContain('--primary: light-dark(')
    }
  })
})
