// Driver-only proof for the sidebar cleanup and the workspace avatar. One story, two temp profiles
// and a relaunch: the hidden count, the dropdown way back and the Undo toast; a legacy profile whose
// database has the picture but whose registry does not; and a picture saved through the app's real
// setPicture path that survives a relaunch. Every launch uses TUCANO_DATA and its own Electron
// profile under that folder, so the installed app and its live profile are never touched.
//
//   npm run build
//   node scripts/screens.mjs sidebar-avatar --out C:/tmp/frames/sidebar-avatar --size 1280x820
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { close, measure, openApp, runErrors, settle, shot, until, writeFrames } from './screens/lib.mjs'

export const size = '1280x820'
const WIDTHS = [
  { width: 1280, height: 820 },
  { width: 1360, height: 880 },
  { width: 420, height: 820 },
  { width: 360, height: 700 }
]
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AAAwAB/wFfIQAAAABJRU5ErkJggg=='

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
    console.error(`FAIL ${name}: ${message}`)
    return null
  }
}

const viewport = async (session, { width, height }) => {
  await session.win.setViewportSize({ width, height })
  await settle(session.win, 350)
}

const open = async (data) => {
  const session = await openApp({ data, locale: 'en-US', seed: 1, size: '1280x820' })
  await until(session.win, '.sidebar')
  await settle(session.win, 500)
  return session
}

const header = async (session) => session.win.evaluate(() => {
  const tile = document.querySelector('.workspace__logo')
  const img = tile?.querySelector('img')
  const rect = tile?.getBoundingClientRect()
  return {
    src: img?.getAttribute('src') ?? '',
    initial: img ? '' : (tile?.textContent ?? '').trim(),
    box: rect ? { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) } : null,
    naturalWidth: img?.naturalWidth ?? 0
  }
})

const overflow = async (session) => session.win.evaluate(() => {
  const doc = document.documentElement
  return { scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth, bodyScrollWidth: document.body.scrollWidth }
})

const focusRing = async (session) => {
  await session.win.locator('.workspace-picker__button').focus()
  await settle(session.win, 150)
  return session.win.evaluate(() => {
    const el = document.activeElement
    if (!el) return { focused: false }
    const style = getComputedStyle(el)
    return {
      focused: el.classList.contains('workspace-picker__button'),
      visible: el.matches(':focus-visible'),
      outline: style.outlineStyle,
      shadow: style.boxShadow
    }
  })
}

const hiddenState = async (session) => session.win.evaluate(() => ({
  tucked: document.querySelectorAll('.tucked').length,
  toggle: document.querySelectorAll('.tucked__toggle').length,
  items: document.querySelectorAll('.tucked__item').length,
  countLine: [...document.querySelectorAll('.sidebar *')].filter((el) => /\b\d+\s+(?:hidden|escondido)\b/i.test(el.textContent ?? '') && ![...el.children].some((child) => /\b\d+\s+(?:hidden|escondido)\b/i.test(child.textContent ?? ''))).map((el) => (el.textContent ?? '').trim()),
  rows: [...document.querySelectorAll('.top-row')].map((row) => (row.textContent ?? '').trim().slice(0, 40))
}))

const dropdownState = async (session) => {
  if (await session.win.locator('.workspace-picker__menu').count()) return
  await session.win.locator('.workspace-picker__button').first().click()
  await until(session.win, '[role="menuitemcheckbox"]')
}

const dropdownOptions = async (session) => session.win.evaluate(() => [...document.querySelectorAll('[role="menuitemcheckbox"]')].map((el) => ({ text: (el.textContent ?? '').trim(), checked: el.getAttribute('aria-checked') })))

const closeDropdown = async (session) => {
  await session.win.keyboard.press('Escape')
  await settle(session.win, 150)
}

const openManager = async (session) => {
  await dropdownState(session)
  await session.win.locator('.menu__item', { hasText: 'Manage workspaces' }).first().click()
  await until(session.win, '.modal__card.workspace-manager')
  await settle(session.win, 250)
}

const savePicture = async (session) => {
  await openManager(session)
  await session.win.locator('.workspace-picture__thumb').first().click()
  await until(session.win, '.modal__card.workspace-picture')
  await session.win.setInputFiles('.modal__card.workspace-picture input[type=file]', 'build/icon.png')
  await session.win.waitForSelector('.modal__card.workspace-picture .workspace-picture__placeholder.has-picture img', { timeout: 15_000 })
  await settle(session.win, 500)
  const saved = await session.win.evaluate(async () => {
    const list = await window.tucano.workspaces.list()
    const picture = list.workspaces.find((w) => w.id === list.selected)?.picture ?? ''
    return { picture, chars: picture.length, drawn: document.querySelector('.workspace__logo img')?.getAttribute('src') ?? '' }
  })
  return saved
}

export default async function story(t) {
  const rows = []
  const dataHidden = mkdtempSync(join(tmpdir(), 'sidebar-avatar-hidden-'))
  const dataLegacy = mkdtempSync(join(tmpdir(), 'sidebar-avatar-legacy-'))
  const dataSave = mkdtempSync(join(tmpdir(), 'sidebar-avatar-save-'))

  // 1. A section taken out of the sidebar: no count line, no tucked buttons, but still in the
  // dropdown and still Undo-able from the row menu.
  let session = await open(dataHidden)
  let hiddenLabel = ''
  await check('hidden-section-leaves-no-count-or-buttons', async () => {
    await dropdownState(session)
    const options = await dropdownOptions(session)
    const target = options.find((o) => /Asks|Perguntas/.test(o.text)) ?? options.find((o) => /Approvals|Aprovações/.test(o.text))
    assert.ok(target, `no sidebar section in the dropdown: ${JSON.stringify(options)}`)
    hiddenLabel = target.text
    await session.win.locator('[role="menuitemcheckbox"]').filter({ hasText: target.text.split('\n')[0] }).first().click()
    await closeDropdown(session)
    const state = await hiddenState(session)
    assert.equal(state.tucked, 0, `tucked block still drawn: ${JSON.stringify(state)}`)
    assert.equal(state.toggle, 0, `hidden-count toggle still drawn: ${JSON.stringify(state)}`)
    assert.equal(state.items, 0, `tucked put-back buttons still drawn: ${JSON.stringify(state)}`)
    assert.deepEqual(state.countLine, [], `hidden count line still drawn: ${JSON.stringify(state)}`)
    return state
  })
  await check('dropdown-still-offers-hidden-section', async () => {
    await dropdownState(session)
    const options = await dropdownOptions(session)
    const target = options.find((o) => /Asks|Perguntas/.test(o.text)) ?? options.find((o) => /Approvals|Aprovações/.test(o.text))
    assert.ok(target, `hidden section missing from the dropdown: ${JSON.stringify(options)}`)
    assert.equal(target.checked, 'false', `hidden section still checked: ${JSON.stringify(target)}`)
    await session.win.locator('[role="menuitemcheckbox"]').filter({ hasText: target.text.split('\n')[0] }).first().click()
    await settle(session.win, 200)
    await closeDropdown(session)
    const back = await hiddenState(session)
    assert.ok(back.rows.some((row) => row.includes(target.text.split('\n')[0])), `section did not come back: ${JSON.stringify(back)}`)
    return { label: hiddenLabel, checked: target.checked, restored: true }
  })
  await check('undo-toast-still-works', async () => {
    const more = session.win.locator('.top-row').filter({ hasText: 'Asks' }).locator('.top-row__more').first()
    await more.evaluate((el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    await until(session.win, '.menu__item')
    await session.win.locator('.menu__item', { hasText: 'Take out of the sidebar' }).first().click()
    await until(session.win, '.toast')
    const toastText = await session.win.locator('.toast__text').last().innerText()
    assert.match(toastText, /left the sidebar/i)
    const undo = session.win.locator('.toast button', { hasText: 'Undo' }).first()
    assert.ok(await undo.count(), 'the toast has no Undo button')
    await undo.click()
    await settle(session.win, 250)
    return { toast: toastText.trim(), undo: true }
  })
  for (const size of WIDTHS) {
    await viewport(session, size)
    const state = await hiddenState(session)
    const flow = await overflow(session)
    await check(`hidden-layout-${size.width}x${size.height}`, async () => {
      assert.equal(state.toggle, 0, `hidden count at ${size.width}`)
      assert.ok(flow.scrollWidth <= flow.clientWidth, `horizontal overflow at ${size.width}: ${JSON.stringify(flow)}`)
      return { state, flow }
    })
    const frame = await shot(session, `hidden-${size.width}x${size.height}`)
    rows.push({ selector: '.sidebar', frame, props: { viewportWidth: String(size.width) }, box: null, data: { shot: 'hidden', ...state, ...flow } })
  }
  await close(session)

  // 2. Legacy profile: the picture is in that workspace's database settings, but the registry entry
  // carries no picture. The square tile must still draw the image instead of the initial.
  let legacy = await open(dataLegacy)
  await close(legacy)
  const registry = JSON.parse(readFileSync(join(dataLegacy, 'workspaces.json'), 'utf8'))
  assert.ok(registry.workspaces.every((w) => !w.picture), 'the legacy fixture registry already carries a picture')
  const db = new DatabaseSync(join(dataLegacy, 'tucano.db'))
  db.prepare("INSERT INTO settings (key, value) VALUES ('workspacePicture', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(JSON.stringify(PNG))
  db.close()
  legacy = await open(dataLegacy)
  const legacyTile = await check('legacy-database-picture-draws-in-square-tile', async () => {
    const tile = await header(legacy)
    assert.equal(tile.src, PNG, `tile did not draw the stored picture: ${JSON.stringify(tile)}`)
    assert.equal(tile.initial, '', `tile still shows an initial: ${JSON.stringify(tile)}`)
    assert.ok(tile.naturalWidth > 0, `stored picture did not decode: ${JSON.stringify(tile)}`)
    return tile
  })
  const roundtrip = await check('legacy-picture-survives-relaunch', async () => {
    await close(legacy)
    legacy = await open(dataLegacy)
    const tile = await header(legacy)
    assert.equal(tile.src, PNG, `stored picture gone after relaunch: ${JSON.stringify(tile)}`)
    return tile
  })
  const legacyFrame = await shot(legacy, 'legacy-tile')
  rows.push({ selector: '.workspace__logo', frame: legacyFrame, props: { viewportWidth: '1280' }, box: legacyTile?.box ?? null, data: { shot: 'legacy', tile: legacyTile, roundtrip } })
  await close(legacy)

  // 3. A new picture saved through the app's real setPicture path, then a relaunch on the same data
  // and profile. The list must report it and the tile must keep it.
  let savedSession = await open(dataSave)
  const saved = await check('set-picture-writes-where-the-list-reads', async () => {
    const value = await savePicture(savedSession)
    assert.ok(value.picture.startsWith('data:image/png;base64,'), `workspace list has no picture after setPicture: ${JSON.stringify(value)}`)
    assert.equal(value.drawn, value.picture, `tile did not repaint from the saved picture: ${JSON.stringify(value)}`)
    return value
  })
  const persisted = await check('saved-picture-survives-relaunch', async () => {
    await close(savedSession)
    savedSession = await open(dataSave)
    const tile = await header(savedSession)
    assert.equal(tile.src, saved?.picture ?? 'no saved picture', `tile lost the picture after relaunch: ${JSON.stringify(tile)}`)
    assert.ok(tile.naturalWidth > 0, `picture did not decode after relaunch: ${JSON.stringify(tile)}`)
    return tile
  })
  const ring = await check('focus-ring-visible', async () => {
    const value = await focusRing(savedSession)
    assert.equal(value.focused, true, `focus did not reach the workspace button: ${JSON.stringify(value)}`)
    assert.ok(value.visible || value.outline !== 'none' || value.shadow !== 'none', `no focus ring: ${JSON.stringify(value)}`)
    return value
  })
  for (const size of WIDTHS) {
    await viewport(savedSession, size)
    const flow = await overflow(savedSession)
    const tile = await header(savedSession)
    await check(`avatar-layout-${size.width}x${size.height}`, async () => {
      assert.equal(tile.src, saved?.picture ?? 'no saved picture', `avatar gone at ${size.width}`)
      assert.ok(flow.scrollWidth <= flow.clientWidth, `horizontal overflow at ${size.width}: ${JSON.stringify(flow)}`)
      return { tile, flow }
    })
    if (size.width <= 420 && !(await savedSession.win.locator('.app.is-nav-open').count())) {
      await savedSession.win.locator('.mobile-nav').click()
      await settle(savedSession.win, 300)
    }
    const frame = await shot(savedSession, `avatar-${size.width}x${size.height}`)
    rows.push({ selector: '.workspace__logo', frame, props: { viewportWidth: String(size.width) }, box: tile?.box ?? null, data: { shot: 'avatar', tile, ...flow, ring } })
  }
  const errors = runErrors()
  writeFrames(t.out ?? 'C:/tmp/frames/sidebar-avatar', rows, {
    data: {
      widths: WIDTHS,
      source: 'worktree-local build, fake engines, temporary data and a separate Electron profile per launch',
      checks: results,
      pageErrors: errors
    }
  })
  await close(savedSession)
  const failed = results.filter((r) => !r.ok)
  console.log(`checks: ${results.length - failed.length}/${results.length} passed`)
  if (errors.length) {
    console.error(`page errors: ${errors.length}`)
    for (const error of errors.slice(0, 10)) console.error(`  ${error}`)
  }
  if (failed.length || errors.length) throw new Error(`${failed.length} failed checks and ${errors.length} page errors`)
}
