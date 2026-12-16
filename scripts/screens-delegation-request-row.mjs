// Proof story for the Cancel request action on the colleague's line while a request is open.
// Run after npm run build: node scripts/screens.mjs delegation-request-row --out <dir>
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { close, idle, measure, openApp, shot, until, writeFrames } from './screens/lib.mjs'

export const title = 'Cancel request on hover'
export const size = '1440x900'

export default async function story(t) {
  const options = { size: t.size ?? size, seed: 1, locale: 'pt-BR', fake: true }
  let app = await openApp(options)
  await until(app.win, '.sidebar')
  const data = app.data
  const db = new DatabaseSync(join(data, 'tucano.db'))
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('telemetryAsked', 'true')").run()
  db.close()
  await close(app)
  app = await openApp({ ...options, data })
  let win = app.win
  const rows = []
  try {
    await until(win, '.sidebar')
    await idle(app)
    assert.equal(await win.locator('.modal').count(), 0, 'no telemetry modal')
    const toggle = win.locator('.mobile-nav')
    if (await toggle.isVisible()) await toggle.click()
    await win.locator('.agent-row').filter({ hasText: 'Lia' }).locator('button.nav-item').first().click()
    await until(win, '.composer textarea')
    await idle(app)
    await win.locator('.composer textarea').fill('delegue a theo: demore 30 s e desenhe o mapa')
    await win.locator('.composer__send').click()
    const line = await until(win, '.asked-here .delegation-row')
    const cancel = line.locator('.delegation-actions').getByRole('button', { name: 'Cancelar pedido', exact: true })
    await cancel.first().waitFor({ state: 'attached', timeout: 60_000 })
    const before = await cancel.first().evaluate((b) => getComputedStyle(b.parentElement).opacity)
    await line.first().hover()
    const after = await cancel.first().evaluate((b) => getComputedStyle(b.parentElement).opacity)
    const frame = await shot(app, '01-request-row-with-cancel')
    const found = await measure(app, '.asked-here .delegation-row', ['gap', 'align-items'], { optional: true })
    rows.push({ frame, selector: '.asked-here .delegation-row', props: found[0]?.props ?? null, box: found[0]?.box ?? null, data: { before, after, button: await cancel.first().innerText() } })
  } catch (error) {
    const frame = await shot(app, 'failure')
    rows.push({ frame, selector: '.composer', props: null, box: null, data: { error: String(error), errors: app.errors } })
    throw error
  } finally {
    writeFrames(app.out, rows, { story: 'delegation-request-row', size: t.size ?? size, tag: t.tag ?? 'after' })
    await close(app)
  }
}
