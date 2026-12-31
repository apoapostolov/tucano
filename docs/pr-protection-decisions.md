# PR protection decisions

Conflicts between an upstream change and a TucanoNext choice, with Apostol's decision and the outcome.
Fields: date, surface, opposing change, decision, reason, outcome.

## 2026-12-31: upstream `cca5873cc` (ingest into daily driver 0.9.3)

| # | Conflict surface | Opposing upstream change | Apostol's decision | Reason | Outcome |
| --- | --- | --- | --- | --- | --- |
| 1 | `wallWindows` default in the `ChromeBrowsers` constructor, `src/core/chrome.ts` | Upstream sets `private wallWindows = true` because its quiet window (`QUIET` and `connect(behind)`) starts behind the other windows on a Mac and takes no focus; the fork had `process.platform !== 'darwin'` from a 2026-11-22 measurement of 8 s of stolen focus | Take theirs on 2026-12-31 | Upstream's quiet window measured 0 ms focus stolen on 2026-12-30, answering the reason for the fork guard | `wallWindows = true` with upstream's comment; a Mac wall now opens a real window behind the others, and `boxInWindow` plus `captchaPassedInWindow` are active on macOS; fork `addOns`, `flags`, `--enable-automation`, `about:blank` start plus post-handshake `navigate()`, `windowAt`, and `kept` cookie restore all kept |
