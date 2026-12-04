# Merge report: upstream 80c43e97 into ingest/upstream-80c43e97

Boundary: all source work happened in `C:/git-ext/tucano-wt/ingest-80c43e97` on branch `ingest/upstream-80c43e97`. The Orca launch workspace was used only to run commands and hold logs. `C:/git-ext/tucano/daily-driver-latest` remained at `4091a88991e129efebf5a2ac308fdc86f449b131`; no daily-driver worktree, PR worktree, installed app, release, CHANGELOG prose, install, launch or public prose was touched.

## Merge result

- Merge commit: `7d6b303e2737be2b04fcde1773ea113c2d7f3e49`
- Parents: `f803904fddc324d576d2a5ffa346cf7fa28dee76` (first, deployer-prepared branch head) and `80c43e9708945382cb85b5bfe4fc9e01b85cd802` (upstream head, version 0.2.51)
- Merge delta: 26 files, 863 insertions, 73 deletions; tree clean after commit.
- Real merge commit made with `git merge --no-commit --no-ff <sha>` followed by `git commit`. No `-X ours`, `-X theirs`, whole-file `checkout --theirs`, reset, stash, clean or force push.

## Conflicts and resolutions

1. `CHANGELOG.md` (two conflicts): kept the HEAD side verbatim. The deployer's preparation commit already carried upstream's new Unreleased access-card note; no new prose was authored by this worker.
2. `src/core/index.ts`: union import. Kept our `isEffort`, `noticeOf`, `setChannelMembers as saveChannelMembers` and people helpers, and added upstream's `LentFolder` type. Upstream's access-request application logic, `machine` wiring and `applyAgentChanges` auto-merged in. The inline `setChannelMembers` guard and reach checks stayed.
3. `src/core/runs.ts`: union import. Kept our `MemberMode`, `Participant`, `TeamUp`, `ReplyTarget`, `RunRound` and `MAX_FOLLOW_ROUNDS` symbols, and added upstream's `isAccessChange` and `onlyAccessChanges`. Upstream's access/security logic auto-merged in. Our DM-team inclusion, delegation bypass and channel-edit guard remained; no reach check was removed.
4. `src/core/tuca-help.ts`: union import. Kept our `EFFORT_IDS` and added upstream's `LentFolder`.
5. `src/renderer/src/components/Sidebar.tsx` (two conflicts): kept our `attention = working || !!waiting` for channels and `attention = !!dm && (working || waits > 0)` for agents, plus our team-up title and `users` icon. Upstream's narrower active/waiting-only hunk was rejected under the owner's PR 682 decision.
6. `src/renderer/src/styles.css` (two conflicts): kept our `.is-folded .nav-item:not(.is-active):not(.is-unread):not(.is-attention)` and `.is-folded .agent-row:not(:has(> .nav-item.is-active, > .nav-item.is-unread, > .nav-item.is-attention))` selectors. Upstream's narrower CSS was rejected.
7. `test/sidebar-agents.test.tsx`: kept our `shown` helper that counts `is-unread`. Upstream's new folded-sidebar cases were retained and renamed under `upstream cases for rows that stay in a folded sidebar`; expectations were changed to the driver behavior (working and unread rows stay visible, thread unread brings the row back). No test was deleted.
8. `test/sidebar-layout.test.ts` (semantic conflict from the auto-merge): kept upstream's browser harness, changed the folded-row expectation from `none` to `flex` for the unread row, added a working row with `flex`, and renamed the case to rows that need the person. Upstream tests were not removed.

## Gates

- `git diff --check HEAD^1..HEAD`: exit 0, clean.
- Conflict markers in merged tree (`git grep -q -E '^(<<<<<<<|=======|>>>>>>>)'`): exit 1, no matches.
- Forbidden paths in merge delta (`^(profile/|quarantine/|frames/)|package-lock.json$|^dist/|^out/`): none.
- CSS braces: `src/renderer/src/docs.css` 290 open / 290 close; `src/renderer/src/styles.css` 3922 open / 3922 close.
- `node scripts/lib/identity.mjs <worktree>`: exit 0, printed `TucanoNext: TucanoNext tucanonext dev.tucano.next`.
- `npm run typecheck`: exit 0.
- `npx vitest run <28 focused files>`: exit 0. 28 test files, 376 passed, 13 skipped, 0 failed (389 total). Skips are environment-gated Docker and symlink cases in `test/computer.test.ts` (11) and `test/docs-store.test.ts` (2).
- JSON rerun with the same 28 files: exit 0; 105 suites, 376 passed, 13 skipped, 0 failed. Per file counts: agent-access-card 3/0, agent-access-request 11/0, approval-card 12/0, ask-card 11/0, ask-recommend-alignment 3/0, computer-card-ui 18/0, computer 10/11 skipped, decision-keys 7/0, doc-details-default 3/0, docs-store 48/2 skipped, docs-tools 47/0, follow-on-done 7/0, follow-pill 6/0, follow-rounds 5/0, followups 5/0, mention-inclusion 12/0, node-approvals 19/0, proceed-ui 6/0, share-computer 5/0, sidebar-agents 41/0, sidebar-layout 5/0, steps-rail 8/0, team-up-helpers 8/0, traces-settings 22/0, tuca-apply-now-core 17/0, tuca-apply 8/0, tuca-help 22/0, tuca 7/0.
- `npm run build`: exit 0; Electron main, preload and renderer bundles built.
- `bin/fulltest.sh`: not run by this worker, per task ownership.

## Feature contract

Verdict: 42 of 42 entries present, 0 missing. The check covered identity fields and no forbidden paths; conversation cleanup, copy and Follow behavior; Proceed, thinking levels, fallback model, classifier notices, routine clock, Quadro scrollbar, Router removal, danger buttons, Defuddle glyph, harness clearing, workspace pictures and staleness; folded-sidebar wider behavior and badges; witnessed team-ups, member dialog, silent witnesses, mention cards, DM team room, Decisions footer; upstream access card, document viewer, bare-command safety and traces timeout; and built renderer markers for Follow, workspace pictures, recommendation footer, DM team room and agent access.

## Risks

- Full-suite result is unverified here; the deployer owns `bin/fulltest.sh` on the final tree.
- The folded-sidebar upstream tests were adapted to the owner's wider behavior rather than deleted. A reviewer should note the two folded-sidebar describe blocks in `test/sidebar-agents.test.tsx`.
- 13 focused tests are skipped by environment gates (Docker and symlink cases), not by assertion failures.
