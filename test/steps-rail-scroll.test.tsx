// Upstream PR 327's scroll-aware steps handle, kept in the driver's one-click form: the handle is a
// button beside the steps, folds them from wherever the run has scrolled, and brings the folded line
// into view. Adapted from the upstream test to the driver's stepsOpen toggle and fold-memory shape.
import { parseHTML } from 'linkedom'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLang } from '../src/shared/lang'
import type { Message, Step } from '../src/shared/types'
import type { State } from '../src/renderer/src/store'

const { window, document } = parseHTML('<!doctype html><html><body><div id="root"></div></body></html>')
Object.assign(globalThis, { window, document, HTMLElement: window.HTMLElement, Element: window.Element, Node: window.Node, IS_REACT_ACT_ENVIRONMENT: true, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) })
Object.assign(document, { oninput: null })
Object.assign(window, { innerWidth: 1280, innerHeight: 800, tucano: {} })
const scrolled: { className: string; options?: unknown }[] = []
window.HTMLElement.prototype.scrollIntoView = function scrollIntoView(this: HTMLElement, options?: unknown) {
  scrolled.push({ className: this.className, options })
}
Object.assign(globalThis, {
  requestAnimationFrame: (f: () => void) => setTimeout(f, 0) as unknown as number,
  cancelAnimationFrame: (id: number) => clearTimeout(id),
  ResizeObserver: class { observe(): void {} unobserve(): void {} disconnect(): void {} }
})

let fake: State
vi.mock('../src/renderer/src/store', async (original) => {
  const real = await original<typeof import('../src/renderer/src/store')>()
  return {
    ...real,
    useStore: <T,>(select: (s: State) => T): T => select(fake),
    getState: () => fake,
    useLiveThoughtState: () => undefined,
    useLiveText: (m: Message) => m.text,
    stopRun: () => {},
    sendMessage: () => {}
  }
})

const { createRoot } = await import('react-dom/client')
const realStore = await vi.importActual<typeof import('../src/renderer/src/store')>('../src/renderer/src/store')
const { RunSteps } = await import('../src/renderer/src/components/Conversation')

const steps: Step[] = [
  { id: 's1', label: 'Read the skill', status: 'done', ms: 120 },
  { id: 's2', label: 'Ran the query', status: 'done', ms: 400 }
]
const reply = (status: 'done' | 'working'): Message => ({
  id: 'm1', conversationId: 'dm', author: { kind: 'agent', id: 'a1' }, text: 'feito', at: Date.now() - 5000,
  run: { status, steps }
})

let root: Root
beforeAll(() => setLang('en'))
beforeEach(() => {
  scrolled.length = 0
  fake = { ...realStore.getState(), ready: true, settings: { ...realStore.getState().settings, stepsOpen: false } } as State
  document.getElementById('root')!.innerHTML = ''
  root = createRoot(document.getElementById('root')!)
})
afterEach(() => act(() => root.unmount()))

const mount = async (message: Message): Promise<void> => { await act(async () => void root.render(<RunSteps message={message} />)) }
const el = (sel: string): HTMLElement | null => document.querySelector(sel) as HTMLElement | null
const settled = async (): Promise<void> => { await act(async () => new Promise((ok) => setTimeout(ok, 5))) }
const click = async (node: HTMLElement): Promise<void> => {
  await act(async () => {
    const ev = new window.Event('click', { bubbles: true, cancelable: true })
    Object.defineProperty(ev, 'detail', { value: 1 })
    node.dispatchEvent(ev)
  })
}

describe('the scroll-aware steps handle', () => {
  it('folds with one click from where the person reads and brings the line into view', async () => {
    await mount(reply('done'))
    await act(async () => el('.steps__toggle')!.click())
    expect(el('.steps__list')).not.toBeNull()
    await settled()
    scrolled.length = 0
    await click(el('.steps__rail')!)
    await settled()
    expect(el('.steps__list')).toBeNull()
    expect(el('.steps__rail')).not.toBeNull()
    expect(scrolled.at(-1)).toEqual({ className: expect.stringContaining('steps'), options: { block: 'nearest' } })
  })

  it('folds a working run without waiting for the toggle at the top', async () => {
    fake = { ...fake, settings: { ...fake.settings, stepsOpen: true } } as State
    await mount(reply('working'))
    expect(el('.steps__list')).not.toBeNull()
    await click(el('.steps__rail')!)
    expect(el('.steps__list')).toBeNull()
    expect(el('.steps')).not.toBeNull()
  })
})
