// Driver-only proof for item 678: "Use Tucano theme" in Settings › Notifications. One temporary
// TUCANO_DATA folder and fake engines, never the live install or its profile. Settings are written
// into that scratch database before each launch; the test cards are drawn by the real notice window
// through Settings › Notifications › Test notifications.
//
//   npm run build
//   node scripts/screens.mjs notice-theme --out C:/tmp/frames/notice-theme --tag after
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { close, openApp, runInfo, setRun, settle, shot, until, writeFrames } from './screens/lib.mjs'

export const title = 'Use Tucano theme: the whole enhanced notification card wears the selected 0.9.0 look'
export const size = '1440x900'
const WIDE = { width: 1440, height: 900 }
const NARROW = { width: 420, height: 900 }
const ENV = 'TUCANO_FAKE_ENGINES=1 TUCANO_SEED=1 TUCANO_LOCALE=en-US'
// A tall rectangle gives the test stack room for the full ask and approval cards.
const AREA = { x: 0.58, y: 0.04, w: 0.38, h: 0.9, up: true }
const results = []
const rows = []

const check = async (name, fn) => {
  try {
    const value = await fn()
    results.push({ name, ok: true, value })
    console.log(`PASS ${name}: ${JSON.stringify(value).slice(0, 400)}`)
    return value
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    results.push({ name, ok: false, error: message })
    throw new Error(`${name}: ${message}`)
  }
}

const put = (data, key, value) => {
  const db = new DatabaseSync(join(data, 'tucano.db'))
  try {
    if (value === undefined) db.prepare('DELETE FROM settings WHERE key = ?').run(key)
    else db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value))
  } finally {
    db.close()
  }
}

const seed = (data, { look, side, notice }) => {
  put(data, 'language', 'en')
  put(data, 'telemetryAsked', true)
  put(data, 'skin', look)
  put(data, 'theme', side)
  put(data, 'notice', notice)
}

const drawerOpen = (session) => session.win.evaluate(() => (document.querySelector('.sidebar')?.getBoundingClientRect().x ?? 0) >= 0)
const openMobileNav = async (session) => {
  if (await drawerOpen(session)) return
  await session.win.locator('.mobile-nav').first().click()
  await settle(session.win, 300)
}
const closeMobileNav = async (session) => {
  const canToggle = await session.win.evaluate(() => {
    const r = document.querySelector('.mobile-nav')?.getBoundingClientRect()
    return !!r && r.width > 0 && r.x >= 0
  })
  if (!canToggle || !(await drawerOpen(session))) return
  await session.win.locator('.mobile-nav').first().click()
  await settle(session.win, 300)
}

const openNotifications = async (session) => {
  await openMobileNav(session)
  await session.win.locator('.sidebar__gear, button[aria-label="Settings"]').first().click()
  await until(session.win, '.settings-groups')
  await settle(session.win, 300)
  // The subject's jump link lands at the top of the Notifications card, where the toggle and Skin row sit.
  const jump = session.win.locator('.settings-jumps button', { hasText: /^Notifications$/ }).first()
  if (await jump.count()) await jump.click()
  else await session.win.locator('[data-settings-section="app-notifications"]').first().scrollIntoViewIfNeeded()
  await settle(session.win, 450)
  await closeMobileNav(session)
}

const readSettings = (session) => session.win.evaluate(() => {
  const rows = [...document.querySelectorAll('[data-settings-section="app-notifications"] .key-row')]
  const labelOf = (el) => (el.querySelector('strong')?.textContent ?? '').trim()
  const themeRow = rows.find((el) => labelOf(el) === 'Use Tucano theme')
  const skinRow = rows.find((el) => labelOf(el) === 'Skin')
  const sw = themeRow?.querySelector('[role="switch"]')
  const box = themeRow?.getBoundingClientRect()
  return {
    url: location.href,
    themeRowIndex: rows.indexOf(themeRow),
    skinRowIndex: rows.indexOf(skinRow),
    checked: sw?.getAttribute('aria-checked') ?? null,
    switchBg: sw ? getComputedStyle(sw).backgroundColor : null,
    rowText: (themeRow?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 240),
    rowBox: box ? { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), h: Math.round(box.height) } : null,
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth
  }
})

// Computed styles from the real notice window, not class names.
const readPalette = (page) => page.evaluate(() => {
  const pick = (selector, props) => {
    const el = document.querySelector(selector)
    if (!el) return null
    const style = getComputedStyle(el)
    return Object.fromEntries(props.map((p) => [p, style.getPropertyValue(p)]))
  }
  const root = document.documentElement
  return {
    url: location.href,
    root: {
      skin: root.dataset['skin'] ?? null,
      noticeSkin: root.dataset['noticeSkin'] ?? null,
      noticeTheme: root.dataset['noticeTheme'] ?? null,
      theme: root.dataset['theme'] ?? null,
      colorScheme: getComputedStyle(root).colorScheme
    },
    card: pick('.nc', ['background-image', 'background-color', 'color', 'border-top-color', 'box-shadow']),
    title: pick('.nc__title', ['color']),
    body: pick('.nc__body', ['color']),
    primary: pick('.nc .btn--primary', ['background-color', 'color', 'border-top-color']),
    askBadge: pick('.ask__badge', ['color']),
    askOption: pick('.ask-option', ['background-color', 'border-top-color', 'color']),
    approvalCall: pick('.approval__call', ['background-color']),
    badge: pick('.nc__badge', ['background-color', 'box-shadow']),
    ring: pick('.nc__ring', ['background-color']),
    ghost: pick('.nc-ghost', ['background-color', 'border-top-color']),
    count: pick('.nc-deck__count', ['background-color', 'color']),
    tog: pick('.nc__tog', ['background-color', 'border-top-color', 'color']),
    choice: pick('.nc__choice', ['background-color', 'border-top-color', 'color']),
    cards: document.querySelectorAll('.nc-wrap').length,
    ghosts: document.querySelectorAll('.nc-ghost').length,
    countText: document.querySelector('.nc-deck__count')?.textContent ?? null
  }
})

const findNotice = async (session) => {
  for (let i = 0; i < 40; i++) {
    const found = session.app.windows().filter((w) => !w.isClosed() && w.url().includes('notice.html'))
    if (found.length) {
      const page = found[0]
      page.on('pageerror', (e) => session.errors.push('notice pageerror: ' + String(e)))
      page.on('console', (m) => m.type() === 'error' && session.errors.push('notice console: ' + m.text()))
      await page.waitForSelector('.nc-wrap', { timeout: 10_000 })
      await settle(page, 500)
      return page
    }
    await session.win.waitForTimeout(250)
  }
  throw new Error('the notice window never opened')
}

const row = (name, selector, claim, state, extra = {}) => rows.push({
  selector,
  frame: state.frame,
  props: state.props,
  box: state.box ?? null,
  data: { claim, ...state.data, ...extra },
  note: claim
})

export default async function story(t) {
  setRun({ size: null })
  const { out, tag } = t
  const data = mkdtempSync(join(tmpdir(), 'tucano-notice-theme-'))
  const info = runInfo()

  // The first boot creates the scratch workspace and its database.
  const first = await openApp({ data, out, tag })
  await until(first.win, '.sidebar')
  await settle(first.win, 700)
  const bootUrl = first.win.url()
  await close(first)
  assert.match(bootUrl, /^file:|^http:/, `test app did not open: ${bootUrl}`)

  const base = { mode: 'enhanced', act: true, seconds: 30, hover: true, area: AREA, skin: 'light' }

  // Settings › Notifications at both required viewports, off by default and on.
  for (const viewport of [WIDE, NARROW]) {
    const width = `${viewport.width}x${viewport.height}`
    for (const on of [false, true]) {
      seed(data, { look: 'mata', side: 'light', notice: { ...base, ...(on ? { theme: true } : {}) } })
      const session = await openApp({ data, out, tag, size: width })
      await until(session.win, '.sidebar')
      await settle(session.win, 600)
      await openNotifications(session)
      const suffix = on ? 'on' : 'off'
      const frame = await shot(session, `01-settings-${suffix}-${width}`)
      const state = await readSettings(session)
      row(frame, '[data-settings-section="app-notifications"] .key-row', `Settings › Notifications, "Use Tucano theme" ${suffix} at ${width}`,
        { frame, props: { checked: state.checked, switchBg: state.switchBg, themeRowIndex: state.themeRowIndex, skinRowIndex: state.skinRowIndex }, data: { url: state.url, rowText: state.rowText } },
        { setting: on ? 'notice.theme=true' : 'notice.theme unset (off)', surface: 'settings', width, env: ENV, bootUrl })
      await check(`settings ${suffix} at ${width}`, async () => {
        assert.equal(state.checked, String(on), `toggle wrong: ${JSON.stringify(state)}`)
        assert.ok(state.themeRowIndex >= 0 && state.themeRowIndex < state.skinRowIndex, `toggle not above Skin: ${JSON.stringify(state)}`)
        assert.ok(state.rowText.includes('Use Tucano theme'))
        return { checked: state.checked, switchBg: state.switchBg, themeRowIndex: state.themeRowIndex, skinRowIndex: state.skinRowIndex }
      })
      await close(session)
    }
  }

  // Enhanced cards: two looks (warm mata, cool praia), light and dark sides, plus deck mode and neutral off.
  const cases = [
    { name: '02-mata-light', look: 'mata', side: 'light', notice: { ...base, theme: true, skin: 'light' }, claim: 'Warm mata look, light side, whole card' },
    { name: '03-mata-dark', look: 'mata', side: 'dark', notice: { ...base, theme: true, skin: 'dark' }, claim: 'Warm mata look, dark side, whole card' },
    { name: '04-praia-light', look: 'praia', side: 'light', notice: { ...base, theme: true, skin: 'light' }, claim: 'Cool praia look, light side, whole card' },
    { name: '05-praia-dark', look: 'praia', side: 'dark', notice: { ...base, theme: true, skin: 'dark' }, claim: 'Cool praia look, dark side, whole card' },
    { name: '06-deck-mata-dark', look: 'mata', side: 'dark', notice: { ...base, theme: true, skin: 'dark', stack: true }, claim: 'Deck mode in mata dark: ghosts, count and the full front card' },
    { name: '07-neutral-off', look: 'mata', side: 'light', notice: { ...base, theme: false, skin: 'light' }, claim: 'Toggle off: unchanged neutral OS skin' }
  ]
  const palettes = {}
  for (const c of cases) {
    seed(data, { look: c.look, side: c.side, notice: c.notice })
    const session = await openApp({ data, out, tag, size: '1440x900' })
    await until(session.win, '.sidebar')
    await settle(session.win, 600)
    await openNotifications(session)
    await session.win.getByRole('button', { name: 'Test notifications' }).click()
    const noticePage = await findNotice(session)
    const frame = await shot(noticePage, c.name)
    const palette = await readPalette(noticePage)
    palettes[c.name] = palette
    row(frame, '.nc', c.claim,
      { frame, props: { backgroundImage: palette.card?.['background-image'], color: palette.card?.color, borderTopColor: palette.card?.['border-top-color'], primaryBg: palette.primary?.['background-color'], titleColor: palette.title?.color, askBadge: palette.askBadge?.color, ring: palette.ring?.['background-color'] }, data: { url: palette.url, palette, look: c.look, side: c.side, setting: c.notice.theme ? `notice.theme=true, notice.skin=${c.notice.skin}` : 'notice.theme=false', surface: 'notice window', width: '1440x900', env: ENV, bootUrl } },
      { stack: !!c.notice.stack })
    await check(c.name, async () => {
      assert.ok(palette.cards >= (c.notice.stack ? 1 : 4), `too few test cards: ${palette.cards}`)
      assert.equal(palette.root.skin, c.notice.theme ? c.look : null)
      assert.equal(palette.root.noticeSkin, c.notice.theme ? null : 'light')
      assert.equal(palette.root.noticeTheme, c.notice.theme ? 'true' : null)
      assert.equal(palette.root.theme, c.side)
      assert.equal(palette.root.colorScheme, c.side)
      assert.ok(palette.primary?.['background-color'] && palette.card?.['background-image'])
      if (c.notice.stack) {
        assert.ok(palette.ghosts >= 2, `no deck ghosts: ${palette.ghosts}`)
        assert.ok(palette.countText, 'no deck count')
      }
      return { skin: palette.root.skin, theme: palette.root.theme, card: palette.card?.['background-color'], primary: palette.primary?.['background-color'], ghosts: palette.ghosts, count: palette.countText }
    })
    await close(session)
  }

  // The palette readings, not only attributes, must actually differ between looks and sides.
  await check('palette changes across looks, sides and the neutral skin', async () => {
    const card = (k) => palettes[k]?.card?.['background-image']
    const ink = (k) => palettes[k]?.title?.color
    const accent = (k) => palettes[k]?.primary?.['background-color']
    assert.notEqual(card('02-mata-light'), card('03-mata-dark'), 'mata light and dark card surfaces match')
    assert.notEqual(card('02-mata-light'), card('04-praia-light'), 'mata and praia light card surfaces match')
    assert.notEqual(accent('02-mata-light'), accent('04-praia-light'), 'mata and praia primary buttons match')
    assert.notEqual(ink('02-mata-light'), ink('03-mata-dark'), 'mata light and dark text colors match')
    assert.notEqual(card('02-mata-light'), card('07-neutral-off'), 'themed mata and neutral card surfaces match')
    assert.notEqual(accent('02-mata-light'), accent('07-neutral-off'), 'themed mata and neutral primary buttons match')
    return {
      mataLight: { card: card('02-mata-light'), title: ink('02-mata-light'), primary: accent('02-mata-light') },
      mataDark: { card: card('03-mata-dark'), title: ink('03-mata-dark'), primary: accent('03-mata-dark') },
      praiaLight: { card: card('04-praia-light'), title: ink('04-praia-light'), primary: accent('04-praia-light') },
      praiaDark: { card: card('05-praia-dark'), title: ink('05-praia-dark'), primary: accent('05-praia-dark') },
      neutralOff: { card: card('07-neutral-off'), title: ink('07-neutral-off'), primary: accent('07-neutral-off') }
    }
  })

  const json = writeFrames(out, rows, {
    title,
    data,
    head: info.head,
    mode: info.mode,
    tag,
    size: `${WIDE.width}x${WIDE.height} + ${NARROW.width}x${NARROW.height}`,
    env: ENV,
    seeded: { skin: 'mata / praia', theme: 'light / dark', notice: 'theme off and on, skin light/dark, stack off and on' },
    claims: rows.map((r) => ({ frame: r.frame.split(/[/\\]/).pop(), claim: r.data.claim }))
  })
  // The harness keeps its own shape in frames.json; add the story's checks and claims alongside it.
  const payload = JSON.parse(readFileSync(json, 'utf8'))
  payload.checks = results
  payload.claims = rows.map((r) => ({ frame: r.frame.split(/[/\\]/).pop(), claim: r.data.claim }))
  payload.env = ENV
  writeFileSync(json, `${JSON.stringify(payload, null, 2)}\n`)
  // A short written summary beside frames.json, outside the repository.
  writeFileSync(join(out, 'proof.md'), [
    `# Proof: ${title}`,
    '',
    `Built from ${payload.head} on branch wt/notice-theme in C:/git-ext/_wt/tucano-notice-theme. Launched with ${ENV} and TUCANO_DATA=${data}. Frames are in this folder and measured values are in frames.json.`,
    '',
    '## Settings',
    '`01-settings-off-1440x900.png`, `02-settings-on-1440x900.png`, `01-settings-off-420x900.png`, `02-settings-on-420x900.png` show Settings › Notifications with "Use Tucano theme" off by default and on, directly above the Skin row. `switchBg` in frames.json is the computed background of the switch.',
    '',
    '## Enhanced cards',
    '`02-mata-light.png`, `03-mata-dark.png`, `04-praia-light.png`, `05-praia-dark.png` show the test cards with the warm mata and cool praia looks on the light and dark sides. Each frame includes a full ask card with option rows and a full approval card with its call block and Approve / Refuse / Always allow buttons, plus the avatar badge, kind glyph, time ring and picture tiles.',
    '',
    '`06-deck-mata-dark.png` shows deck mode with the front card, stacked ghosts and the count badge.',
    '',
    '`07-neutral-off.png` shows the unchanged neutral OS skin with the toggle off.',
    '',
    '## Measured palette',
    ...Object.entries(palettes).map(([k, p]) => `- ${k}: surface ${p.card?.['background-image']}, text ${p.title?.color}, primary button ${p.primary?.['background-color']}, ask badge ${p.askBadge?.color}, approval call ${p.approvalCall?.['background-color']}, ring ${p.ring?.['background-color']}`),
    '',
    '## Not proved here',
    'Native notifications and the look definitions are unchanged. Final owner approval of this test version is pending; no merge, install, deploy, release or public prose followed from this run.'
  ].join('\n') + '\n')
  console.log(JSON.stringify({ frames: rows.length, checks: results }, null, 2))
}
