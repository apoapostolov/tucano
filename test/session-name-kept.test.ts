// A session's name is written beside the running reply (src/core/titles.ts), while the runner keeps
// its own copy and saves it whole as it goes. Neither the next save to the database nor the next
// message sent to the window may drop the name: the chip would show while the reply works and vanish
// the moment it ends. Adapted from Eduardo's 84873371 fix to the driver's message and settings shapes.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { Db } from '../src/core/db'
import { Titles } from '../src/core/titles'
import type { Engine, EngineEvent } from '../src/core/engines/types'
import type { Agent, Message, Settings } from '../src/shared/types'

const agent: Agent = { id: 'a1', name: 'Lia', handle: 'lia', role: '', color: 'sky', instructions: '', modelId: 'sonnet', effort: 'low', limit: 1_000, used: 0, grants: {}, memory: 'auto', computer: false, archived: false }
const reply = (status: 'working' | 'done', text = ''): Message => ({ id: 'r1', conversationId: 'dm', author: { kind: 'agent', id: 'a1' }, text, at: 1, run: { status, steps: [] } })

const readyDb = (): Db => {
  const db = new Db(':memory:')
  db.saveAgent(agent)
  db.createConversation({ id: 'dm', kind: 'dm', name: 'lia', members: ['a1'], owner: db.ownerId() })
  return db
}

describe('a session name outlives the reply it names', () => {
  it('a later runner save without the name keeps the name stored on the reply', () => {
    const db = readyDb()
    db.saveMessage(reply('working'))
    db.setRunSessionName('r1', 'Notas da versão')
    // What the runner holds never had the name: it saves that copy when the reply ends.
    db.saveMessage({ ...reply('done', 'Pronto.'), run: { status: 'done', steps: [{ id: 's1', label: 'lendo', status: 'done' }] } })
    const saved = db.message('r1')!
    expect(saved.run).toMatchObject({ status: 'done', sessionName: 'Notas da versão' })
    expect(saved.text).toBe('Pronto.')
  })

  it('a run with nothing named is saved as it is', () => {
    const db = readyDb()
    db.saveMessage(reply('working'))
    db.saveMessage(reply('done'))
    expect(db.message('r1')!.run).toEqual({ status: 'done', steps: [] })
  })

  it('a message sent out for that reply carries the name the window already shows', async () => {
    const rows = new Map<string, Message>([['r1', reply('working')]])
    const db = {
      message: (id: string) => rows.get(id),
      setRunSessionName: (id: string, name: string) => rows.set(id, { ...rows.get(id)!, run: { ...rows.get(id)!.run!, sessionName: name } }),
      addReceipt: vi.fn()
    } as unknown as Db
    const engine = {
      async *run(): AsyncGenerator<EngineEvent> {
        yield { type: 'text', delta: 'Notas da versão' } as EngineEvent
        yield { type: 'done', text: 'Notas da versão', usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0 } } as EngineEvent
      }
    } as unknown as Engine
    const settings = { memoryModel: 'haiku', sessionNameEnabled: true, engines: { claude: { installed: true, loggedIn: true } } } as unknown as Settings
    const titles = new Titles({ db, engines: { claude: engine } as never, settings: async () => settings, emit: vi.fn(), workDir: mkdtempSync(join(tmpdir(), 'tucano-names-kept-')) })
    expect(await titles.nameSession(reply('working', 'Revisar as notas da versão'))).toBe('Notas da versão')
    // The runner's own copy, done now, with no name on it.
    const done = reply('done')
    expect(titles.withName(done).run?.sessionName).toBe('Notas da versão')
    // Someone else's reply is left as it is.
    const other = { ...done, id: 'r2' }
    expect(titles.withName(other)).toBe(other)
  })
})
