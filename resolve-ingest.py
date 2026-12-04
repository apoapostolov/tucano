from pathlib import Path

root = Path(r"C:/git-ext/tucano-wt/ingest-80c43e97")
end = ">>>>>>> 80c43e9708945382cb85b5bfe4fc9e01b85cd802\n"


def choose(path, side):
    p = root / path
    text = p.open("r", encoding="utf-8", newline="").read()
    lines = text.splitlines(keepends=True)
    out = []
    i = 0
    count = 0
    while i < len(lines):
        if lines[i].startswith("<<<<<<< "):
            ours = []
            theirs = []
            i += 1
            while not lines[i].startswith("======="):
                ours.append(lines[i])
                i += 1
            i += 1
            while not lines[i].startswith(">>>>>>> "):
                theirs.append(lines[i])
                i += 1
            assert lines[i] == end, (path, lines[i])
            i += 1
            out.extend(ours if side == "ours" else theirs)
            count += 1
        else:
            out.append(lines[i])
            i += 1
    p.open("w", encoding="utf-8", newline="").write("".join(out))
    print(path, "resolved", count, "conflicts, kept", side)


for path in [
    "CHANGELOG.md",
    "src/renderer/src/components/Sidebar.tsx",
    "src/renderer/src/styles.css",
    "test/sidebar-agents.test.tsx",
]:
    choose(path, "ours")


def replace(path, old, new):
    p = root / path
    text = p.open("r", encoding="utf-8", newline="").read()
    assert text.count(old) == 1, (path, text.count(old))
    p.open("w", encoding="utf-8", newline="").write(text.replace(old, new))
    print(path, "union import applied")


replace(
    "src/core/index.ts",
    """<<<<<<< HEAD
import { ACCOUNT_ENGINES, accountsOn, EXECUTION_DAYS, applyOrder, artifactUrl, isEffort, proposalsOf, type AgentChanges, type AgentDraft, type Conversation, type Proposal, type ProposalsResult, type UndoInfo, channelName, ENGINES, inQuietHours, modelInfo, personScope, rememberModels, scopePerson, usable, WEBHOOK_PORT, type Account, type AccountEngine, type Agent, type BrowserReply, type Message, type EngineId, type EngineStatus, type Person, type NodeInfo, type Routine, routineCap, type Settings, type Task, type TracesView, isTeam, MAX_TASK_TITLE, MAX_TASK_NOTES, type WikiChange, type WikiSource } from '../shared/types'
import { agentOwner, channelEditError, shareComputer as shareComputerFor, cleanName, dmOwner, hashSecret, Hub, MAX_NAME, mayEditChannel, nameLongError, nameTakenError, People, routineDetail, setChannelMembers as saveChannelMembers, stripInvisible, type Purged } from './people'
import { noticeOf, type NoticeArea, type NoticePicture } from '../shared/notice'
=======
import { ACCOUNT_ENGINES, accountsOn, EXECUTION_DAYS, applyOrder, proposalsOf, type AgentChanges, type AgentDraft, type LentFolder, type Conversation, type Proposal, type ProposalsResult, type UndoInfo, channelName, ENGINES, inQuietHours, modelInfo, personScope, rememberModels, scopePerson, usable, WEBHOOK_PORT, type Account, type AccountEngine, type Agent, type BrowserReply, type Message, type EngineId, type EngineStatus, type Person, type NodeInfo, type Routine, routineCap, type Settings, type Task, type TracesView, isTeam, MAX_TASK_TITLE, MAX_TASK_NOTES, type WikiChange, type WikiSource } from '../shared/types'
import { agentOwner, channelEditError, shareComputer as shareComputerFor, cleanName, dmOwner, hashSecret, Hub, MAX_NAME, mayEditChannel, nameLongError, nameTakenError, People, routineDetail, stripInvisible, type Purged } from './people'
>>>>>>> 80c43e9708945382cb85b5bfe4fc9e01b85cd802
""",
    """import { ACCOUNT_ENGINES, accountsOn, EXECUTION_DAYS, applyOrder, artifactUrl, isEffort, proposalsOf, type AgentChanges, type AgentDraft, type LentFolder, type Conversation, type Proposal, type ProposalsResult, type UndoInfo, channelName, ENGINES, inQuietHours, modelInfo, personScope, rememberModels, scopePerson, usable, WEBHOOK_PORT, type Account, type AccountEngine, type Agent, type BrowserReply, type Message, type EngineId, type EngineStatus, type Person, type NodeInfo, type Routine, routineCap, type Settings, type Task, type TracesView, isTeam, MAX_TASK_TITLE, MAX_TASK_NOTES, type WikiChange, type WikiSource } from '../shared/types'
import { agentOwner, channelEditError, shareComputer as shareComputerFor, cleanName, dmOwner, hashSecret, Hub, MAX_NAME, mayEditChannel, nameLongError, nameTakenError, People, routineDetail, setChannelMembers as saveChannelMembers, stripInvisible, type Purged } from './people'
import { noticeOf, type NoticeArea, type NoticePicture } from '../shared/notice'
""",
)

replace(
    "src/core/runs.ts",
    """<<<<<<< HEAD
import type { GrantLevel, LeaveAsk, TucaLeave, MemberMode, Participant, TeamUp } from '../shared/types'
import { ACCESS_REQUEST, CACHE_READ_WEIGHT, describeSchedule, workIn, ENGINES, ERRORS_STOP, usable, modelInfo, PENDING_WAIT_MINUTES, REPEAT_STOP, REPEAT_WARN, SAME_TOOL_STOP, SAME_TOOL_WARN, SLEEPS_FREE, SLEEPS_STOP, RUN_BUDGET_PCT, AUTO_CONTINUES, RUN_STALL_MINUTES, MAX_FOLLOW_ROUNDS, IMAGE_MIMES, MAX_IMAGE_BYTES, MAX_IMAGES_PER_MESSAGE, MAX_FILE_BYTES, MAX_FILES_PER_MESSAGE, type FileUpload, type Account, type Agent, type Approval, type Artifact, type ImageUpload, type Connector, type ConnectorTool, type Conversation, type EngineId, type Message, type ReplyTarget, type Quota, type Receipt, type Person, type Question, type Routine, type Run, type RunRound, type RunStatus, type Settings, type Step, wikiAccess, MAX_PROPOSALS, proposalKey, proposalsOf } from '../shared/types'
=======
import type { GrantLevel, LeaveAsk, TucaLeave } from '../shared/types'
import { ACCESS_REQUEST, CACHE_READ_WEIGHT, describeSchedule, workIn, ENGINES, ERRORS_STOP, usable, modelInfo, PENDING_WAIT_MINUTES, REPEAT_STOP, REPEAT_WARN, SAME_TOOL_STOP, SAME_TOOL_WARN, SLEEPS_FREE, SLEEPS_STOP, RUN_BUDGET_PCT, AUTO_CONTINUES, RUN_STALL_MINUTES, IMAGE_MIMES, MAX_IMAGE_BYTES, MAX_IMAGES_PER_MESSAGE, MAX_FILE_BYTES, MAX_FILES_PER_MESSAGE, type FileUpload, type Account, type Agent, type Approval, type Artifact, type ImageUpload, type Connector, type ConnectorTool, type Conversation, type EngineId, type Message, type Quota, type Receipt, type Person, type Question, type Routine, type Run, type RunStatus, type Settings, type Step, wikiAccess, MAX_PROPOSALS, proposalKey, proposalsOf, isAccessChange, onlyAccessChanges } from '../shared/types'
>>>>>>> 80c43e9708945382cb85b5bfe4fc9e01b85cd802
""",
    """import type { GrantLevel, LeaveAsk, TucaLeave, MemberMode, Participant, TeamUp } from '../shared/types'
import { ACCESS_REQUEST, CACHE_READ_WEIGHT, describeSchedule, workIn, ENGINES, ERRORS_STOP, usable, modelInfo, PENDING_WAIT_MINUTES, REPEAT_STOP, REPEAT_WARN, SAME_TOOL_STOP, SAME_TOOL_WARN, SLEEPS_FREE, SLEEPS_STOP, RUN_BUDGET_PCT, AUTO_CONTINUES, RUN_STALL_MINUTES, MAX_FOLLOW_ROUNDS, IMAGE_MIMES, MAX_IMAGE_BYTES, MAX_IMAGES_PER_MESSAGE, MAX_FILE_BYTES, MAX_FILES_PER_MESSAGE, type FileUpload, type Account, type Agent, type Approval, type Artifact, type ImageUpload, type Connector, type ConnectorTool, type Conversation, type EngineId, type Message, type ReplyTarget, type Quota, type Receipt, type Person, type Question, type Routine, type Run, type RunRound, type RunStatus, type Settings, type Step, wikiAccess, MAX_PROPOSALS, proposalKey, proposalsOf, isAccessChange, onlyAccessChanges } from '../shared/types'
""",
)

replace(
    "src/core/tuca-help.ts",
    """<<<<<<< HEAD
import { channelName, cleanTimes, dateAt, EFFORT_IDS, ENGINES, MAX_TIMES, modelInfo, nextRun, timesOf, validTime, type Schedule, type Agent, type AgentChanges, type Approval, type Connector, type Conversation, type Effort, type GrantLevel, type Routine, type Settings, type Proposal, type AgentDraft, proposalsOf } from '../shared/types'
=======
import { channelName, cleanTimes, dateAt, ENGINES, MAX_TIMES, modelInfo, nextRun, timesOf, validTime, type Schedule, type Agent, type AgentChanges, type Approval, type Connector, type Conversation, type Effort, type GrantLevel, type LentFolder, type Routine, type Settings, type Proposal, type AgentDraft, proposalsOf } from '../shared/types'
>>>>>>> 80c43e9708945382cb85b5bfe4fc9e01b85cd802
""",
    """import { channelName, cleanTimes, dateAt, EFFORT_IDS, ENGINES, MAX_TIMES, modelInfo, nextRun, timesOf, validTime, type Schedule, type Agent, type AgentChanges, type Approval, type Connector, type Conversation, type Effort, type GrantLevel, type LentFolder, type Routine, type Settings, type Proposal, type AgentDraft, proposalsOf } from '../shared/types'
""",
)

# Upstream's folded-sidebar tests assert the narrower PR 682 behavior. Keep every case,
# with expectations matched to the owner's wider driver behavior.
p = root / "test/sidebar-agents.test.tsx"
t = p.open("r", encoding="utf-8", newline="").read()
changes = [
    ("describe('rows that stay in a folded sidebar', () => {\n  const ch = (id: string, name: string, unread = 0): Conversation => ({ id, kind: 'channel', name, members: ['a1'], unread })\n  const inGroup = (channels: string[]): State['settings'] => ({ channelLayout:",
     "describe('upstream cases for rows that stay in a folded sidebar', () => {\n  const ch = (id: string, name: string, unread = 0): Conversation => ({ id, kind: 'channel', name, members: ['a1'], unread })\n  const inGroup = (channels: string[]): State['settings'] => ({ channelLayout:"),
    ("it('keeps a channel with a question in a folded group, but not a working or a quiet one'", "it('keeps a channel with a question or work in a folded group, but not a quiet one'"),
    ("    // Work going on doesn't wait on the person: the fold keeps it out of sight.\n    expect(channelRow('geral').className).not.toContain('is-attention')\n    expect(shown(channelRow('geral'))).toBe(false)",
     "    // Work going on stays in the folded group on the driver.\n    expect(channelRow('geral').className).toContain('is-attention')\n    expect(shown(channelRow('geral'))).toBe(true)"),
    ("it('folds away a channel and a DM with unread only: the header badge counts them'", "it('keeps a channel and a DM with unread only: the header badge counts them too'"),
    ("    expect(channelRow('geral').className).toContain('is-unread')\n    expect(shown(channelRow('geral'))).toBe(false)\n    expect(row('Lia').className).toContain('is-unread')\n    expect(shown(row('Lia'))).toBe(false)",
     "    expect(channelRow('geral').className).toContain('is-unread')\n    expect(shown(channelRow('geral'))).toBe(true)\n    expect(row('Lia').className).toContain('is-unread')\n    expect(shown(row('Lia'))).toBe(true)"),
    ("it('a thread reply that raises the unread count does not bring the row back'", "it('a thread reply that raises the unread count brings the row back'"),
    ("    expect(channelRow('geral').className).toContain('is-unread')\n    expect(shown(channelRow('geral'))).toBe(false)",
     "    expect(channelRow('geral').className).toContain('is-unread')\n    expect(shown(channelRow('geral'))).toBe(true)"),
    ("  const teamState = { ...team, agents: [agent({ id: 'a2', name: 'Theo', handle: 'theo' })], conversations: [dm({ id: 'd2', name: 'a2', members: ['a2'] })], messages: { d2: [msg('m1', 'd2', 'a2', 'waiting_input')] }, settings: { folded: ['section:agents'] } as State['settings'] }",
     "  const teamState = { ...team, people: [ana, bia], you: 'bia', agents: [agent({ id: 'a2', name: 'Theo', handle: 'theo', owner: 'ana' })], conversations: [dm({ id: 'd2', name: 'a2', members: ['a2'], owner: 'bia' })], messages: { d2: [msg('m1', 'd2', 'a2', 'waiting_input')] }, settings: { folded: ['section:agents'] } as State['settings'] }"),
]
for old, new in changes:
    count = t.count(old)
    assert count == 1, (old[:70], count)
    t = t.replace(old, new)
p.open("w", encoding="utf-8", newline="").write(t)
print("test/sidebar-agents.test.tsx expectations adjusted")

p = root / "test/sidebar-layout.test.ts"
t = p.open("r", encoding="utf-8", newline="").read()
old = """it.skipIf(!existsSync(chromium.executablePath()))('keeps the rows that wait on the person inside a fold, and hides the rest', async () => {"""
new = """it.skipIf(!existsSync(chromium.executablePath()))('keeps the rows that need the person inside a fold, and hides the rest', async () => {"""
assert t.count(old) == 1
t = t.replace(old, new)
old = """          <button class="nav-item is-attention">asked in a channel</button>
          <button class="nav-item is-unread">unread</button>
          <button class="nav-item is-active">where you are</button>"""
new = """          <button class="nav-item is-attention">asked in a channel</button>
          <button class="nav-item is-unread">unread</button>
          <button class="nav-item is-active">where you are</button>
          <button class="nav-item is-attention">working in a channel</button>"""
assert t.count(old) == 1
t = t.replace(old, new)
old = """      ['asked in a channel', 'flex'],
      ['unread', 'none'],
      ['where you are', 'flex'],
      ['quiet', 'none'],
      ['asked me', 'flex'],
      ['quiet agent', 'none']"""
new = """      ['asked in a channel', 'flex'],
      ['unread', 'flex'],
      ['where you are', 'flex'],
      ['working in a channel', 'flex'],
      ['quiet', 'none'],
      ['asked me', 'flex'],
      ['quiet agent', 'none']"""
assert t.count(old) == 1
t = t.replace(old, new)
p.open("w", encoding="utf-8", newline="").write(t)
print("test/sidebar-layout.test.ts expectations adjusted")
