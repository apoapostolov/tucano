// Owner review contract, ported to the driver's own core: login before each CLI session, an item
// picker fed by the token, an honest connection state and admin-only connection RPCs and save paths.
// Fake CLI and fake token only; a temporary database holds every fixture.
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { setLang } from '../src/shared/lang'
setLang('en')
import { Db } from '../src/core/db'
import { Secrets, plainCipher } from '../src/core/secrets'
import { Vault } from '../src/core/vault'
import { NEEDS } from '../src/core/policy-people'
import { protonPlaceholder } from '../src/shared/vault'
import type { Agent } from '../src/shared/types'

const TOKEN = 'pst_fake_token_only_1234567890::FAKEKEY'
const SECRET = 'FAKE_SECRET_FROM_PASS_CLI_987654'
const fingerprint = createHash('sha256').update(TOKEN).digest('hex').slice(0, 16)
const fakeCli = `
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const e = process.env
const token = e.PROTON_PASS_PERSONAL_ACCESS_TOKEN || ''
const argv = process.argv.slice(2)
const marker = path.join(e.PROTON_PASS_SESSION_DIR || '.', 'fake-session')
const seen = {
  tokenFingerprint: crypto.createHash('sha256').update(token).digest('hex').slice(0, 16),
  tokenLength: token.length,
  sessionDir: e.PROTON_PASS_SESSION_DIR || '',
  reason: e.PROTON_PASS_AGENT_REASON || '',
  keyProvider: e.PROTON_PASS_KEY_PROVIDER || '',
  argv
}
fs.appendFileSync(e.PROTON_PASS_FAKE_CALLS, JSON.stringify(seen) + '\\n')
fs.writeFileSync(e.PROTON_PASS_FAKE_OBSERVED, JSON.stringify(seen))
if (e.PROTON_PASS_FAKE_MODE === 'expired') { console.error('fake: token expired'); process.exit(2) }
if (argv[0] === 'logout') { try { fs.unlinkSync(marker) } catch {}; process.exit(0) }
if (argv[0] === 'info') {
  if (fs.existsSync(marker) && fs.readFileSync(marker, 'utf8') === 'ok') { console.log('fake: session active'); process.exit(0) }
  console.error('fake: no session'); process.exit(2)
}
if (argv[0] === 'login') {
  if (e.PROTON_PASS_FAKE_MODE === 'login-fail') { console.error('fake: login refused'); process.exit(2) }
  fs.writeFileSync(marker, token.length ? 'ok' : 'no token')
  process.exit(token.length ? 0 : 2)
}
if (!fs.existsSync(marker)) { console.error('fake: no session'); process.exit(2) }
if (argv[0] === 'item' && argv[1] === 'list') {
  const items = e.PROTON_PASS_FAKE_MANY === '1'
    ? [{ title: 'DB password' }, { title: 'API key' }, ...Array.from({ length: 1200 }, (_, i) => ({ title: 'Bulk item ' + i }))]
    : [{ title: 'DB password' }, { title: 'API key' }]
  process.stdout.write(JSON.stringify({ items, folders: [] }))
  process.exit(0)
}
if (argv[0] === 'item' && argv[1] === 'view') { process.stdout.write('${SECRET}'); process.exit(0) }
process.exit(0)
`
const agent = (id: string): Agent => ({ id, name: id, handle: id, role: '', color: 'sky', instructions: '', modelId: 'sonnet', effort: 'low', limit: 1000, used: 0, grants: {}, memory: 'auto', computer: true, archived: false })
const owner = { id: 'owner', admin: true, team: false }
const within = <T>(p: Promise<T>, ms = 5_000): Promise<T> => Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timed out')), ms))])

function fixture(options: { expired?: boolean; missing?: boolean; loginFail?: boolean; many?: boolean } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'tucano-driver-review-'))
  const cli = join(root, 'pass-cli-fake.js')
  const observed = join(root, 'observed.json')
  const calls = join(root, 'calls.jsonl')
  writeFileSync(calls, '')
  writeFileSync(cli, fakeCli)
  const db = new Db(join(root, 'vault.db'))
  for (const id of ['lia', 'other']) db.saveAgent(agent(id))
  const secrets = new Secrets(db, plainCipher)
  const vault = new Vault({
    db,
    secrets,
    now: () => 1000,
    platform: 'linux',
    cli: {
      command: options.missing ? join(root, 'no-pass-cli-here.exe') : process.execPath,
      prefixArgs: options.missing ? [] : [cli],
      env: {
        PROTON_PASS_FAKE_OBSERVED: observed,
        PROTON_PASS_FAKE_CALLS: calls,
        ...(options.expired ? { PROTON_PASS_FAKE_MODE: 'expired' } : {}),
        ...(options.loginFail ? { PROTON_PASS_FAKE_MODE: 'login-fail' } : {}),
        ...(options.many ? { PROTON_PASS_FAKE_MANY: '1' } : {})
      }
    }
  })
  return { root, db, vault, calls, observed }
}

async function connectedFixture(options: { loginFail?: boolean; many?: boolean } = {}) {
  const f = fixture(options)
  await f.vault.saveProton(owner, { token: TOKEN, vault: 'Personal', agents: ['lia'] })
  await f.vault.save(owner, { name: 'PROTON_DB', value: protonPlaceholder('DB password'), source: 'proton', protonItem: 'DB password', agents: ['lia'], approve: false })
  return f
}

type Call = { argv: string[]; tokenFingerprint: string; tokenLength: number; sessionDir: string; reason: string }
const calls = (f: { calls: string }): Call[] => readFileSync(f.calls, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line) as Call)

describe('the driver pass-cli session after the owner review', () => {
  it('logs in before each session and again when info fails, with the token only in the child environment', async () => {
    const f = await connectedFixture()
    const picked = f.vault.pick('lia', ['PROTON_DB'], 'owner')
    if ('error' in picked) throw new Error(picked.error)
    const env = await f.vault.open(picked.keys, { agentId: 'lia', personId: 'owner', via: 'bash', reason: 'Read DB password for invoices' })
    expect(env.PROTON_DB).toBe(SECRET)
    const log = calls(f)
    expect(log.map((c) => c.argv[0])).toEqual(['info', 'logout', 'login', 'info', 'item', 'info', 'item'])
    const login = log.find((c) => c.argv[0] === 'login')!
    expect(login.tokenFingerprint).toBe(fingerprint)
    expect(login.tokenLength).toBe(TOKEN.length)
    expect(login.sessionDir).toContain(fingerprint.slice(0, 8))
    expect(log.find((c) => c.argv[1] === 'view')!.reason).toBe('Read DB password for invoices')
    expect(JSON.stringify(log)).not.toContain(TOKEN)
    expect(JSON.stringify(log)).not.toContain(SECRET)
  })

  it('reuses a live session and logs in again when the session is refused', async () => {
    const f = await connectedFixture()
    const picked = f.vault.pick('lia', ['PROTON_DB'], 'owner')
    if ('error' in picked) throw new Error(picked.error)
    await f.vault.open(picked.keys, { agentId: 'lia', via: 'bash', reason: 'first read' })
    const firstCount = calls(f).length
    await f.vault.open(picked.keys, { agentId: 'lia', via: 'bash', reason: 'second read' })
    expect(calls(f).length - firstCount).toBe(4) // info, item list, info, item view
    expect(calls(f).slice(firstCount).some((c) => c.argv[0] === 'login')).toBe(false) // the same session still works
    const marker = join(calls(f)[0]!.sessionDir, 'fake-session')
    writeFileSync(marker, 'expired')
    const after = calls(f).length
    await f.vault.protonCheck()
    expect(calls(f).slice(after).map((c) => c.argv[0])).toEqual(['info', 'logout', 'login', 'info', 'item'])
  })

  it('never yields a value when login fails', async () => {
    const f = await connectedFixture({ loginFail: true })
    const picked = f.vault.pick('lia', ['PROTON_DB'], 'owner')
    if ('error' in picked) throw new Error(picked.error)
    await expect(within(f.vault.open(picked.keys, { agentId: 'lia', via: 'bash', reason: 'read a blocked item' }))).rejects.toThrow(/Proton Pass not connected/)
    expect(calls(f).some((c) => c.argv[0] === 'login')).toBe(true)
    expect(calls(f).some((c) => c.argv[1] === 'view')).toBe(false)
    expect(f.db.vaultUses()).toEqual([])
    expect(JSON.stringify(f.db.secretKeys('').map((k) => f.db.getSecret(k)))).not.toContain(SECRET)
  })
})

describe('the driver connection card after the owner review', () => {
  it('does not call a bare command installed or trust a saved token without a check', async () => {
    const f = fixture({ missing: true })
    expect((await f.vault.proton())?.state).toBe('cli-missing')
    await f.vault.saveProton(owner, { token: TOKEN, vault: 'Personal', agents: ['lia'] })
    expect((await f.vault.proton())?.state).not.toBe('connected')
    expect((await f.vault.protonCheck())?.state).toBe('cli-missing')
  })

  it('finds a bare command on PATH and separates a refused token from a missing CLI', async () => {
    const previous = process.env.PATH
    try {
      process.env.PATH = dirname(process.execPath)
      const f = fixture()
      await f.vault.saveProton(owner, { token: TOKEN, vault: 'Personal', agents: ['lia'] })
      expect((await f.vault.proton())?.state).not.toBe('cli-missing')
      expect((await f.vault.protonCheck())?.state).toBe('connected')
      const bad = fixture({ loginFail: true })
      await bad.vault.saveProton(owner, { token: TOKEN, vault: 'Personal', agents: ['lia'] })
      expect((await bad.vault.protonCheck())?.state).toBe('expired')
    } finally {
      if (previous === undefined) delete process.env.PATH
      else process.env.PATH = previous
    }
  })

  it('gives the key editor the token’s titles without putting them in connection metadata', async () => {
    const f = await connectedFixture({ many: true })
    expect(await f.vault.availableProtonItems()).toHaveLength(1202)
    expect(JSON.stringify(await f.vault.protonCheck())).not.toContain('Bulk item')
    expect(JSON.stringify(f.db.secretKeys('').map((k) => f.db.getSecret(k)))).not.toContain('DB password')
  })
})

describe('the driver Proton RPC and key save after the owner review', () => {
  it('is admin-only at the door and refuses a member at the save path', async () => {
    for (const method of ['protonPass', 'saveProtonPass', 'checkProtonPass', 'protonPassItems'] as const) expect(NEEDS[method]).toBe('admin')
    const f = fixture()
    const member = { id: 'member', admin: false, team: true }
    await expect(f.vault.saveProton(member, { token: TOKEN, vault: 'Personal', agents: ['lia'] })).rejects.toThrow(/Only an admin/)
    await expect(f.vault.save(member, { name: 'PROTON_DB', value: protonPlaceholder('DB password'), source: 'proton', protonItem: 'DB password', agents: ['lia'], approve: false })).rejects.toThrow(/Only an admin/)
    expect(f.db.secretKeys('')).toEqual([])
    expect(f.db.vaultKeys()).toEqual([])
  })

  it('keeps a placeholder hint, stores no value and keeps the source when another page saves it', async () => {
    const f = await connectedFixture()
    const key = f.db.vaultKeys().find((k) => k.name === 'PROTON_DB')!
    expect(key.hint).toBe(protonPlaceholder('DB password'))
    expect(key.source).toBe('proton')
    expect(f.db.secretKeys('').map((k) => f.db.getSecret(k)).join('')).not.toContain(SECRET)
    await f.vault.save(owner, { id: key.id, name: key.name, agents: key.agents, approve: key.approve })
    expect(f.db.vaultKey(key.id)?.source).toBe('proton')
    await expect(f.vault.save(owner, { id: key.id, name: key.name, source: 'keychain', agents: key.agents, approve: false })).rejects.toThrow(/Paste the key/)
  })
})
