// Before and after proof for item 545: plain @handles in drawer rows, Write the page in the finding
// card's top row, and the org chart icon in the AGENTS header. Both runs use this script and two built
// trees: the base commit and the change under test. Nothing touches the installed app's profile.
//
//   npm run build
//   node scripts/screens-drawer-finding-ui.mjs \
//     --app-before C:/git-ext/_wt/tucano-drawer-finding-base \
//     --app-after C:/git-ext/_wt/tucano-drawer-finding \
//     --after-commit <sha> \
//     --out C:/tmp/frames/drawer-finding-ui
//
// Each phase boots twice with a scratch TUCANO_DATA under C:/tmp, fake engines, telemetry off and
// English. The window writes PNGs and one frames.json that carries both SHAs, both viewports,
// selectors, expected and computed values, boxes, overflow, yellow-pixel counts and page errors.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { ROOT, close, openApp, setRun, settle, shot, until, writeFrames } from './screens/lib.mjs'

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
const HOLD_MS = 8_000
const ASK = 'Ask @librarian, sem pressa com a skill `drawer-demo`, to review the drawer before release.'
const QUEUED = 'Queue @librarian to polish the drawer mark.'
const CARD = '.wk-finding[data-kind="broken"]'
const ORG_LABEL = 'Org chart'
const ORG_TITLE = 'Org chart: who answers to whom'

function headOf(dir) {
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).trim()
}
function scratch() {
  mkdirSync('C:/tmp', { recursive: true })
  return mkdtempSync('C:/tmp/tucano-drawer-finding-ui-')
}
function yellowPixels(file) {
  const script = "import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert('RGB')\nprint(sum(1 for r,g,b in im.getdata() if r>190 and g>190 and b<120))"
  return Number(execFileSync('python', ['-c', script, file], { encoding: 'utf8' }).trim())
}
function viewportOf(size) {
  const [width, height] = size.split('x').map(Number)
  return { width, height }
}

// A queued prompt on a channel is left alone by the core (only person-authored queue entries start).
// The seed's three agents make the org chart eligible in both builds.
function seed(data) {
  const db = new DatabaseSync(`${data}/tucano.db`)
  const lia = db.prepare("SELECT id FROM agents WHERE handle = 'lia' LIMIT 1").get()?.id
  const channel = db.prepare("SELECT id FROM conversations WHERE kind = 'channel' AND name = 'engineering' LIMIT 1").get()?.id
  if (!lia || !channel) throw new Error('seed: no Lia or no engineering channel')
  db.prepare('INSERT INTO messages (id, conversation_id, author_kind, author_id, text, at, send_mode, queue_pos) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run('queue-librarian', channel, 'agent', lia, QUEUED, Date.now(), 'queue', 1)
  db.prepare(
    `INSERT INTO skills (id, name, description, body, agents, state, created_at, updated_at)
     VALUES (?, ?, ?, ?, '[]', 'active', ?, ?) ON CONFLICT (id) DO UPDATE SET updated_at = excluded.updated_at`
  ).run('drawer-finding-demo-skill', 'drawer-demo', 'A skill for the proof run', 'Read this, then go on.', Date.now(), Date.now())
  db.close()

  const pagesDir = `${data}/wiki/pages`
  mkdirSync(pagesDir, { recursive: true })
  const pages = [
    ['release-discipline', 'Release discipline', 'Project', 'A build reaches the person through one gate.'],
    ['settings-by-task', 'Settings by task', 'Decision', 'Settings are arranged by what a person is doing.'],
    ['lia-engineering', 'Lia', 'Person', 'Engineering and code architecture.']
  ]
  for (const [file, title, kind, body] of pages) writeFileSync(`${pagesDir}/${file}.md`, `---\ntipo: ${kind}\n---\n\n# ${title}\n\n${body}\n`)
  const wiki = new DatabaseSync(`${data}/wiki.db`)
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
  t.app.process()?.stderr?.on('data', (chunk) => {
    const line = String(chunk).trim()
    if (/error|exception|unhandled/i.test(line) && !/gpu|command_buffer|GLES|vulkan/i.test(line)) mainErrors.push(line.slice(0, 300))
  })
  await until(t.win, '.sidebar')
  const later = t.win.locator('.modal button').filter({ hasText: 'Not now' }).first()
  if (await later.count().catch(() => 0)) await later.click({ timeout: 5000 }).catch(() => {})
  await settle(t.win, 400)
  t.mainErrors = mainErrors
  return t
}

const markLook = (t) => t.win.evaluate(() => {
  const mark = document.querySelector('.work-row__text mark')
  if (!mark) return null
  const s = getComputedStyle(mark)
  const p = mark.parentElement ? getComputedStyle(mark.parentElement) : null
  const r = mark.getBoundingClientRect()
  return {
    text: mark.textContent,
    backgroundColor: s.backgroundColor,
    backgroundImage: s.backgroundImage,
    color: s.color,
    parentColor: p?.color ?? null,
    colorInherited: !!p && s.color === p.color,
    fontWeight: s.fontWeight,
    boxShadow: s.boxShadow,
    borderColor: s.borderColor,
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
  const actions = [...card.querySelectorAll('.wk-finding__actions')].find((el) => button && el.contains(button)) ?? null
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
    overflow: { card: overflow(card), topRow: overflow(top), pane: overflow(pane), document: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth) }
  }
}, CARD)

const orgLook = (t) => t.win.evaluate(() => {
  const box = (el) => {
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) }
  }
  const section = [...document.querySelectorAll('.section')].find((s) => (s.querySelector('.section__head')?.textContent ?? '').includes('Agents'))
  const actions = section?.querySelector('.section__head .section__actions') ?? null
  const buttons = [...(actions?.querySelectorAll('button') ?? [])]
  const headerOrg = actions?.querySelector('button[aria-label="Org chart"]') ?? null
  const plus = buttons.find((b) => b.getAttribute('aria-label') === 'New agent') ?? null
  const bottom = [...(section?.querySelectorAll('.agents-org') ?? [])]
  const sidebar = document.querySelector('.sidebar')
  const overflow = (el) => el ? Math.max(0, el.scrollWidth - el.clientWidth) : null
  return {
    headerOrg: !!headerOrg,
    orgTitle: headerOrg?.getAttribute('title') ?? null,
    orgAria: headerOrg?.getAttribute('aria-label') ?? null,
    orgGlyph: !!headerOrg?.querySelector('svg'),
    restBackground: getComputedStyle(headerOrg ?? bottom[0] ?? document.body).backgroundColor,
    buttonOrder: buttons.map((b) => b.getAttribute('aria-label') ?? b.getAttribute('title') ?? b.textContent?.trim()),
    bottomRows: bottom.length,
    bottomText: bottom.map((b) => b.textContent?.trim() ?? null),
    bottomTitle: bottom[0]?.getAttribute('title') ?? null,
    orgBox: box(headerOrg),
    plusBox: box(plus),
    bottomBox: box(bottom[0]),
    actionsBox: box(actions),
    sectionBox: box(section),
    sidebarBox: box(sidebar),
    rightGapPx: actions && headerOrg ? Math.round(actions.getBoundingClientRect().right - headerOrg.getBoundingClientRect().right) : null,
    overflow: { document: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth), sidebar: overflow(sidebar) }
  }
})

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
const selectors = {
  mark: '.work-row__text mark',
  drawer: '.work-drawer',
  findingCard: CARD,
  writeButton: `${CARD} button:has-text("Write the page")`,
  kindLabel: `${CARD} .wk-finding__kind`,
  topRow: `${CARD} .wk-finding__top`,
  bottomRow: `${CARD} .wk-finding__actions`,
  editor: '.wiki-editor__title',
  orgHeaderButton: '.section__head button[aria-label="Org chart"]',
  orgHangingRow: '.agents-org',
  orgView: '.orgb'
}

for (const phase of ['before', 'after']) {
  const app = phase === 'before' ? BEFORE_APP : AFTER_APP
  const commit = phase === 'before' ? beforeHead : AFTER_COMMIT
  const first = await boot(app, data[phase], '1440x900')
  await close(first)
  seed(data[phase])

  const t = await boot(app, data[phase], '1440x900')
  errors[phase].push(...t.errors, ...t.mainErrors.map((m) => `main: ${m}`))
  const windowProof = await t.win.evaluate(() => ({ href: location.href, title: document.title, innerWidth: window.innerWidth, innerHeight: window.innerHeight, locale: navigator.language }))
  await t.win.locator('.sidebar .nav-item', { hasText: 'engineering' }).first().click()
  await until(t.win, '.work-drawer__list')
  await t.win.fill('.composer textarea', ASK)
  await t.win.keyboard.press('Enter')
  await until(t.win, '.work-row__stop', { timeout: 60_000 })

  // Running and queued rows, before the held reply ends. At least one frame carries all three states
  // after the end: the reply stays as a finished row, and the agent-authored queue row never starts.
  const running = await drawerCounts(t)
  if (running.running < 1 || running.queued < 1) throw new Error(`${phase}: expected running and queued rows, got ${JSON.stringify(running)}`)
  const runningFrame = await shot(t, `${phase}-1440-drawer-running`, '.work-drawer')
  rows.push({
    selector: selectors.mark, phase, commit, viewport: '1440x900', state: 'running and queued',
    expected: { running: '>=1', queued: '>=1' }, computed: running, box: null, frame: runningFrame,
    data: { windowProof, proves: `${phase} running and queued drawer rows with @librarian: ${JSON.stringify(running)}` }
  })
  proofs.push({ phase, size: '1440x900', surface: 'drawer running', proves: JSON.stringify(running) })

  await until(t.win, '.work-row--done', { timeout: 60_000 })
  for (const size of VIEWPORTS) {
    await t.win.setViewportSize(viewportOf(size))
    await settle(t.win, 700)
    const counts = await drawerCounts(t)
    const mark = await markLook(t)
    if (!mark) throw new Error(`${phase} ${size}: no mark in a work drawer row`)
    const markFrame = await shot(t, `${phase}-${size}-mark`, '.work-row__text mark')
    mark.yellowPixels = yellowPixels(markFrame)
    const drawerFrame = await shot(t, `${phase}-${size}-drawer`, '.work-drawer')
    rows.push({
      selector: selectors.mark, phase, commit, viewport: size, state: 'finished and queued',
      expected: phase === 'before'
        ? { backgroundColor: 'rgb(255, 255, 0)', colorInherited: false }
        : { backgroundColor: 'rgba(0, 0, 0, 0)', colorInherited: true, yellowPixels: 0, fontWeight: '400' },
      computed: mark, box: mark.box, frame: markFrame,
      data: { counts, proves: `${phase} finished and queued drawer rows with @librarian: ${JSON.stringify(counts)}; mark colour and yellow pixels` }
    })
    proofs.push({ phase, size, surface: 'drawer', proves: `mark ${mark.backgroundColor}; inherited ${mark.colorInherited}; yellow ${mark.yellowPixels}; rows ${JSON.stringify(counts)}` })

    await t.win.setViewportSize({ width: 1440, height: 900 })
    const org = await orgLook(t)
    const orgSelector = phase === 'before' ? selectors.orgHangingRow : selectors.orgHeaderButton
    const orgButton = phase === 'before' ? t.win.locator(selectors.orgHangingRow).first() : t.win.locator(selectors.orgHeaderButton).first()
    await orgButton.hover()
    await settle(t.win, 600)
    org.hoverBackground = await orgButton.evaluate((el) => getComputedStyle(el).backgroundColor)
    const orgFrame = await shot(t, `${phase}-${size}-sidebar-org`, '.sidebar')
    rows.push({
      selector: orgSelector, phase, commit, viewport: size,
      expected: phase === 'before'
        ? { headerOrg: false, bottomRows: 1, orgTitle: ORG_TITLE }
        : { headerOrg: true, bottomRows: 0, orgTitle: ORG_TITLE, orgAria: ORG_LABEL, glyph: true, order: ['Org chart', 'New agent'] },
      computed: org, box: phase === 'before' ? org.bottomBox : org.orgBox, frame: orgFrame,
      data: { proves: `${phase} org chart placement at ${size}: header ${org.headerOrg}, hanging rows ${org.bottomRows}, buttons ${JSON.stringify(org.buttonOrder)}, hover background ${org.hoverBackground}, overflow ${JSON.stringify(org.overflow)}` }
    })
    proofs.push({ phase, size, surface: 'org icon', proves: `header ${org.headerOrg}; bottom rows ${org.bottomRows}; hover ${org.hoverBackground}; overflow ${JSON.stringify(org.overflow)}` })

    await t.win.setViewportSize(viewportOf(size))
    await settle(t.win, 250)
    if (size === VIEWPORTS[0]) {
      await t.win.setViewportSize({ width: 1440, height: 900 })
      await orgButton.click()
      await until(t.win, selectors.orgView)
      const open = await t.win.evaluate(() => ({ orgView: !!document.querySelector('.orgb'), title: document.title }))
      // A full window frame is enough here: the row's selector and computed value prove the view.
      const openFrame = await shot(t, `${phase}-1440-org-view`)
      rows.push({
        selector: selectors.orgView, phase, commit, viewport: '1440x900',
        expected: { orgView: true }, computed: open, box: null, frame: openFrame,
        data: { proves: `${phase} org chart still opens from the ${phase === 'before' ? 'hanging row' : 'header icon'}` }
      })
      proofs.push({ phase, size: '1440x900', surface: 'org view', proves: `opened ${open.orgView}` })
      // The org view replaces the channel; go back at 1440 before measuring the drawer at 420.
      await t.win.setViewportSize({ width: 1440, height: 900 })
      await t.win.locator('.sidebar .nav-item', { hasText: 'engineering' }).first().click()
      await until(t.win, '.work-drawer__list')
      await t.win.setViewportSize(viewportOf(size))
      await settle(t.win, 300)
    }
  }

  // The finding card and its write button, then the editor it opens.
  for (const size of VIEWPORTS) {
    await t.win.setViewportSize({ width: 1440, height: 900 })
    await t.win.locator('.sidebar button[data-hub="knowledge"]').first().click()
    await until(t.win, '.hub__tabs')
    await t.win.locator('.hub__tab[data-tab="wiki"]').click()
    await until(t.win, '.wk-stage')
    await settle(t.win, 800)
    await t.win.locator('.hub__tab-count').first().click()
    await until(t.win, `${CARD} .wk-finding__kind`)
    await t.win.setViewportSize(viewportOf(size))
    await settle(t.win, 600)
    const card = await findingLook(t)
    if (!card?.button) throw new Error(`${phase} ${size}: Write the page button is missing`)
    const cardFrame = await shot(t, `${phase}-${size}-finding-card`, CARD)
    rows.push({
      selector: selectors.writeButton, phase, commit, viewport: size,
      expected: phase === 'before'
        ? { buttonParentClass: 'wk-finding__actions', inTopRow: false, inActionsRow: true }
        : { buttonParentClass: 'wk-finding__top', inTopRow: true, inActionsRow: false, rightGapPx: 'card padding (18)', overflow: 0 },
      computed: card, box: card.button, frame: cardFrame,
      data: { proves: `${phase} Write the page at ${size}: parent ${card.buttonParentClass}, button ${JSON.stringify(card.button)}, card ${JSON.stringify(card.card)}, kind ${JSON.stringify(card.kind)}, overflow ${JSON.stringify(card.overflow)}` }
    })
    proofs.push({ phase, size, surface: 'finding card', proves: `parent ${card.buttonParentClass}; right gap ${card.rightGapPx}px; y delta ${card.buttonYMinusKindY}px; overflow ${JSON.stringify(card.overflow)}` })
  }

  await t.win.setViewportSize({ width: 1440, height: 900 })
  await t.win.locator(`${CARD} button`).filter({ hasText: 'Write the page' }).click()
  await until(t.win, '.wiki-editor')
  const editor = await t.win.evaluate(() => ({ title: document.querySelector('.wiki-editor__title')?.value ?? null }))
  const editorFrame = await shot(t, `${phase}-1440-editor`, '.wiki-editor')
  rows.push({
    selector: selectors.editor, phase, commit, viewport: '1440x900',
    expected: { title: 'Missing handbook' }, computed: editor, box: null, frame: editorFrame,
    data: { proves: `${phase} Write the page opens the wiki editor with ${JSON.stringify(editor.title)}` }
  })
  proofs.push({ phase, size: '1440x900', surface: 'editor', proves: `title ${editor.title}` })
  errors[phase].push(...t.errors, ...t.mainErrors.map((m) => `main: ${m}`))
  await close(t)
}

const file = writeFrames(OUT, rows, {
  tag: 'before-after', size: VIEWPORTS.join(','),
  app: `${BEFORE_APP} -> ${AFTER_APP}`, head: AFTER_COMMIT, data: data
})
const payload = JSON.parse(readFileSync(file, 'utf8'))
payload.beforeCommit = beforeHead
payload.afterCommit = AFTER_COMMIT
payload.viewports = VIEWPORTS
payload.selectors = selectors
payload.env = { TUCANO_FAKE_ENGINES: '1', TUCANO_TELEMETRY: 'off', TUCANO_LOCALE: 'en-US', TUCANO_SEED: '1', TUCANO_FAKE_HOLD_MS: String(HOLD_MS) }
payload.errors = errors
payload.proofs = proofs
const marks = (phase) => rows.filter((r) => r.selector === selectors.mark && r.phase === phase && r.state === 'finished and queued')
const cards = (phase) => rows.filter((r) => r.selector === selectors.writeButton && r.phase === phase)
const orgs = (phase) => rows.filter((r) => r.selector === selectors.orgHeaderButton || r.selector === selectors.orgHangingRow).filter((r) => r.phase === phase)
payload.assertions = {
  markBeforeYellow: marks('before').every((r) => r.computed.backgroundColor === 'rgb(255, 255, 0)' && r.computed.yellowPixels > 0),
  markAfterPlain: marks('after').every((r) => r.computed.backgroundColor === 'rgba(0, 0, 0, 0)' && r.computed.colorInherited && r.computed.yellowPixels === 0 && r.computed.fontWeight === '400'),
  buttonMoved: cards('before').every((r) => r.computed.inActionsRow) && cards('after').every((r) => r.computed.inTopRow && r.computed.kindSharesButtonRow),
  orgBeforeHanging: orgs('before').every((r) => !r.computed.headerOrg && r.computed.bottomRows >= 1 && r.computed.bottomTitle === ORG_TITLE),
  orgAfterHeader: orgs('after').every((r) => r.computed.headerOrg && r.computed.bottomRows === 0 && r.computed.orgTitle === ORG_TITLE && r.computed.orgAria === ORG_LABEL && r.computed.orgGlyph && r.computed.buttonOrder[0] === ORG_LABEL),
  orgHoverAndOpen: orgs('after').every((r) => r.computed.hoverBackground !== r.computed.restBackground) && rows.filter((r) => r.selector === selectors.orgView).every((r) => r.computed.orgView),
  noOverflow: rows.filter((r) => r.selector === selectors.writeButton || r.selector === selectors.orgHeaderButton || r.selector === selectors.orgHangingRow).every((r) => Object.values(r.computed.overflow).every((n) => n === 0 || n === null)),
  editorOpened: rows.filter((r) => r.selector === selectors.editor).every((r) => r.computed.title === 'Missing handbook'),
  pageErrors: Object.values(errors).flat().length
}
writeFileSync(file, `${JSON.stringify(payload, null, 2)}\n`)
console.log(JSON.stringify({ file, beforeCommit: beforeHead, afterCommit: AFTER_COMMIT, assertions: payload.assertions, errors: payload.errors }, null, 2))
if (Object.entries(payload.assertions).some(([k, v]) => k !== 'pageErrors' && v !== true)) process.exitCode = 1
