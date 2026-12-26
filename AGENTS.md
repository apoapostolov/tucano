# Working on Tucano as a coding agent

[CONTRIBUTING.md](CONTRIBUTING.md) has the setup, the checks, how the code is laid out and the conventions. This page is only about not waiting. In five weeks of sessions here, 44% of the time went to waiting for tools, and more than half of what this repository's commands took was three things: opening the app to look at a screen, running every test, and sleeping.

| To | Use | Not |
| --- | --- | --- |
| Look at a screen, or click through one | `node scripts/ui.mjs` ([docs/ui-driver.md](docs/ui-driver.md)): the app stays open between commands | A Playwright script of your own that opens the app each time |
| Check what you just changed | `npm run test:changed`, or `npx vitest run test/<file>` | `npm test` after every edit |
| Check everything, once, before the pull request | `npm run typecheck`, `npm test` | Running it again to read an error: failures are in `last-test-failures.log` |
| Start a new worktree | `npm run setup` | `npm ci` |

**Waiting for something:** wait for the thing itself, not for a number of seconds, and give it an end. This goes on as soon as the server answers, and gives up after 30 s, where `sleep 10` always takes ten:

```bash
for i in $(seq 150); do curl -s localhost:7337 >/dev/null && break; sleep 0.2; done
```

In Playwright that is `expect(...)` or `locator.waitFor()`, never `waitForTimeout`.

**Waiting for CI:** `gh pr checks <number> --watch --fail-fast`, in the background if you can run it there, and go on with something else.

**Searching:** inside the repository (`git grep`, `rg`). A search through the home folder doesn't finish in the two minutes a command usually gets.

**Several commands that don't depend on each other** go in one message, or in one command.

## Sessions in this tree

More than one session works on `C:/git-ext/tucano-wt/daily-driver` at a time. Apostol gives each one
a different part of the software. Read this before your first edit.

- **Small change, one module plus its test:** work here, but run `git status --porcelain` first and
  leave if someone else has those files in flight.
- **Anything bigger:** work in your own worktree,
  `git worktree add C:/git-ext/_wt/tucano_<topic> -b wt/<topic> daily-driver-latest`, and land it
  through the gate below. Never create a worktree inside a repository checkout.
- **Say what you hold before you edit:** `intercom list-cwd` then `intercom send` to the sessions
  here, naming the files you take. First claim keeps the file; the second moves to its own worktree.
- **Shared files cause every conflict:** `package.json`, `package-lock.json`, `CHANGELOG.md`,
  `src/renderer/src/styles.css`, `src/renderer/src/store.ts`,
  `src/renderer/src/settings-structure.ts`, `src/core/db.ts`, `src/core/index.ts`,
  `src/core/settings-patch.ts`, `src/core/policy-people.ts`. Touch one only after announcing it, and
  make the shared edit last.
- **Land through one gate:** `npm run typecheck` clean and the tests beside your modules passing in
  your own worktree, one feature per commit with its CHANGELOG line, then report the branch, the head
  SHA, the gates you ran with their counts, each conflict you resolved with the reason, and the proof
  frames you shot under `C:/tmp/frames/<topic>/` (before and after PNGs, marked copies, `frames.json`
  with the measured values, a motion WebP where the claim is motion) with the claim each one proves. Your word
  on those tests is taken. Tucano Deployer (`C:/Users/theap/.orca/bots/tucano-deployer`) then checks
  only what you cannot see about your own work (head matches, `git diff --check` clean, identity
  intact, nothing from `profile/` or `quarantine/` or `frames/`, CSS braces balanced), merges into
  `daily-driver-latest` on green, and the driver is rebuilt and relaunched from it.
- **Never:** `git reset --hard`, `-X ours`/`-X theirs`, `checkout --theirs` on a whole file, a
  force-push of `daily-driver-latest`, edits to `profile/`, `dist/` or `out/`, or an install.

The long version, with the reasons: `C:/Users/theap/.orca/bots/tucano-deployer/memory/tucano-session-coordination.md`.
