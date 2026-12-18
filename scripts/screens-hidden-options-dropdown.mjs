// Driver-only proof for the personal hidden-options-in-dropdown setting. One temporary TUCANO_DATA
// folder, fake engines, a seeded sidebar with two items taken out, and four launches: on and off at
// 1440x900 and 420x900. Settings are written into that scratch database, never a live profile.
//
//   npm run build
//   node scripts/screens.mjs hidden-options-dropdown --out <dir> --tag after
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { close, openApp, runInfo, setRun, settle, shot, until, writeFrames } from './screens/lib.mjs'

export const title = 'Hidden options available in a dropdown: on by default, off hides the tucked line'
export const size = '1440x900'
const WIDE = { width: 1440, height: 900 }
const NARROW = { width: 420, height: 900 }
const ENV = 'TUCANO_FAKE_ENGINES=1 TUCANO_SEED=1 TUCANO_LOCALE=en-US'
const LABEL = 'Hidden options available in a dropdown'
const PARTS = 'In the sidebar'
const HIDDEN = ['asks', 'approvals']

const results = []
const check = async (name, fn) => {
  try {
    const value = await fn()
    results.push({ name, ok: true, value })
    console.log(`PASS ${name}: ${JSON.stringify(value)}`)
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

// Below the phone width the sidebar is a drawer: open it first, or the gear is off-screen.
const drawerOpen = (session) => session.win.evaluate(() => (document.querySelector('.sidebar')?.getBoundingClientRect().x ?? 0) >= 0)

const openMobileNav = async (session) => {
  if (await drawerOpen(session)) return
  await session.win.locator('.mobile-nav').first().click()
  await settle(session.win, 300)
}

const closeMobileNav = async (session) => {
  const canToggle = await session.win.evaluate(() => {
    const el = document.querySelector('.mobile-nav')
    const r = el?.getBoundingClientRect()
    return !!r && r.width > 0 && r.x >= 0
  })
  if (!canToggle || !(await drawerOpen(session))) return
  await session.win.locator('.mobile-nav').first().click()
  await settle(session.win, 300)
}

const openSettings = async (session) => {
  await openMobileNav(session)
  const gear = session.win.locator('.sidebar__gear, button[aria-label="Settings"], button[aria-label="Configurações"]').first()
  await gear.click()
  await until(session.win, '.settings-groups')
  const you = session.win.locator('.settings-groups__bar button', { hasText: /^You$|^Você$/ }).first()
  if (await you.count()) await you.click()
  await settle(session.win, 400)
  await session.win.locator('[data-settings-section="app-appearance"]').first().scrollIntoViewIfNeeded()
  await settle(session.win, 300)
  // The phone drawer covers the settings content: photograph the card with the drawer shut.
  await closeMobileNav(session)
}

const shown = (session) => session.win.evaluate(({ label, parts }) => {
  const rows = [...document.querySelectorAll('.key-row')]
  const row = rows.find((el) => (el.textContent ?? '').includes(label))
  const part = rows.find((el) => (el.textContent ?? '').includes(parts))
  const toggle = row?.querySelector('[role="switch"]')
  const tucked = document.querySelector('.tucked')
  return {
    url: location.href,
    label: label,
    rowIndex: rows.indexOf(row),
    partsIndex: rows.indexOf(part),
    row: (row?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 220),
    checked: toggle?.getAttribute('aria-checked') ?? null,
    tucked: !!tucked,
    tuckedText: (tucked?.textContent ?? '').replace(/\s+/g, ' ').trim(),
    tuckedItems: document.querySelectorAll('.tucked__item').length,
    topRows: [...document.querySelectorAll('.top-row')].map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)),
    scroll: { width: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }
  }
}, { label: LABEL, parts: PARTS })

export default async function story(t) {
  // This story owns both viewports; a runner-level --size must not pin every launch to one of them.
  setRun({ size: null })
  const { out, tag } = t
  const data = mkdtempSync(join(tmpdir(), 'tucano-hidden-dropdown-'))
  const rows = []
  const info = runInfo()

  // The first boot makes the scratch workspace and its database. Nothing here touches a live app.
  const first = await openApp({ data, out, tag })
  await until(first.win, '.sidebar')
  await settle(first.win, 700)
  const bootUrl = first.win.url()
  await close(first)
  assert.match(bootUrl, /^file:|^http:/, `test app did not open: ${bootUrl}`)

  // Two top items taken out, the new switch untouched (on), English copy, no telemetry prompt.
  put(data, 'sidebarHidden', HIDDEN)
  put(data, 'hiddenOptionsInDropdown', undefined)
  put(data, 'language', 'en')
  put(data, 'telemetryAsked', true)

  const capture = async (session, { name, selector, claim, width, setting, surface }) => {
    const state = await shown(session)
    const frame = await shot(session, name)
    rows.push({
      selector,
      frame,
      props: { checked: state.checked, tucked: state.tucked, tuckedItems: state.tuckedItems, rowIndex: state.rowIndex, partsIndex: state.partsIndex, scroll: state.scroll },
      data: { claim, setting, surface, width, env: ENV, url: state.url, row: state.row, tuckedText: state.tuckedText, topRows: state.topRows, bootUrl }
    })
    return state
  }

  for (const viewport of [WIDE, NARROW]) {
    const width = `${viewport.width}x${viewport.height}`
    const size = width

    // On by default: the new row sits above "In the sidebar" and the toggle reads on.
    let session = await openApp({ data, out, tag, size })
    await until(session.win, '.sidebar')
    await settle(session.win, 600)
    await openSettings(session)
    await check(`appearance default on at ${width}`, async () => {
      const state = await capture(session, { name: `01-appearance-on-${width}`, selector: '.key-row', claim: 'New switch directly above "In the sidebar", on by default', width, setting: 'unset (on)', surface: 'settings' })
      assert.equal(state.checked, 'true', `switch is not on: ${JSON.stringify(state)}`)
      assert.ok(state.rowIndex >= 0 && state.partsIndex >= 0 && state.rowIndex < state.partsIndex, `row is not above "In the sidebar": ${JSON.stringify(state)}`)
      assert.match(state.row, /When off, hidden items stay out of the sidebar/)
      return { checked: state.checked, rowIndex: state.rowIndex, partsIndex: state.partsIndex }
    })
    await check(`tucked dropdown opens at ${width}`, async () => {
      await openMobileNav(session)
      if (await session.win.locator('.tucked__toggle').count()) await session.win.locator('.tucked__toggle').first().click()
      await settle(session.win, 250)
      const state = await capture(session, { name: `02-tucked-open-${width}`, selector: '.tucked', claim: 'Hidden-items line opens to the two taken-out options', width, setting: 'unset (on)', surface: 'sidebar' })
      assert.equal(state.tucked, true, `no tucked line: ${JSON.stringify(state)}`)
      assert.ok(state.tuckedItems >= 2, `dropdown did not show both hidden options: ${JSON.stringify(state)}`)
      assert.equal(state.checked, 'true', 'switch changed while the dropdown opened')
      return { tuckedText: state.tuckedText, tuckedItems: state.tuckedItems }
    })
    await close(session)

    // Off: the same scratch data, one setting changed, a fresh launch.
    put(data, 'hiddenOptionsInDropdown', false)
    session = await openApp({ data, out, tag, size })
    await until(session.win, '.sidebar')
    await settle(session.win, 600)
    await openSettings(session)
    await check(`off hides the line and the options at ${width}`, async () => {
      const state = await capture(session, { name: `03-appearance-off-${width}`, selector: '.key-row', claim: 'Switch off, no "N hidden" line and no hidden options in the sidebar', width, setting: 'false', surface: 'settings + sidebar' })
      assert.equal(state.checked, 'false', `switch is not off: ${JSON.stringify(state)}`)
      assert.equal(state.tucked, false, `tucked line still drawn: ${JSON.stringify(state)}`)
      assert.equal(state.tuckedItems, 0, `hidden options still listed: ${JSON.stringify(state)}`)
      assert.ok(!state.topRows.some((row) => /Asks|Approvals/.test(row)), `a hidden option is still in the sidebar: ${JSON.stringify(state)}`)
      if (viewport === NARROW) {
        // The phone drawer hides the settings card: a second frame shows the sidebar with no tucked line.
        await openMobileNav(session)
        const drawer = await capture(session, { name: `04-sidebar-off-${width}`, selector: '.tucked', claim: 'Phone drawer: no hidden-items line with the switch off', width, setting: 'false', surface: 'sidebar drawer' })
        assert.equal(drawer.tucked, false, `tucked line still in the drawer: ${JSON.stringify(drawer)}`)
        assert.equal(drawer.tuckedItems, 0, `hidden options still listed in the drawer: ${JSON.stringify(drawer)}`)
      }
      return { checked: state.checked, tucked: state.tucked, topRows: state.topRows }
    })
    await close(session)
    put(data, 'hiddenOptionsInDropdown', undefined)
  }

  writeFrames(out, rows, {
    title: title,
    data,
    head: info.head,
    mode: info.mode,
    tag,
    size: `${WIDE.width}x${WIDE.height} + ${NARROW.width}x${NARROW.height}`,
    env: ENV,
    seeded: { sidebarHidden: HIDDEN, hiddenOptionsInDropdown: 'unset then false' },
    claims: rows.map((row) => ({ frame: row.frame.split(/[/\\]/).pop(), claim: row.data.claim })),
    checks: results
  })
  console.log(JSON.stringify({ frames: rows.length, checks: results }, null, 2))
}
