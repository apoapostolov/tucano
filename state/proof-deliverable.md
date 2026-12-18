# Hidden options dropdown proof

Captured at commit `19b84c5c1abc578fbf29ffa30aae82b118cd2e22` on `wt/hidden-dropdown`. The tracked tree was clean when the story ran. `frames.json` records the story path, the screens library hash, the sample sizes, the seeded settings and each measurement.

## How the test version was launched

`npm run build` then `node scripts/screens.mjs hidden-options-dropdown --out C:/git-ext/_wt/tucano-hidden-dropdown/state/proof-frames --tag after`. The harness launched the built app from this worktree with `TUCANO_DATA` pointed at a fresh temporary folder, `TUCANO_SEED=1`, `TUCANO_FAKE_ENGINES=1` and `TUCANO_LOCALE=en-US`. The first boot created the scratch workspace. A SQLite write into that scratch database set `sidebarHidden` to `asks` and `approvals`, `language` to `en`, and `telemetryAsked` to true. The new key was deleted for the on state and written as `false` for the off state. Each state was a fresh launch of the same scratch data. The live install and its profile were never opened.

The app opened at `file:///C:/git-ext/_wt/tucano-hidden-dropdown/out/renderer/index.html`, confirmed by a window wait for `.sidebar` and by the URL recorded in every frame row. The run reported no page errors and exited 0.

## Frames

1. `01-appearance-on-1440x900.png`: Settings › You › Appearance with the new switch directly above "In the sidebar". The switch reads on with the key unset. The hint says "When off, hidden items stay out of the sidebar and no hidden-items line shows." The row index is 7 and the "In the sidebar" row index is 8.
2. `02-tucked-open-1440x900.png`: the sidebar's "2 hidden" line opened to the two taken-out options, Asks and Approvals. Both have a "put back" action. The sidebar does not show either item as a normal top row.
3. `03-appearance-off-1440x900.png`: the same scratch workspace after one settings change and a relaunch. The switch reads off, the "2 hidden" line is gone, and Asks and Approvals are gone from the sidebar. Their checkboxes in "In the sidebar" stay visible and unticked, so the restore path remains.
4. `01-appearance-on-420x900.png`, `02-tucked-open-420x900.png`, `03-appearance-off-420x900.png`: the same three states at 420 by 900. The phone drawer is closed for the settings frames so the card is readable, and open for the tucked frame.
5. `04-sidebar-off-420x900.png`: an extra frame for the off state at 420 by 900 with the phone drawer open. It shows no hidden-items line and no hidden options, with the off switch visible behind the drawer.

`01-request-row-with-cancel.png` in the same folder belongs to an earlier, unrelated proof on another branch and is not part of these claims.

## Verified in code

In the driver tree `npx tsc --noEmit -p tsconfig.json` exited 0. `npm run i18n:check` passed 25 tests in 2 files. `npm run check:settings` passed 24 tests in 2 files after its placement check. A focused Vitest run over nine files passed 132 tests. The sidebar tests cover the default-on line, the off state after a settings change, an open dropdown closing when the switch turns off, an item returning while something waits, and restoring from the Appearance checkboxes.

## Not proved here

The item waiting case is covered by Vitest and by the unchanged hidden-item rules, not by a frame. Leve has no tucked control, so there is no second surface to photograph. The owner has not approved this test version yet. No merge into `daily-driver-latest`, install over the live app, deploy, release, push, PR or public prose followed from this work.
