// The Write the page button belongs beside the finding kind in the card's top row. Linkedom has no
// layout engine, so this checks the DOM order and the click; boxes and overflow come from the real
// window in scripts/screens-drawer-finding-ui.mjs.
import { parseHTML } from 'linkedom'
import { act, type ReactNode } from 'react'
import type { Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLang } from '../src/shared/lang'
import type { WikiFinding, WikiWriter } from '../src/shared/types'
import type { View } from '../src/renderer/src/store'

const writers: WikiWriter[] = [{ agentId: 'lia', name: 'Lia', handle: 'lia', ok: true, manager: true }]
const call = vi.fn(async (method: string): Promise<unknown> => method === 'wikiHandoffCandidates' ? writers : {})
vi.mock('../src/renderer/src/rpc', () => ({ connect: vi.fn(async () => {}), disconnect: vi.fn(async () => {}), call }))
const go = vi.fn((_view: View): void => {})
vi.mock('../src/renderer/src/store', async (original) => {
  const real = await original<typeof import('../src/renderer/src/store')>()
  return { ...real, navigate: (view: View): void => go(view) }
})

const { window, document } = parseHTML('<!doctype html><html><body><div id="root"></div></body></html>')
Object.assign(globalThis, { window, document, HTMLElement: window.HTMLElement, Element: window.Element, Node: window.Node, IS_REACT_ACT_ENVIRONMENT: true })
Object.assign(window, { innerWidth: 1440, innerHeight: 900, tucano: {} })
Object.assign(globalThis, {
  matchMedia: () => ({ matches: false }),
  requestAnimationFrame: (f: () => void) => setTimeout(f, 0) as unknown as number,
  cancelAnimationFrame: (id: number) => clearTimeout(id),
  ResizeObserver: class { observe(): void {} unobserve(): void {} disconnect(): void {} }
})

const { FindingCard } = await import('../src/renderer/src/components/Wiki')
const { createRoot } = await import('react-dom/client')
const md = (t: string): ReactNode => <span>{t}</span>
const finding = (kind: WikiFinding['kind'], extra: Partial<WikiFinding> = {}): WikiFinding => ({
  id: 'f1', at: Date.now(), kind, pages: ['Release discipline'], text: 'A dated promise is out of date.', ...extra
})
let root: Root
const show = async (f: WikiFinding): Promise<void> => {
  await act(async () => root.render(<FindingCard f={f} md={md} />))
  await act(async () => new Promise((r) => setTimeout(r, 10)))
}
const writeButton = (): HTMLButtonElement | undefined =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => (b.textContent ?? '').includes('Write the page'))

beforeEach(() => {
  setLang('en')
  go.mockClear()
  call.mockClear()
  document.getElementById('root')!.innerHTML = ''
  root = createRoot(document.getElementById('root')!)
})
afterEach(async () => { await act(async () => root.unmount()) })

describe('Write the page on the finding card', () => {
  it('sits after the kind in the top row and opens the page editor with the finding name', async () => {
    await show(finding('broken', { name: 'Missing handbook' }))
    const card = document.querySelector<HTMLElement>('.wk-finding')!
    const top = card.querySelector<HTMLElement>('.wk-finding__top')!
    expect(top.parentElement?.classList.contains('wk-finding__head')).toBe(true)
    expect([...top.children].map((c) => c.className)).toEqual(['wk-finding__kind', 'btn btn--sm'])
    expect(top.querySelector('.wk-finding__kind')?.textContent).toContain('Missing page')
    const button = writeButton()!
    expect(button.querySelector('svg')).not.toBeNull()
    expect(card.querySelector('.wk-finding__actions')?.contains(button)).toBe(false)
    await act(async () => button.click())
    expect(go).toHaveBeenCalledWith({ kind: 'wiki', title: 'Missing handbook', edit: true })
  })

  it('is absent for a named finding with a pending change and for kinds outside broken and missing', async () => {
    await show(finding('missing', {
      name: 'Missing handbook',
      change: { id: 'c1', at: 1, by: 'review', state: 'pending', ops: [{ op: 'replace', page: 'Missing handbook', old: 'a', new: 'b' }] }
    }))
    expect(writeButton()).toBeUndefined()
    await show(finding('stale', { name: 'Release discipline' }))
    expect(writeButton()).toBeUndefined()
    await show(finding('broken'))
    expect(writeButton()).toBeUndefined()
  })
})
