import json
import os
import re
from pathlib import Path

root = Path(r"C:/git-ext/tucano-wt/ingest-80c43e97")
cache = {}


def files(scope):
    key = tuple(scope)
    if key in cache:
        return cache[key]
    out = []
    for item in scope:
        p = root / item
        if p.is_file():
            out.append(p)
        elif p.is_dir():
            out.extend(f for f in p.rglob("*") if f.is_file() and "node_modules" not in f.parts)
    cache[key] = out
    return out


def find(pattern, scope):
    rx = re.compile(pattern, re.I)
    for f in files(scope):
        if f.suffix not in {".ts", ".tsx", ".css", ".mjs", ".js", ".json", ".html", ".md"}:
            continue
        try:
            text = f.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        m = rx.search(text)
        if m:
            line = text.count("\n", 0, m.start()) + 1
            return f"{f.relative_to(root).as_posix()}:{line}"
    return None


SRC = ["src"]
CORE = ["src/core"]
RENDER = ["src/renderer/src"]
TEST = ["test"]
OUT = ["out/renderer/assets"]
ALL = ["src", "test"]

entries = []


def add(name, need=(), tests=(), absent=None, absent_scope=None):
    evidence = []
    ok = True
    for pattern, scope in need:
        hit = find(pattern, scope)
        if hit:
            evidence.append(hit)
        else:
            ok = False
            evidence.append(f"MISSING {pattern}")
    for t in tests:
        if (root / t).is_file():
            evidence.append(t)
        else:
            ok = False
            evidence.append(f"MISSING {t}")
    if absent is not None:
        hit = find(absent, absent_scope or SRC)
        if hit:
            ok = False
            evidence.append(f"FORBIDDEN {absent} at {hit}")
        else:
            evidence.append(f"absent: {absent}")
    entries.append((name, ok, evidence))


pkg = json.loads((root / "package.json").read_text())
add("identity: package fields", tests=["scripts/lib/identity.mjs"])
if not (pkg.get("name") == "tucanonext" and pkg.get("build", {}).get("productName") == "TucanoNext" and pkg.get("build", {}).get("appId") == "dev.tucano.next" and pkg.get("build", {}).get("publish") == [] and str(pkg.get("build", {}).get("nsis", {}).get("artifactName", "")).startswith("tucanonext-setup")):
    entries.append(("identity: package fields", False, ["package.json fields wrong"]))
add("identity: main process name", need=[(r"NAME = 'TucanoNext'", ["src/main/index.ts"])])
add("identity: no identity/quarantine/profile/dist/out/frames paths in merge", absent=r"^(profile/|quarantine/|frames/)|package-lock\.json$|^dist/|^out/", absent_scope=[])
if entries[-1][1]:
    import subprocess
    stray = subprocess.run(["git", "diff", "--name-only", "HEAD^1..HEAD"], cwd=root, capture_output=True, text=True).stdout
    bad = [l for l in stray.splitlines() if re.search(r"^(profile/|quarantine/|frames/)|package-lock\.json$|^dist/|^out/", l)]
    if bad:
        entries[-1] = ("identity: no identity/quarantine/profile/dist/out/frames paths in merge", False, bad)

add("conversation cleanup event path", need=[(r"conversation_cleared", ["src/core/index.ts"])], tests=["test/retention.test.ts", "test/retention-core.test.ts"])
add("copy actions and reply footer copy glyph", need=[(r"canCopyMarkdown", ["src/renderer/src/components/Conversation.tsx"]), (r"Reply to selection|Responder ao trecho", ["src/renderer/src/components/Conversation.tsx"])], tests=["test/copy-markdown.test.tsx", "test/reply-footer-line.test.ts"])
add("canCopyMarkdown in built renderer", need=[(r"canCopyMarkdown|Copiar Markdown|Copy as Markdown", OUT)])
add("stateful Follow: pill, cap, rounds, prompt pairing, Thought", need=[(r"MAX_FOLLOW_ROUNDS = 3", ["src/shared/types.ts"]), (r"MAX_FOLLOW_ROUNDS", ["src/core/runs.ts"]), (r"followIn", ["src/core/runs.ts"]), (r"Seguir", ["src/renderer/src/components/Conversation.tsx"])], tests=["test/follow-on-done.test.ts", "test/follow-pill.test.tsx", "test/follow-rounds.test.tsx", "test/thought-boundary.test.ts", "test/reply-order.test.ts"])
add("one-click steps handle 18 px over 2 px incl Follow", need=[(r"steps__handle|steps-handle|steps__rail", RENDER), (r"18px", RENDER)], tests=["test/steps-rail.test.tsx", "test/steps-open-ui.test.tsx", "test/live-steps.test.ts"])
add("Proceed button and setting at bottom of You > Conversations", need=[(r"proceedButton", ["src/renderer/src/components/Pages.tsx"]), (r"proceed__button", ["src/renderer/src/components/Decisions.tsx"])], tests=["test/proceed-core.test.ts", "test/proceed-ui.test.tsx", "test/proceed-boundary-core.test.ts"])
add("reply with selected message on same row as reply pill", need=[(r"selectedQuote", ["src/renderer/src/components/Conversation.tsx"])], tests=["test/reply-footer-order.test.tsx", "test/reply-shortcut.test.ts"])

add("thinking level on model row and bulk Keep", need=[(r"EFFORT_IDS", ["src/core/tuca-help.ts"]), (r"Keep|Manter", ["src/renderer/src/components/Pages.tsx"])], tests=["test/tuca-keep-and-batch-core.test.ts", "test/agent-models-ui.test.tsx"])
add("bulk fallback model row with main and reserve", need=[(r"fallbackModelId", ["src/shared/types.ts"]), (r"modelo_reserva", SRC)], tests=["test/team-reserve-model.test.ts"])
add("classifier notice and missing-key under dropdown", need=[(r"classifier|classificador", RENDER)], tests=["test/classifier-uses-ui.test.tsx"])
add("routine times follow clock setting, 12/24 differ", need=[(r"clock|timeOpts", ["src/core/runs.ts"])], tests=["test/routines-grid-times.test.tsx", "test/routines-view.test.ts"])
add("Quadro columns use app scrollbar", need=[(r"scrollbar", ["src/renderer/src/docs.css", "src/renderer/src/styles.css"])], tests=["test/tuca-group-ui.test.tsx"])
add("Router section removed from Settings", absent=r"Router model|Who replies in channels", absent_scope=["src/renderer/src/settings-structure.ts"], tests=["test/settings-structure.test.ts"])
add("danger-zone buttons right of text, wrap narrow", need=[(r"danger", ["src/renderer/src/styles.css"])], tests=["test/retention-danger-ui.test.tsx"])
add("Defuddle Clip paperclip glyph", need=[(r"defuddle.*icon: .clip.|icon: .clip.", ["src/renderer/src/components/AgentAddOns.tsx"]), (r"Defuddle Clip", ["src/shared/addons.ts"])], tests=["test/agent-addons-ui.test.tsx"])
add("saved harness pick clears when uninstalled", need=[(r"harness", ["src/renderer/src/components/Pages.tsx"])], tests=["test/harness-list-ui.test.tsx"])
add("workspace pictures 40/26/18 px, initials fallback", need=[(r"workspacePicture", ["src/shared/types.ts"]), (r"40px|40 px", ["src/renderer/src/styles.css"])], tests=["test/workspace-picture.test.ts", "test/workspace-picture-ui.test.tsx", "test/server-places-ui.test.tsx"])
add("oversized bitmap downscaled, SVG and >4 MiB rejected", need=[(r"32000|4 \* 1024|4 \* 1024 \* 1024", SRC)], tests=["test/connector-icon.test.ts", "test/connector-icon-tile.test.tsx"])
add("workspace focus ring inside tile, name 12 px after", need=[(r"12px", ["src/renderer/src/styles.css"])], tests=["test/workspace-picture-ui.test.tsx"])
add("team-up staleness dropdown: never, 5, 14, 30 days", need=[(r"teamUpDays", ["src/shared/types.ts"]), (r"14|30", ["src/renderer/src/components/Pages.tsx"])], tests=["test/team-up-helpers.test.ts"])

add("folded sidebar keeps active/unread/working/waiting; next-steps alone not", need=[(r"\.is-folded \.nav-item:not\(\.is-active\):not\(\.is-unread\):not\(\.is-attention\)", ["src/renderer/src/styles.css"]), (r"attention = working \|\| !!waiting", ["src/renderer/src/components/Sidebar.tsx"]), (r"attention = !!dm && \(working \|\| waits > 0\)", ["src/renderer/src/components/Sidebar.tsx"])], tests=["test/sidebar-agents.test.tsx", "test/sidebar-layout.test.ts", "test/agent-card-scroll-ui.test.tsx"])
add("unread/working/waiting badges at desktop and narrow", need=[(r"waiting-pill", ["src/renderer/src/components/Sidebar.tsx"]), (r"@media \(max-width: 760px\)", ["src/renderer/src/styles.css"])], tests=["test/sidebar-agents.test.tsx", "test/agent-card-scroll-ui.test.tsx"])
add("panel widen/back-to-thread and thread question strip", need=[(r"thread", ["src/renderer/src/components/Conversation.tsx"])], tests=["test/thread-opens-on-send.test.ts", "test/ask-strip.test.tsx", "test/store.test.ts"])
add("sidebar scroll visibility for rows that need you", need=[(r"is-attention", ["src/renderer/src/components/Sidebar.tsx"])], tests=["test/agent-card-scroll-ui.test.tsx"])

add("pedir room name <=22, <=3 witnesses, team_up, clipped handoff, six-hour reuse, privateTo", need=[(r"TEAM_UP_NAME_MAX = 22|TEAM_UP_NAME_MAX", ["src/shared/types.ts"]), (r"TEAM_UP_WITNESSES", ["src/shared/types.ts"]), (r"TEAM_UP_CHARS", ["src/shared/types.ts"]), (r"TEAM_UP_REUSE_MS", ["src/shared/types.ts"]), (r"privateTo", SRC)], tests=["test/team-up-helpers.test.ts", "test/team-fixes.test.ts", "test/team.test.ts"])
add("members dialog plain checkbox list, no mode select", need=[(r"checkbox", ["src/renderer/src/components/Pages.tsx"])], tests=["test/team-round3-ui.test.tsx"])
add("silent witnesses and one return task to asker", need=[(r"silenc|silent", SRC)], tests=["test/team-round2-core.test.ts", "test/team-round4-core.test.ts"])
add("channel mention non-member card with double reach check", need=[(r"reach", SRC)], tests=["test/mention-inclusion.test.ts", "test/mention-text.test.ts"])
add("DM mention opens named team room, one pointer line", need=[(r"named team room|sala", ["src/core/runs.ts"])], tests=["test/mention-inclusion.test.ts", "test/reply-order.test.ts"])
add("Decisions footer recommendation leftmost, own line under 760, no duplicate checkbox", need=[(r"ask__recommend--foot", ["src/renderer/src/styles.css"]), (r"@media \(max-width: 760px\)", ["src/renderer/src/styles.css"])], tests=["test/ask-recommend-alignment.test.ts", "test/decision-keys.test.ts"])

add("agent access card: computer/browser/folder, approval gated with apply-now, folder rules, Undo", need=[(r"ACCESS_REQUEST", ["src/shared/types.ts"]), (r"ACCESS_CHANGES", ["src/shared/types.ts"]), (r"folderToLend", ["src/core/computer.ts"])], tests=["test/agent-access-card.test.tsx", "test/agent-access-request.test.ts", "test/tuca-apply-now-core.test.ts"])
add("document viewer fit to width, details, full screen", need=[(r"FitH", ["src/renderer/src/components/FileViewer.tsx"]), (r"Tela cheia", ["src/renderer/src/components/docs/DocView.tsx"]), (r"Detalhes", ["src/renderer/src/components/docs/DocView.tsx"])], tests=["test/doc-details-default.test.ts"])
add("lent computer bare-command allow never grants node_bash", need=[(r"nodeCommand", ["src/core/runs.ts"]), (r"NODE_BASH", ["src/core/runs.ts"])], tests=["test/node-approvals.test.ts"])
add("traces settings timeout on Windows CI", need=[(r"60_000", ["test/traces-settings.test.ts"]), (r"win32", ["vitest.config.ts"])], tests=["test/traces-settings.test.ts"])

add("built app marker: Follow", need=[(r"Follow|Seguir", OUT)])
add("built app marker: workspace pictures", need=[(r"workspacePicture", OUT)])
add("built app marker: recommendation footer", need=[(r"recommend|recomenda", OUT)])
add("built app marker: DM team room", need=[(r"named team room|team_up|sala de trabalho", OUT)])
add("built app marker: agent access", need=[(r"pedir_acesso|ACCESS_REQUEST|access request", OUT)])

missing = [n for n, ok, _ in entries if not ok]
for name, ok, evidence in entries:
    print(("PRESENT " if ok else "MISSING ") + name + " :: " + "; ".join(evidence[:4]))
print(f"\nTOTAL {len(entries)} PRESENT {len(entries)-len(missing)} MISSING {len(missing)}")
if missing:
    print("MISSING ENTRIES: " + ", ".join(missing))
