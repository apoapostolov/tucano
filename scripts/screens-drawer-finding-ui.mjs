// Before and after proof for item 545: the plain @handle in work drawer rows and the Write the page
// button in the finding card's top row. Both runs use the same script, the same seed and two built
// trees: the base commit and the change under test. Nothing touches the installed app's profile.
//
//   npm run build
//   node scripts/screens-drawer-finding-ui.mjs \
//     --app-before C:/git-ext/_wt/tucano-drawer-finding-base \
//     --app-after C:/git-ext/_wt/tucano-drawer-finding \
//     --after-commit <sha> \
//     --out C:/tmp/frames/drawer-finding-ui
//
// The harness opens each build with a scratch TUCANO_DATA under C:/tmp, fake engines, telemetry off
// and English. It writes PNGs and one frames.json that carries both SHAs, both viewports, selectors,
// expected and computed values, boxes, overflow, yellow-pixel counts and page errors.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { ROOT, close, measure, openApp, runErrors, setRun, settle, shot, until, writeFrames } from './screens/lib.mjs'

const argv = process.argv.slice(2)
const arg = (name, fallback = null) => {
  const at = argv.indexOf(`--${name}`)
  return at >= 0 ? argv[at + 1] : fallback
}
const baseCommit = '07a8c00a2c188c7460dfe9b56e43808b02889c09'
const OUT = resolve(arg('out', 'C:/tmp/frames/drawer-finding-ui'))
const BEFORE_APP = resolve(arg('app-before', 'C:/git-ext/_wt/tucano-drawer-finding-base'))
const AFTER_APP = resolve(arg('app-after', ROOT))
const AFTER_COMMIT = arg('after-commit', headOf(AFTER_APP))
const VIEWPORTS = ['1440x900', '420x900']
const DM = 'drawer-finding-ui-dm'
const HOLD_MS = 20_000
const ASK1 = 'Ask @librarian, sem pressa com a skill `drawer-demo`, to review the drawer before release.'
const ASK2 = 'Ask @librarian once more, sem pressa com a skill `drawer-demo`, to check the queued prompt.'
const QUEUED = 'Queue @librarian to polish the drawer mark.'
const CARD = '.wk-finding[data-kind="broken"]'

function headOf(dir) {
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim()
}
function scratch() {
  const root = 'C:/tmp'
  mkdirSync(root, { recursive: true })
  return mkdtempSync(join(root, 'tucano-drawer-finding-ui-'))
}
function yellowPixels(file) {
  const script = "import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert('RGB')\nprint(sum(1 for r,g,b in im.getdata() if r>190 and g>190 and b<120))"
  return Number(execFileSync('python', ['-c', script, file], { encoding: 'utf8' }).trim())
}

// First boot creates tucano.db and wiki.db; the second boot reads the seeded state.
function seed(data) {
  const db = new DatabaseSync(join(data, 'tucano.db'))
  const owner = db.prepare("SELECT id FROM people WHERE role = 'owner' LIMIT 1").get()?.id
  const lia = db.prepare("SELECT id FROM agents WHERE handle = 'lia' LIMIT 1").get()?.id
  if (!owner || !lia) throw new Error('seed: the fake workspace has no owner or no Lia')
  db.prepare('INSERT INTO conversations (id, kind, name, topic, threads, owner, created_by, created_at, team_up) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(DM, 'dm', lia, null, null, owner, null, Date.now(), null)
  db.prepare('INSERT INTO members (conversation_id, agent_id, mode) VALUES (?, ?, ?)').run(DM, lia, 'answer')
  db.prepare("INSERT INTO settings (key, value) VALUES ('autoContinue', 'false') ON CONFLICT (key) DO UPDATE SET value = excluded.value").run()
  db.prepare(
    `INSERT INTO skills (id, name, description, body, agents, state, created_at, updated_at)
     VALUES (?, ?, ?, ?, '[]', 'active', ?, ?) ON CONFLICT (id) DO UPDATE SET updated_at = excluded.updated_at`
  ).run('drawer-finding-demo-skill', 'drawer-demo', 'A skill for the proof run', 'Read this, then go on.', Date.now(), Date.now())
  // A queued row that the core leaves alone: queuedStart only starts prompts written by a person.
  db.prepare('INSERT INTO messages (id, conversation_id, author_kind, author_id, text, at, send_mode, queue_pos) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run('queue-librarian', DM, 'agent', lia, QUEUED, Date.now(), 'queue', 1)
  db.close()

  const pagesDir = join(data, 'wiki', 'pages')
  mkdirSync(pagesDir, { recursive: true })
  const pages = [
    ['release-discipline', 'Release discipline', 'Project', 'A build reaches the person through one gate.'],
    ['settings-by-task', 'Settings by task', 'Decision', 'Settings are arranged by what a person is doing.'],
    ['lia-engineering', 'Lia', 'Person', 'Engineering and code architecture.']
  ]
  for (const [file, title, kind, body] of pages) writeFileSync(join(pagesDir, `${file}.md`), `---\ntipo: ${kind}\n---\n\n# ${title}\n\n${body}\n`)
  const wiki = new DatabaseSync(join(data, 'wiki.db'))
  const findings = [
    ['broken', 'broken:missing-handbook', ['Release discipline'], 'A link points to [[Missing handbook]], which nobody wrote.', 'Missing handbook', null],
    ['missing', 'missing:the-install-lock', ['Release discipline'], 'The install lock is mentioned but has no page.', 'The install lock', null],
    ['stale', 'stale:settings-by-task', ['Settings by task'], 'The date on this page is out of date.', null, 'seed-change']
  ]
  const put = wiki.prepare('INSERT OR REPLACE INTO findings (id, key, at, kind, pages, text, name, change_id, state) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
  for (const [kind, key, names, text, name, changeId] of findings) put.run(`seed-${kind}`, key, Date.now(), kind, JSON.stringify(names), text, name ?? null, changeId, 'open')
  wiki.prepare('INSERT OR REPLACE INTO changes (id, source_id, at, by, state, ops, base, before, reason, decided_at) VALUES (?, NULL, ?, ?, ?, ?, ?, NULL, ?, NULL)')
    .run('seed-change', Date.now(), 'review', 'pending', JSON.stringify([{ op: 'replace', page: 'Settings by task', old: 'waiting', new: 'signed' }]), '{}', 'A small correction')
  wiki.close()
}

async function boot(app, data, size) {
  const t = await openApp({
    app, data, size, seed: 1, locale: 'en-US', fake: true,
    env: { TUCANO_TELEMETRY: 'off', TUCANO_FAKE_HOLD_MS: String(HOLD_MS) }
  })
  const mainErrors = []
  t.app.process()?.stderr?.on('data', (d) => {
    const line = String(d).trim()
    if (/error|exception|unhandled/i.test(line) && !/gpu|command_buffer|GLES|vulkan/i.test(line)) mainErrors.push(line.slice(0, 300))
  })
  await until(t.win, '.sidebar')
  const later = t.win.locator('.modal button').filter({ hasText: 'Not now' }).first()
  if (await later.count().catch(() => 0)) await later.click({ timeout: 5000 }).catch(() => {})
  await settle(t.win, 400)
  t.mainErrors = mainErrors
  return t
}

async function intoDm(t) {
  await t.win.evaluate((id) => { location.hash = `#/c/${id}` }, DM)
  if (!(await t.win.locator('.composer textarea').count())) await t.win.locator('.sidebar .nav-item').first().click()
  await until(t.win, '.composer textarea')
  await t.win.evaluate((id) => { location.hash = `#/c/${id}` }, DM)
  await settle(t.win, 250)
}

async function intoFindings(t) {
  await t.win.locator('.sidebar button[data-hub="knowledge"]').first().click()
  await until(t.win, '.hub__tabs')
  await t.win.locator('.hub__tab[data-tab="wiki"]').click()
  await until(t.win, '.wk-stage')
  await settle(t.win, 900)
  await t.win.locator('.hub__tab-count').first().click()
  await until(t.win, `${CARD} .wk-finding__kind`)
  await settle(t.win, 500)
}

const markLook = (t) => t.win.evaluate(() => {
  const mark = document.querySelector('.work-row__text mark')
  if (!mark) return null
  const s = getComputedStyle(mark)
  const parent = mark.parentElement
  const p = parent ? getComputedStyle(parent) : null
  const r = mark.getBoundingClientRect()
  return {
    text: mark.textContent,
    backgroundColor: s.backgroundColor,
    backgroundImage: s.backgroundImage,
    color: s.color,
    parentColor: p?.color ?? null,
    colorInherited: !!p && s.color === p.color,
    boxShadow: s.boxShadow,
    borderColor: s.borderColor,
    borderRadius: s.borderRadius,
    box: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
  }
})

const findingLook = (t) => t.win.evaluate((selector) => {
  const box = (el) => {
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) }
  }
  const card = document.querySelector(selector)
  if (!card) return null
  const kind = card.querySelector('.wk-finding__kind')
  const button = [...card.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('Write the page'))
  const top = card.querySelector('.wk-finding__top')
  const actions = card.querySelector('.wk-finding__actions')
  const style = button ? getComputedStyle(button) : null
  const pane = document.querySelector('.wk-panel')
  const overflow = (el) => el ? Math.max(0, el.scrollWidth - el.clientWidth) : null
  return {
    kindText: kind?.textContent?.trim() ?? null,
    buttonText: button?.textContent?.trim() ?? null,
    hasEditIcon: !!button?.querySelector('svg'),
    buttonParentClass: button?.parentElement?.className ?? null,
    inTopRow: !!top && button?.parentElement === top,
    inActionsRow: !!actions && button?.parentElement === actions,
    kindSharesButtonRow: !!kind && !!button?.parentElement && kind.parentElement === button.parentElement,
    card: box(card),
    kind: box(kind),
    button: box(button),
    topRow: box(top),
    actionsRow: box(actions),
    rightGapPx: card && button ? Math.round(card.getBoundingClientRect().right - button.getBoundingClientRect().right) : null,
    buttonYMinusKindY: kind && button ? Math.round(button.getBoundingClientRect().y - kind.getBoundingClientRect().y) : null,
    buttonStyle: style ? { display: style.display, visibility: style.visibility, opacity: style.opacity, fontSize: style.fontSize, whiteSpace: style.whiteSpace } : null,
    overflow: {
      card: overflow(card),
      topRow: overflow(top),
      pane: overflow(pane),
      document: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth)
    }
  }
}, CARD)

const drawerCounts = (t) => t.win.evaluate(() => ({
  running: document.querySelectorAll('.work-row:not(.work-row--queued):not(.work-row--done)').length,
  queued: document.querySelectorAll('.work-row--queued').length,
  finished: document.querySelectorAll('.work-row--done').length,
  marks: document.querySelectorAll('.work-row__text mark').length,
  head: document.querySelector('.work-drawer__count')?.textContent?.trim() ?? null
}))

const data = { before: scratch(), after: scratch() }
mkdirSync(OUT, { recursive: true })
setRun({ tag: 'before-after', app: AFTER_APP, out: OUT })
const beforeHead = headOf(BEFORE_APP)
if (!beforeHead.startsWith(baseCommit.slice(0, 10))) throw new Error(`before tree is ${beforeHead}, expected ${baseCommit}`)
const rows = []
const proofs = []
const errors = { before: [], after: [] }

for (const phase of ['before', 'after']) {
  const app = phase === 'before' ? BEFORE_APP : AFTER_APP
  const commit = phase === 'before' ? beforeHead : AFTER_COMMIT
  const first = await boot(app, data[phase], '1440x900')
  await close(first)

  const t = await boot(app, data[phase], '1440x900')
  errors[phase].push(...t.errors, ...t.mainErrors.map((m) => `main: ${m}`))
  const windowProof = await t.win.evaluate(() => ({ href: location.href, title: document.title, innerWidth: window.innerWidth, innerHeight: window.innerHeight, locale: navigator.language }))
  await intoDm(t)
  await until(t.win, '.work-drawer__list')
  if (await t.win.locator('.work-drawer__head').getAttribute('aria-expanded') === 'false') await t.win.locator('.work-drawer__head').click()
  await until(t.win, '.work-row--queued')

  await t.win.fill('.composer textarea', ASK1)
  await t.win.keyboard.press('Enter')
  await until(t.win, '.work-row__stop', { timeout: 60_000 })
  await settle(t.win, 400)
  await t.win.waitForTimeout(8_000)
  await t.win.fill('.composer textarea', ASK2)
  await t.win.keyboard.press('Enter')
  await until(t.win, '.work-row--done', { timeout: 60_000 })

  for (const size of VIEWPORTS) {
    await t.win.setViewportSize({ width: Number(size.split('x')[0]), height: Number(size.split('x')[1]) })
    await settle(t.win, 700)
    const counts = await drawerCounts(t)
    const mark = await markLook(t)
    if (!mark) throw new Error(`${phase} ${size}: no mark in a work drawer row`)
    const markFrame = await shot(t, `${phase}-${size}-mark`, '.work-row__text mark')
    mark.yellowPixels = yellowPixels(markFrame)
    const drawerFrame = await shot(t, `${phase}-${size}-drawer`, '.work-drawer')
    rows.push({
      selector: '.work-row__text mark', phase, commit, viewport: size,
      expected: phase === 'before'
        ? { backgroundColor: 'rgb(255, 255, 0)', colorInherited: false }
        : { backgroundColor: 'rgba(0, 0, 0, 0)', colorInherited: true, yellowPixels: 0 },
      computed: mark,
      box: mark.box,
      frame: markFrame,
      data: { counts, windowProof, proves: `${phase} @librarian in drawer rows: running ${counts.running}, queued ${counts.queued}, finished ${counts.finished}; mark colour and yellow pixels` }
    })
    proofs.push({ phase, size, surface: 'drawer', frame: 'mark', proves: `mark ${mark.backgroundColor}; inherited colour ${mark.colorInherited}; yellow pixels ${mark.yellowPixels}; rows ${JSON.stringify(counts)}` })

    // The sidebar's knowledge button sits outside the 420 px viewport: change pages at 1440, then narrow.
    await t.win.setViewportSize({ width: 1440, height: 900 })
    await intoFindings(t)
    await t.win.setViewportSize({ width: Number(size.split('x')[0]), height: Number(size.split('x')[1]) })
    await settle(t.win, 600)
    const card = await findingLook(t)
    if (!card?.button) throw new Error(`${phase} ${size}: Write the page button is missing`)
    const cardFrame = await shot(t, `${phase}-${size}-finding-card`, CARD)
    rows.push({
      selector: `${CARD} button:has-text("Write the page")`, phase, commit, viewport: size,
      expected: phase === 'before'
        ? { buttonParentClass: 'wk-finding__actions', inTopRow: false, inActionsRow: true }
        : { buttonParentClass: 'wk-finding__top', inTopRow: true, inActionsRow: false, rightGapPx: 'card padding (18)', overflow: 0 },
      computed: card,
      box: card.button,
      frame: cardFrame,
      data: { proves: `${phase} Write the page placement at ${size}: parent ${card.buttonParentClass}, button box ${JSON.stringify(card.button)}, card box ${JSON.stringify(card.card)}, kind box ${JSON.stringify(card.kind)}, overflow ${JSON.stringify(card.overflow)}` }
    })
    proofs.push({ phase, size, surface: 'finding card', frame: 'finding-card', proves: `parent ${card.buttonParentClass}; right gap ${card.rightGapPx}px; y delta ${card.buttonYMinusKindY}px; overflow ${JSON.stringify(card.overflow)}` })
    await t.win.evaluate(() => { location.hash = '#/wiki' })
    await settle(t.win, 250)
  }

  // The button still opens the page editor, with the finding's own page name.
  await t.win.setViewportSize({ width: 1440, height: 900 })
  await intoFindings(t)
  await t.win.locator(`${CARD} button`).filter({ hasText: 'Write the page' }).click()
  await until(t.win, '.wiki-editor')
  const editor = await t.win.evaluate(() => ({
    title: document.querySelector('.wiki-editor__title')?.value ?? null,
    buttons: [...document.querySelectorAll('.wiki-editor button')].map((b) => b.textContent?.trim()).filter(Boolean).slice(0, 6)
  }))
  const editorFrame = await shot(t, `${phase}-1440-editor`, '.wiki-editor')
  rows.push({
    selector: '.wiki-editor__title', phase, commit, viewport: '1440x900',
    expected: { title: 'Missing handbook' },
    computed: editor, box: null, frame: editorFrame,
    data: { proves: `${phase} Write the page opens the wiki editor with ${JSON.stringify(editor.title)}` }
  })
  proofs.push({ phase, size: '1440x900', surface: 'editor', frame: 'editor', proves: `title ${editor.title}` })
  errors[phase].push(...t.errors, ...t.mainErrors.map((m) => `main: ${m}`))
  await close(t)
}

const file = writeFrames(OUT, rows, {
  tag: 'before-after',
  size: VIEWPORTS.join(','),
  app: `${BEFORE_APP} -> ${AFTER_APP}`,
  head: AFTER_COMMIT,
  data: data
})
const payload = JSON.parse(readFileSync(file, 'utf8'))
payload.beforeCommit = beforeHead
payload.afterCommit = AFTER_COMMIT
payload.viewports = VIEWPORTS
payload.selectors = {
  mark: '.work-row__text mark',
  drawer: '.work-drawer',
  findingCard: CARD,
  writeButton: `${CARD} button:has-text("Write the page")`,
  kindLabel: `${CARD} .wk-finding__kind`,
  topRow: `${CARD} .wk-finding__top`,
  bottomRow: `${CARD} .wk-finding__actions`,
  editor: '.wiki-editor__title'
}
payload.env = { TUCANO_FAKE_ENGINES: '1', TUCANO_TELEMETRY: 'off', TUCANO_LOCALE: 'en-US', TUCANO_SEED: '1', TUCANO_FAKE_HOLD_MS: String(HOLD_MS) }
payload.gaps = []
payload.errors = errors
payload.proofs = proofs
payload.assertions = {
  markBeforeYellow: rows.filter((r) => r.selector === '.work-row__text mark' && r.phase === 'before').every((r) => r.computed.backgroundColor === 'rgb(255, 255, 0)' && r.computed.yellowPixels > 0),
  markAfterPlain: rows.filter((r) => r.selector === '.work-row__text mark' && r.phase === 'after').every((r) => r.computed.backgroundColor === 'rgba(0, 0, 0, 0)' && r.computed.colorInherited && r.computed.yellowPixels === 0),
  buttonMoved: rows.filter((r) => r.selector.startsWith(CARD)).every((r) => r.phase === 'before' ? r.computed.inActionsRow : r.computed.inTopRow && r.computed.kindSharesButtonRow),
  noOverflow: rows.filter((r) => r.selector.startsWith(CARD)).every((r) => Object.values(r.computed.overflow).every((n) => n === 0)),
  editorOpened: rows.filter((r) => r.selector === '.wiki-editor__title').every((r) => r.computed.title === 'Missing handbook'),
  pageErrors: Object.values(errors).flat().length
}
writeFileSync(file, `${JSON.stringify(payload, null, 2)}\n`)
console.log(JSON.stringify({ file, beforeCommit: beforeHead, afterCommit: AFTER_COMMIT, assertions: payload.assertions, errors: payload.errors }, null, 2))
if (Object.entries(payload.assertions).some(([k, v]) => k !== 'pageErrors' && v !== true)) process.exitCode = 1
