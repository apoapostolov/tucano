import { useVisibleClock as useTick } from '../visible-clock'
import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react'
import { L } from '../../../shared/lang'
import type { Message } from '../../../shared/types'
import { allWorkingIds, dropQueued, messagesIn, reorderQueued, repliesOf, sendMessage, startQueued, stopRun, useStore, workingIds } from '../store'
import { Icon, type IconName, duration, roughly } from './ui'
import { MarkdownSnippet } from './MarkdownPreview'
import { normalizedFirstLine } from '../composer-markdown'

// What the drawer keeps about one conversation while the app is open: whether it is open, and the
// replies that ended here. Those stay as rows, marked with how they ended, until someone takes them
// off the list. Per conversation, so each DM and channel keeps its own and coming back to one finds
// it as it was left: none of it is shared across the rest of Tucano.
interface DrawerMemory {
  open?: boolean
  done: string[]
  working?: string // the replies at work when it was last drawn, so one that ends while you're elsewhere still counts
  hidden?: string[] // rows taken off by their trash, so an ended thread root doesn't come back on reopen
}
const NO_MESSAGES: Message[] = []
const drawerMemory = new Map<string, DrawerMemory>()
const drawerFor = (key: string): DrawerMemory => {
  const had = drawerMemory.get(key)
  if (had) return had
  const made: DrawerMemory = { done: [] }
  drawerMemory.set(key, made)
  return made
}
// A thread keeps its own memory, apart from the conversation it lives in and every other thread.
// A reply that ended, as the drawer shows it: how it ended, in a glyph and a tone. The words stay in
// the glyph's title, so the row has the room the Follow pill needs (the ended label was taking it).
const endedAs = (status: string): { icon: IconName; tone: 'ok' | 'bad' | 'off'; said: string } =>
  status === 'done'
    ? { icon: 'check', tone: 'ok', said: L('ui.workDrawer.done') }
    : status === 'failed' || status === 'limit_reached'
      ? { icon: 'x', tone: 'bad', said: L('ui.workDrawer.failed') }
      : { icon: 'pause', tone: 'off', said: L('ui.workDrawer.stopped') }
// What counts as ended: a reply waiting on a person (a question, an approval) is still in flight.
const ENDED = ['done', 'stopped', 'interrupted', 'failed', 'limit_reached', 'paused']

// The one-line field a drawer row opens for Steer (a reply at work) and Follow (one that ended).
// The pill keeps the row it is on; the field is that row's second line, one line tall, from where the
// row's words start to its right edge. Enter sends, Escape closes without sending, and the glyph stays
// asleep until there is something to send. The same call carries both: a steer reaches the reply at
// its next tool call, and for a done reply the core's `followIn` resumes it in place (runs.ts).
function RowPrompt({ icon, label, title, aria, placeholder, onSend }: {
  icon: IconName
  label: string
  title: string
  aria: string
  placeholder: string
  onSend: (text: string) => void
}): ReactNode {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const typed = note.trim()
  const close = (): void => {
    setOpen(false)
    setNote('')
  }
  const go = (): void => {
    if (!typed) return
    onSend(typed)
    close()
  }
  return (
    <div className={`steps__ask steps__ask--${icon}`}>
      <button
        type="button"
        className="steps__ask-pill steps__steer-pill"
        aria-label={label}
        aria-expanded={open}
        title={title}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <Icon name={icon} size={11} />
        <span className="steps__ask-pill__word">{label}</span>
      </button>
      {open && (
        <div className="steps__ask-note steps__ask-note--row">
          <input
            type="text"
            aria-label={aria}
            placeholder={placeholder}
            value={note}
            autoFocus
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && typed) {
                e.preventDefault()
                go()
              }
              if (e.key === 'Escape') close()
            }}
          />
          <button type="button" className="icon-btn icon-btn--sm steps__ask-send" title={L('ui.workDrawer.send')} aria-label={L('ui.workDrawer.send')} disabled={!typed} onClick={go}>
            <Icon name="send" size={12} />
          </button>
        </div>
      )}
    </div>
  )
}

// The work this conversation is carrying, attached above the field: the replies running right now,
// each with a Steer, the prompts waiting their turn with their order and controls, and the replies
// that already ended here — kept, marked with how they ended, with a Follow on the ones the core can
// resume. A reply inside one of this conversation's threads counts as work here too: its row opens
// that thread on it. Given a thread id, the same drawer sits above that thread's field and shows only
// that thread: its replies and its root when the root is itself a session. It opens by itself when it
// gains something to show — a queued prompt, or a second reply running at once — and can be closed;
// with nothing in it, it isn't there at all. Each conversation and each thread has its own.
export function WorkDrawer({
  conversationId,
  threadId,
  onJump,
  onThread
}: {
  conversationId: string
  threadId?: string
  onJump?: (messageId: string, threadId?: string) => void
  onThread?: (rootId: string) => void
}): ReactNode {
  // Ids, not the messages: a step streaming into one reply shouldn't redraw the list around it. A
  // thread drawer sees its own replies; the root joins when it qualifies, below.
  const storeIds = useStore((s) => (threadId ? workingIds(s, conversationId, threadId) : allWorkingIds(s, conversationId)))
  const replies = useStore((s) => (threadId ? repliesOf(s, conversationId, threadId) : NO_MESSAGES))
  const messages = useStore((s) => messagesIn(s, conversationId))
  const root = threadId ? messages.find((m) => m.id === threadId) : undefined
  const remember = drawerFor(threadId ? `${conversationId}::thread:${threadId}` : conversationId)
  const ids = threadId && root?.run?.status === 'working' ? [...storeIds, root.id] : storeIds
  const scoped = threadId ? (root ? [root, ...replies] : replies) : messages
  // What a colleague does on a request is on the card of the work it is part of, not a reply of its own here.
  // A person asked for one thing: however many replies it takes, going back and forth with colleagues, it is one row.
  const delegations = useStore((s) => s.delegations)
  const jobOf = (m: Message): string => m.run?.job ?? m.id
  const at = scoped.filter((m) => ids.includes(m.id))
  const out = new Set(delegations.filter((d) => d.state === 'open' && !d.private && d.originConversationId === conversationId).map((d) => d.originMessageId))
  const live = new Set([...at, ...scoped.filter((m) => out.has(m.id))].map(jobOf))
  const latest = (list: Message[]): Message[] => [...new Map(list.filter((m) => !m.run?.handed && !m.run?.delegation).map((m) => [jobOf(m), m])).values()]
  const running = latest(scoped.filter((m) => ids.includes(m.id) && !m.run?.handed && m.author.kind === 'agent' && !!m.run))
  // In the order it will run in: the place a person dragged the rows into (runs.ts, `reorderQueued`),
  // and after those the order they were written in.
  const queued = scoped
    .filter((m) => m.sendMode === 'queue')
    .sort((a, b) => (a.queuePos ?? Number.MAX_SAFE_INTEGER) - (b.queuePos ?? Number.MAX_SAFE_INTEGER) || a.at - b.at)
  const busy = queued.length > 0 || running.length > 1
  const [open, setOpen] = useState<boolean>(remember.open ?? busy)
  // The queued row being dragged, and the one it would land on: the grip is the handle, and the row it
  // is dropped on takes its place in the queue the core runs (runs.ts, `reorderQueued`).
  const [dragged, setDragged] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [ended, setEnded] = useState<string[]>(remember.done)
  const now = useTick(running.length > 0)
  // Two clicks for a destructive glyph: the first arms it and turns it red, the second does it.
  // Only one button is armed at a time; leaving it or clicking elsewhere disarms it.
  const [armed, setArmed] = useState<string | null>(null)
  const arm = (key: string, run: () => void): void => {
    if (armed === key) {
      setArmed(null)
      run()
      return
    }
    setArmed(key)
  }
  const disarm = (): void => setArmed(null)
  const oneLine = (text: string, max: number): string => normalizedFirstLine(text, max)
  // Inside a thread the row is already there: pass the root so Conversation focuses the message in
  // the thread that is open, instead of trying to open another one.
  const jumpTo = (m: Message): void => onJump?.(m.id, threadId ? (m.threadId ?? threadId) : m.threadId)

  // Which thread a row belongs to: the message that started it, in its own words. Nothing outside
  // threads has one, and those rows open a thread of their own.
  const threadRoot = (m: Message): Message | undefined => (m.threadId ? messages.find((x) => x.id === m.threadId) : undefined)
  const threadOf = (m: Message): string => m.threadId ?? m.id
  // The thread button's tooltip says which thread it opens, in that thread's own words.
  const into = (m: Message): string => {
    const root = threadRoot(m)
    if (!root) return L('ui.workDrawer.openThisReplysThread')
    return L('ui.workDrawer.openTheThreadNoText', { oneLine: oneLine(root.text, 60), hasOneLine: !!oneLine(root.text, 60) })
  }
  // What it says about a reply: the prompt it answers, not its own words.
  const asked = (m: Message): string => {
    const mine = messages.find((x) => x.id === (m.run?.job ?? m.run?.replyTo)) ?? messages.find((x) => x.id === (m.run?.replyTo ?? m.run?.routineAsk))
    return oneLine(mine?.title || mine?.text || m.run?.work || '', 90) || L('ui.workDrawer.reply')
  }
  const paint = (next: boolean): void => {
    remember.open = next
    setOpen(next)
  }
  const keep = (list: string[]): void => {
    remember.done = list
    setEnded(list)
  }
  const was = useRef(busy)
  useEffect(() => {
    if (busy && !was.current) paint(true) // it just got something to show
    was.current = busy
  }, [busy])
  // A reply that leaves the working list here has ended: it stays as a row of its own, so it can
  // still be jumped to, and only the trash glyph in that row takes it off.
  const working = ids.join(',')
  const watched = useRef(remember.working ?? working)
  useEffect(() => {
    const before = watched.current ? watched.current.split(',') : []
    const nowIds = working ? working.split(',') : []
    watched.current = working
    remember.working = working
    const over = before.filter((id) => !nowIds.includes(id) && !remember.done.includes(id))
    if (over.length) keep([...remember.done, ...over])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [working])
  // A queued prompt put before or after another: the whole queue goes in its new order, so the row it
  // was dropped on keeps its place and everything else keeps its own.
  const moveQueued = (from: string, to: string): void => {
    const order = queued.map((m) => m.id)
    const at = order.indexOf(from)
    const into = order.indexOf(to)
    if (at < 0 || into < 0 || at === into) return
    const next = [...order]
    next.splice(into, 0, ...next.splice(at, 1))
    // A thread drawer moves only its own rows. The core takes a whole-conversation order, so put
    // those rows back into their old slots and leave the parent and other threads where they were.
    if (!threadId) {
      reorderQueued(conversationId, next)
      return
    }
    const here = new Set(order)
    let atThread = 0
    const full = messages
      .filter((m) => m.sendMode === 'queue')
      .sort((a, b) => (a.queuePos ?? Number.MAX_SAFE_INTEGER) - (b.queuePos ?? Number.MAX_SAFE_INTEGER) || a.at - b.at)
      .map((m) => (here.has(m.id) ? next[atThread++]! : m.id))
    reorderQueued(conversationId, full)
  }
  // The root isn't one of the replies, but it can be a session in its own right. An ended root is a
  // finished row here; a trash on that row hides it for good.
  const rootEnded = !!root && !!root.run && ENDED.includes(root.run.status) && !remember.hidden?.includes(root.id) && !ended.includes(root.id)
  const finishedIds = rootEnded ? [root.id, ...ended] : ended
  const finished = latest(finishedIds.map((id) => scoped.find((m) => m.id === id)).filter((m): m is Message => !!m?.run && !m.run.handed && !live.has(jobOf(m)) && ENDED.includes(m.run.status)))
  // How long this work has been going: from the first reply of the same request, not just this reply.
  const since = (m: Message): number => Math.min(...scoped.filter((x) => !!x.run && jobOf(x) === jobOf(m)).map((x) => x.at))
  if (!running.length && !queued.length && !finished.length) return null
  const counts = [
    running.length > 0 ? L('ui.workDrawer.runningcountReplying', { runningCount: running.length }) : '',
    queued.length > 0 ? L('ui.workDrawer.queuedcountQueued', { queuedCount: queued.length }) : '',
    finished.length > 0 ? L('ui.workDrawer.finishedcountFinished', { finishedCount: finished.length }) : ''
  ]
    .filter((part) => part !== '')
    .join(' · ')
  return (
    <div className={`work-drawer ${open ? 'is-open' : ''}`}>
      <button type="button" className="work-drawer__head" onClick={() => paint(!open)} aria-expanded={open}>
        <Icon name="layers" size={13} />
        <span className="work-drawer__count">{counts}</span>
        <span className="work-drawer__more">{open ? L('ui.workDrawer.close') : L('ui.workDrawer.show')}</span>
        <span className={`work-drawer__caret ${open ? 'is-open' : ''}`}>
          <Icon name="caret" size={12} />
        </span>
      </button>
      {open && (
        <div className="work-drawer__list">
          {running.map((m) => (
            <div className="work-row" key={m.id}>
              <button type="button" className="work-row__go" onClick={() => jumpTo(m)} title={L('ui.workDrawer.goToThisReply')}>
                {m.run?.sessionName && <span className="work-row__name">{m.run.sessionName}</span>}
                <span className="work-row__dot" aria-hidden />
                <span className="work-row__text"><MarkdownSnippet text={asked(m)} /></span>
              </button>
              <span className="work-row__meta">{roughly(Math.max(1000, now - since(m)))}</span>
              {/* Steering first, stopping after it: what a person does to a running reply is say how
                  to go on far more often than kill it, and the x at the row's end is the last thing
                  under the pointer rather than the first. */}
              <div className="work-row__steer">
                <RowPrompt
                  icon="pointer"
                  label={L('ui.workDrawer.steer')}
                  title={L('ui.workDrawer.sayHowToGoOnWithoutStopping')}
                  aria={L('ui.workDrawer.steerForThisReply')}
                  placeholder={L('ui.workDrawer.howShouldItGoOn')}
                  onSend={(text) => void sendMessage(m.conversationId, text, [], m.threadId, [], 'steer', m.id)}
                />
              </div>
              {!threadId && (
                <button type="button"
                  className="icon-btn icon-btn--sm work-row__thread-btn"
                  title={into(m)}
                  aria-label={L('ui.workDrawer.openThisReplysThread')}
                  onClick={() => onThread?.(threadOf(m))}
                >
                  <Icon name="thread" size={12} />
                </button>
              )}
              {ids.includes(m.id) && (
                <button type="button"
                  className={`icon-btn icon-btn--sm work-row__stop ${armed === `stop:${m.id}` ? 'is-armed' : ''}`}
                  title={armed === `stop:${m.id}` ? L('ui.workDrawer.clickAgainToStop') : L('ui.workDrawer.stopThisReply')}
                  aria-label={L('ui.workDrawer.stopThisReply')}
                  onClick={() => arm(`stop:${m.id}`, () => stopRun(m.id))}
                  onBlur={disarm}
                  onMouseLeave={disarm}
                >
                  <Icon name="x" size={12} />
                </button>
              )}
            </div>
          ))}
          {queued.length > 0 && (
            <>
              <div className="work-drawer__group">{L('ui.workDrawer.queued')}</div>
              {queued.map((m) => (
                <div
                  className={`work-row work-row--queued ${over === m.id && dragged !== m.id ? 'is-over' : ''}`}
                  key={m.id}
                  onDragOver={(e: DragEvent<HTMLDivElement>) => {
                    if (!dragged || dragged === m.id) return
                    e.preventDefault() // a row is a place to drop one: the browser drops nothing it wasn't told about
                    if (over !== m.id) setOver(m.id)
                  }}
                  onDragLeave={() => setOver((was) => (was === m.id ? null : was))}
                  onDrop={(e: DragEvent<HTMLDivElement>) => {
                    e.preventDefault()
                    const from = e.dataTransfer?.getData('text/plain') || dragged
                    setOver(null)
                    setDragged(null)
                    if (from) moveQueued(from, m.id)
                  }}
                >
                  {/* The handle: dragged, it moves this prompt up or down the queue; the arrows do the
                      same from the keyboard. Off the jump button, so a drag never opens the message. */}
                  <span
                    className="work-row__grip"
                    role="button"
                    tabIndex={0}
                    draggable
                    title={L('ui.workDrawer.dragToChangeTheOrderOfThe')}
                    aria-label={L('ui.workDrawer.moveThisPromptInTheQueue')}
                    onDragStart={(e: DragEvent<HTMLSpanElement>) => {
                      setDragged(m.id)
                      e.dataTransfer.effectAllowed = 'move'
                      e.dataTransfer.setData('text/plain', m.id)
                    }}
                    onDragEnd={() => {
                      setDragged(null)
                      setOver(null)
                    }}
                    onKeyDown={(e: KeyboardEvent<HTMLSpanElement>) => {
                      const at = queued.findIndex((q) => q.id === m.id)
                      const to = e.key === 'ArrowUp' ? at - 1 : e.key === 'ArrowDown' ? at + 1 : -1
                      if (to < 0 || to >= queued.length) return
                      e.preventDefault()
                      moveQueued(m.id, queued[to]!.id)
                    }}
                  >
                    <Icon name="grip" size={11} />
                  </span>
                  <button type="button" className="work-row__go" onClick={() => jumpTo(m)} title={L('ui.workDrawer.goToThisPrompt')}>
                    <Icon name="clock" size={11} />
                    {/* The heading above already says it is waiting: the row is the prompt alone. */}
                    <span className="work-row__text"><MarkdownSnippet text={oneLine(m.text, 90) || L('ui.workDrawer.noText')} /></span>
                  </button>
                  {!threadId && (
                    <button type="button"
                      className="icon-btn icon-btn--sm work-row__thread-btn"
                      title={into(m)}
                      aria-label={L('ui.workDrawer.openThisPromptsThread')}
                      onClick={() => onThread?.(threadOf(m))}
                    >
                      <Icon name="thread" size={12} />
                    </button>
                  )}
                  {/* Past the cap it would wait for a slot: pressing this sends it now, which is what
                      asking for it means (runs.ts, `startQueued`). */}
                  <button type="button"
                    className="icon-btn icon-btn--sm work-row__start"
                    title={L('ui.workDrawer.startThisPromptNow')}
                    aria-label={L('ui.workDrawer.startThisPromptNow')}
                    onClick={() => startQueued(m.id)}
                  >
                    <Icon name="play" size={11} />
                  </button>
                  {/* Taking the prompt back before it went: it never runs, and the message goes with
                      its row, so the bubble it put in the conversation goes too (runs.ts, `dropQueued`).
                      The x sits at the row's end, where a running session carries its stop. */}
                  <button type="button"
                    className={`icon-btn icon-btn--sm work-row__drop ${armed === `drop:${m.id}` ? 'is-armed' : ''}`}
                    title={armed === `drop:${m.id}` ? L('ui.workDrawer.clickAgainToTakeItOut') : L('ui.workDrawer.takeThisPromptOutOfTheQueue')}
                    aria-label={L('ui.workDrawer.takeThisPromptOutOfTheQueue')}
                    onClick={() => arm(`drop:${m.id}`, () => dropQueued(m.id))}
                    onBlur={disarm}
                    onMouseLeave={disarm}
                  >
                    <Icon name="x" size={12} />
                  </button>
                </div>
              ))}
            </>
          )}
          {finished.length > 0 && (
            <>
              <div className="work-drawer__group">{L('ui.workDrawer.finished')}</div>
              {finished.map((m) => {
                const how = endedAs(m.run?.status ?? 'done')
                // The core resumes only a reply that ended as done. A stopped, cut or failed one keeps
                // its own way back (Continue / Try again) on the message itself, so it gets no Follow
                // here that the core would refuse.
                const followable = m.run?.status === 'done'
                return (
                  <div className="work-row work-row--done" key={m.id}>
                    <button type="button" className="work-row__go" onClick={() => jumpTo(m)} title={L('ui.workDrawer.goToThisReply')}>
                      <span className={`work-row__state work-row__state--${how.tone}`} title={how.said}>
                        <Icon name={how.icon} size={11} />
                      </span>
                      <span className="work-row__text"><MarkdownSnippet text={asked(m)} /></span>
                    </button>
                    {/* How it ended is the glyph in the row's own lead, with its words in the title: a
                        written label here costs the line its room. Follow is the same field as Steer,
                        sent through the same call; for a done reply the core's `followIn` takes it. */}
                    {followable && (
                      <div className="work-row__follow">
                        <RowPrompt
                          icon="down"
                          label={L('ui.workDrawer.follow')}
                          title={L('ui.workDrawer.sayHowThisReplyGoesOnNow')}
                          aria={L('ui.workDrawer.whatMoreThisReplyShouldDo')}
                          placeholder={L('ui.workDrawer.whatNext')}
                          onSend={(text) => void sendMessage(m.conversationId, text, [], m.threadId, [], 'steer', m.id)}
                        />
                      </div>
                    )}
                    {!threadId && (
                      <button type="button"
                        className="icon-btn icon-btn--sm work-row__thread-btn"
                        title={into(m)}
                        aria-label={L('ui.workDrawer.openThisReplysThread')}
                        onClick={() => onThread?.(threadOf(m))}
                      >
                        <Icon name="thread" size={12} />
                      </button>
                    )}
                    <button type="button"
                      className={`icon-btn icon-btn--sm work-row__remove ${armed === `remove:${m.id}` ? 'is-armed' : ''}`}
                      title={armed === `remove:${m.id}` ? L('ui.workDrawer.clickAgainToRemove') : L('ui.workDrawer.removeFromTheList')}
                      aria-label={L('ui.workDrawer.removeFromTheList')}
                      onClick={() => arm(`remove:${m.id}`, () => {
                        keep(remember.done.filter((x) => { const y = scoped.find((o) => o.id === x); return y ? jobOf(y) !== jobOf(m) : x !== m.id }))
                        if (threadId && m.id === threadId) remember.hidden = [...(remember.hidden ?? []), m.id]
                      })}
                      onBlur={disarm}
                      onMouseLeave={disarm}
                    >
                      <Icon name="trash" size={12} />
                    </button>
                  </div>
                )
              })}
            </>
          )}
        </div>
      )}
    </div>
  )
}
