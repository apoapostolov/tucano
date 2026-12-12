// Item 552 proof: a work drawer inside an open thread, scoped to that thread.
// Build first, then run: npm run build && node scripts/screens-thread-work-drawer.mjs [out-dir]
// The harness boots the real built app twice: once to create a scratch database, once after seeding.
// TUCANO_DATA is scratch, engines are fake, telemetry is off, and the live profile is never touched.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { ROOT, close, openApp, setRun, shot, settle, until, writeFrames } from './screens/lib.mjs'

const OUT = resolve(process.argv[2] ?? 'C:/tmp/frames/thread-work-drawer')
const SIZES = ['1440x900', '420x900']
const HOLD = 60_000
const env = { TUCANO_TELEMETRY: 'off', TUCANO_FAKE_HOLD_MS: String(HOLD) }
const messages = {
  root: 'ROOT: thread with its own drawer',
  inside: 'INSIDE: context in the thread',
  queued: 'QUEUED: thread drawer row',
  other: 'OTHER: a different thread',
  otherReply: 'OTHER REPLY: must not appear in the open thread drawer',
  running: 'sem pressa com a skill `drawer-demo` to keep THREAD WORK running',
  parent: 'sem pressa com a skill `drawer-demo` to keep PARENT WORK running'
}
const fragments = {
  root: 'ROOT: thread with its own drawer',
  queued: 'QUEUED: thread drawer row',
  running: 'THREAD WORK',
  parent: 'PARENT WORK',
  other: 'OTHER:'
}

mkdirSync(OUT, { recursive: true })
setRun({ tag: 'after', app: ROOT, out: OUT })

function seed(data) {
  const db = new DatabaseSync(`${data}/tucano.db`)
  const me = db.prepare("SELECT id FROM people WHERE role = 'owner' LIMIT 1").get()?.id
  const lia = db.prepare("SELECT id FROM agents WHERE handle = 'lia' LIMIT 1").get()?.id
  const channel = db.prepare("SELECT id FROM conversations WHERE kind = 'channel' AND name IN ('engineering', 'engenharia') LIMIT 1").get()?.id
  if (!me || !lia || !channel) throw new Error('seed: scratch workspace lacks the owner, Lia or the engineering channel')
  const at = Date.now()
  const put = db.prepare('INSERT INTO messages (id, conversation_id, author_kind, author_id, text, at, run, thread_id, send_mode, queue_pos) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
  const done = (work) => JSON.stringify({ status: 'done', steps: [], work, endedAt: at - 60_000 })
  // The root is an agent reply that ended: it counts as a session in the thread's own drawer.
  put.run('td-root', channel, 'agent', lia, messages.root, at - 300_000, done(messages.root), null, null, null)
  put.run('td-inside', channel, 'person', me, messages.inside, at - 290_000, null, 'td-root', null, null)
  // Agent-authored queue rows stay put in the core, so the queue state is stable through both sizes.
  put.run('td-queued', channel, 'agent', lia, messages.queued, at - 280_000, null, 'td-root', 'queue', 1)
  put.run('td-other-root', channel, 'person', me, messages.other, at - 270_000, null, null, null, null)
  put.run('td-other-reply', channel, 'agent', lia, messages.otherReply, at - 260_000, done(messages.otherReply), 'td-other-root', null, null)
  // The fake engine holds a reply that reads this skill, so both live sessions stay running while
  // the two viewports are captured.
  db.prepare('INSERT INTO skills (id, name, description, body, agents, state, created_at, updated_at) VALUES (?, ?, ?, ?, \'[]\', \'active\', ?, ?) ON CONFLICT (id) DO UPDATE SET updated_at = excluded.updated_at')
    .run('drawer-demo-proof', 'drawer-demo', 'A skill for the proof run', 'Read this, then go on.', at - 300_000, at - 300_000)
  db.close()
}

const viewport = (size) => {
  const [width, height] = size.split('x').map(Number)
  return { width, height }
}

// Read the built DOM, not a screenshot impression: which drawer sits where, which rows it holds and
// whether anything overflows its own box.
const look = (t) => t.win.evaluate(() => {
  const box = (el) => {
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) }
  }
  const overflow = (el) => el ? Math.max(0, el.scrollWidth - el.clientWidth) : null
  const all = [...document.querySelectorAll('.work-drawer')]
  const threadDrawer = all.find((el) => el.closest('.side-panel--thread')) ?? null
  const parentDrawer = all.find((el) => !el.closest('.side-panel')) ?? null
  const panel = document.querySelector('.side-panel--thread')
  const field = panel?.querySelector('.composer textarea')
  const list = threadDrawer?.querySelector('.work-drawer__list')
  const rowsOf = (drawer) => [...(drawer?.querySelectorAll('.work-row') ?? [])].map((row) => ({
    text: (row.textContent ?? '').trim(),
    threadButtons: row.querySelectorAll('.work-row__thread-btn').length,
    queued: row.classList.contains('work-row--queued'),
    done: row.classList.contains('work-row--done')
  }))
  return {
    threadPanel: !!panel,
    threadDrawer: !!threadDrawer,
    parentDrawer: !!parentDrawer,
    aboveField: !!threadDrawer && !!field && threadDrawer.getBoundingClientRect().bottom <= field.getBoundingClientRect().top,
    count: threadDrawer?.querySelector('.work-drawer__count')?.textContent?.trim() ?? null,
    parentCount: parentDrawer?.querySelector('.work-drawer__count')?.textContent?.trim() ?? null,
    rows: rowsOf(threadDrawer),
    parentRows: rowsOf(parentDrawer),
    boxes: { panel: box(panel), drawer: box(threadDrawer), field: box(field), list: box(list) },
    overflow: {
      document: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
      panel: overflow(panel),
      drawer: overflow(threadDrawer),
      list: overflow(list)
    }
  }
})

const rows = []
const errors = []
const first = await openApp({ size: SIZES[0], seed: 1, locale: 'en-US', fake: true, env })
// The scratch database and its migrations exist only after the first workspace has drawn.
await until(first.win, '.sidebar', { timeout: 60_000 })
await settle(first, 500)
const data = first.data
await close(first)
seed(data)

const t = await openApp({ data, size: SIZES[0], seed: 1, locale: 'en-US', fake: true, env })
try {
  const selectors = {
    threadDrawer: '.side-panel--thread .work-drawer',
    parentDrawer: '.composer-wrap > .work-drawer',
    threadRows: '.side-panel--thread .work-drawer .work-row',
    queuedRow: '.side-panel--thread .work-drawer .work-row--queued',
    threadButton: '.side-panel--thread .work-drawer .work-row__thread-btn'
  }

  // The parent conversation first: its own drawer is there, and the thread has no drawer yet.
  await until(t.win, '.sidebar .nav-item', { timeout: 60_000 })
  await t.win.locator('.sidebar .nav-item', { hasText: 'engineering' }).first().click()
  await until(t.win, '.composer textarea')
  await settle(t, 400)
  const beforeFrame = await shot(t, '00-channel-before-thread')
  rows.push({
    selector: selectors.parentDrawer, state: 'parent conversation, thread closed', viewport: SIZES[0],
    expected: { threadDrawer: false, parentDrawer: true }, computed: await look(t), frame: beforeFrame,
    data: { proves: 'Before opening a thread there is no thread drawer; the parent drawer is present.' }
  })

  // Open the seeded thread, then start one reply inside it with the fake engine held working.
  await until(t.win, '[data-id="td-root"] .thread-link, [data-id="td-root"] .msg__reply')
  await t.win.locator('[data-id="td-root"] .thread-link, [data-id="td-root"] .msg__reply').first().click()
  await until(t.win, '.side-panel--thread .composer textarea')
  await t.win.fill('.side-panel--thread .composer textarea', messages.running)
  await t.win.keyboard.press('Enter')
  await until(t.win, '.side-panel--thread .work-drawer .work-row__stop', { timeout: 60_000 })

  // Close it and start a separate working session in the parent conversation.
  await t.win.locator('.side-panel--thread .side-panel__head .icon-btn').last().click()
  await until(t.win, '.side-panel--thread', { state: 'detached' })
  await t.win.fill('.composer textarea', messages.parent)
  await t.win.keyboard.press('Enter')
  await until(t.win, '.composer-wrap > .work-drawer .work-row__stop', { timeout: 60_000 })
  const parentFrame = await shot(t, '01-parent-drawer-running')
  rows.push({
    selector: selectors.parentDrawer, state: 'parent session running, thread closed', viewport: SIZES[0],
    expected: { parentDrawer: true, threadDrawer: false, parentHasOwnSession: true }, computed: await look(t), frame: parentFrame,
    data: { proves: 'The parent conversation has its own running session while the thread is closed.' }
  })

  // Reopen the thread: its drawer keeps the running row started there, plus the seeded root and queue.
  await until(t.win, '[data-id="td-root"] .thread-link, [data-id="td-root"] .msg__reply')
  await t.win.locator('[data-id="td-root"] .thread-link, [data-id="td-root"] .msg__reply').first().click()
  await until(t.win, selectors.threadDrawer)
  await until(t.win, selectors.queuedRow)
  await settle(t, 500)

  for (const size of SIZES) {
    await t.win.setViewportSize(viewport(size))
    await settle(t, 700)
    const state = await look(t)
    const frame = await shot(t, `02-thread-${size.replace('x', '-')}`)
    const detail = await shot(t, `03-thread-drawer-${size.replace('x', '-')}`, selectors.threadDrawer)
    rows.push({
      selector: selectors.threadDrawer, state: 'thread drawer with running, queued and ended root', viewport: size,
      expected: {
        threadPanel: true, threadDrawer: true, aboveField: true,
        rowText: [fragments.root, fragments.running, fragments.queued],
        absentText: [fragments.other, fragments.parent],
        runningRows: 1, queuedRows: 1, finishedRows: 1, threadButtons: 0, overflow: 0
      },
      computed: state, frame, detail,
      data: {
        proves: `Thread drawer at ${size} shows ${state.rows.length} rows, queued ${state.rows.filter((r) => r.queued).length}, thread-open buttons ${state.rows.reduce((n, r) => n + r.threadButtons, 0)}, above field ${state.aboveField}, overflow ${JSON.stringify(state.overflow)}.`,
        count: state.count, parentCount: state.parentCount
      }
    })
    if (size === SIZES[0]) await t.win.setViewportSize(viewport(SIZES[1]))
  }
  errors.push(...t.errors)
} finally {
  await close(t)
}

const file = writeFrames(OUT, rows, {
  tag: 'after', size: SIZES.join(','), app: ROOT,
  env: { ...env, TUCANO_FAKE_ENGINES: '1', TUCANO_SEED: '1', TUCANO_LOCALE: 'en-US' },
  data
})
const report = {
  file,
  head: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(),
  viewports: SIZES,
  selectors: {
    threadDrawer: '.side-panel--thread .work-drawer',
    queuedRow: '.side-panel--thread .work-drawer .work-row--queued',
    parentDrawer: '.composer-wrap > .work-drawer'
  },
  errors
}
const payload = JSON.parse(readFileSync(file, 'utf8'))
payload.proof = report
payload.assertions = {
  parentBeforeNoThreadDrawer: rows.filter((r) => r.state.includes('thread closed')).every((r) => !r.computed.threadDrawer),
  threadDrawerAboveField: rows.filter((r) => r.selector.includes('thread-drawer')).every((r) => r.computed.aboveField),
  rowsScopedToThread: rows.filter((r) => r.selector.includes('thread-drawer')).every((r) => {
    const text = r.computed.rows.map((row) => row.text).join(' ')
    return text.includes(fragments.root) && text.includes(fragments.running) && text.includes(fragments.queued) &&
      !text.includes(fragments.other) && !text.includes(fragments.parent) &&
      r.computed.rows.filter((row) => row.queued).length === 1 &&
      r.computed.rows.filter((row) => !row.queued && !row.done).length >= 1 &&
      r.computed.rows.filter((row) => row.done).length >= 1
  }),
  noThreadOpenButton: rows.filter((r) => r.selector.includes('thread-drawer')).every((r) => r.computed.rows.every((row) => row.threadButtons === 0)),
  noOverflow: rows.every((r) => Object.values(r.computed.overflow).every((n) => n === 0 || n === null)),
  noPageErrors: errors.length === 0
}
writeFileSync(file, `${JSON.stringify(payload, null, 2)}\n`)
console.log(JSON.stringify({ file, assertions: payload.assertions, errors, rows: rows.map((r) => ({ state: r.state, viewport: r.viewport, count: r.data.count, frame: r.frame })) }, null, 2))
if (Object.entries(payload.assertions).some(([, ok]) => !ok)) process.exitCode = 1
