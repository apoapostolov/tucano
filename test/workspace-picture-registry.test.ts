// Upstream PR 689's registry-side workspace picture checks, kept beside the driver's own picture
// validation. The driver keeps its 40 px thumbnail and focus ring; only the selector in the CSS
// check is adapted to that shape.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, expect, it } from 'vitest'
import { Workspaces, workspaceId } from '../src/main/workspaces'
import { isWorkspacePicture, validateWorkspacePicture } from '../src/shared/workspace-picture'
import { workspaceParts } from '../src/shared/workspaces'

const dirs: string[] = []
const root = (): string => { const dir = mkdtempSync(join(tmpdir(), 'tucano-wpic-')); dirs.push(dir); return dir }
afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }) })

const PNG = 'data:image/png;base64,iVBORw0KGgo='
const SVG = 'data:image/svg+xml;base64,PHN2Zy8+'

it('accepts only the picture shapes the connector flow can store, plus safe https addresses', () => {
  for (const value of [PNG, SVG, 'https://example.com/mark.png', 'https://example.com/a?b=1']) expect(isWorkspacePicture(value), value).toBe(true)
  for (const value of [
    '', 'hello', 'data:text/html,<script>', 'data:image/png;base64,not base64!',
    'http://example.com/mark.png', 'javascript:alert(1)', 'file:///etc/passwd',
    'https://user:pass@example.com/mark.png', 'https://localhost/mark.png',
    'https://127.0.0.1/mark.png', 'https://[::1]/mark.png', 'https://10.1.2.3/mark.png',
    'https://169.254.169.254/latest/meta-data', 'https://example.local/mark.png',
    `data:image/png;base64,${'A'.repeat(32_000)}`
  ]) expect(isWorkspacePicture(value), value).toBe(false)
  expect(() => validateWorkspacePicture('')).not.toThrow()
  expect(() => validateWorkspacePicture('http://example.com/mark.png')).toThrow(/https/)
})

it('round trips one workspace picture through the registry on disk', () => {
  const dir = root()
  const registry = new Workspaces(dir)
  const id = registry.selected().id
  expect(registry.picture(id)).toBeUndefined()
  registry.setPicture(id, PNG)
  expect(registry.picture(id)).toBe(PNG)
  expect(registry.list()[0]!.picture).toBe(PNG)
  expect(new Workspaces(dir).picture(id)).toBe(PNG)
  expect(JSON.parse(readFileSync(join(dir, 'workspaces.json'), 'utf8')).workspaces[0].picture).toBe(PNG)
  registry.setPicture(id, 'https://example.com/mark.png')
  expect(new Workspaces(dir).picture(id)).toBe('https://example.com/mark.png')
})

it('keeps a picture to its own workspace and copies it only with General', () => {
  const dir = root()
  const registry = new Workspaces(dir)
  const first = registry.selected().id
  const copy = registry.create('Copy').id
  registry.setPicture(first, PNG)
  expect(registry.picture(copy)).toBeUndefined()
  registry.copyPicture(first, copy, workspaceParts({ context: true }))
  expect(registry.picture(copy)).toBeUndefined()
  registry.copyPicture(first, copy, workspaceParts({ general: true }))
  expect(registry.picture(copy)).toBe(PNG)
  registry.setPicture(first, '')
  expect(new Workspaces(dir).picture(first)).toBeUndefined()
  expect(new Workspaces(dir).picture(copy)).toBe(PNG)
})

it('refuses a bad picture without changing what is stored', () => {
  const dir = root()
  const registry = new Workspaces(dir)
  const id = registry.selected().id
  registry.setPicture(id, PNG)
  for (const bad of ['http://example.com/x.png', 'javascript:alert(1)', 'https://127.0.0.1/x.png', `data:image/png;base64,${'A'.repeat(32_001)}`]) {
    expect(() => registry.setPicture(id, bad)).toThrow()
    expect(registry.picture(id)).toBe(PNG)
  }
  expect(() => registry.setPicture('not-a-workspace', PNG)).toThrow('Workspace not found')
})

it('keeps the keyboard focus accent inside the driver thumbnail', () => {
  const css = readFileSync(new URL('../src/renderer/src/styles.css', import.meta.url), 'utf8')
  expect(css).toContain('.workspace-picture__thumb:focus-visible { outline: none; box-shadow: none; }')
  expect(css).toContain('.workspace-picture__ring { position: absolute; inset: 2px; border: 2px solid var(--accent); border-radius: 8px; opacity: 0; pointer-events: none; }')
  expect(css).toContain('.workspace-picture__thumb:focus-visible .workspace-picture__ring { opacity: 1; }')
})

it('fails closed on a registry carrying an unsafe picture', () => {
  const dir = root()
  const id = workspaceId()
  writeFileSync(join(dir, 'workspaces.json'), JSON.stringify({
    version: 1,
    selected: id,
    workspaces: [{ id, name: 'Workspace', dataDir: dir, webhookPort: 47717, gitPort: 47718, isDefault: true, picture: 'javascript:alert(1)' }]
  }))
  expect(() => new Workspaces(dir)).toThrow(/Invalid workspaces.json/)
})
