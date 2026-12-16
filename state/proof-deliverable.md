# Delegation request proof

Captured at commit `4e2519806c42ad2e51c69e93d4fe827de08dcdb5` on `wt/delegation-upstream`, with a clean tracked tree. The screens harness opened the app in an isolated temporary `TUCANO_DATA` directory, with fake engines and telemetry left off (`telemetryAsked` seeded true before launch). `frames.json` records the story, the lib hash, the head and the measurements.

## Proved

`state/proof-frames/01-request-row-with-cancel.png` shows a request line under Lia's message while Theo is working: the colleague's pill reads `Theo · trabalhando · pensando`, and `Cancelar pedido` sits beside it. The measured row has `display: flex`, `gap: 4px 10px` and `align-items: center`; the button's text is `Cancelar pedido`. The story is reproducible with `node scripts/screens.mjs delegation-request-row --out <dir>` after `npm run build`.

## Not proved here

- The hover-only reveal on the `.delegation-row--chip` variant. The captured row is the `.asked-here .delegation-row` variant, where the action is visible at all times: the story measured opacity 1 before and after hovering, so it does not prove the fade-in on the chip variant. The CSS rule that does it is in `src/renderer/src/styles.css` and was not measured in a frame.
- A `cant_do` line produced by a live fake-engine reply in the packaged app. Three harness runs with the instruction `não consiga: sem acesso ao PostHog` and `fail with: no access to PostHog` ended the request with the generic `did not finish` line, so the fake engine's canned prompt did not take the `cant_do` branch there. The behavior itself is covered by the vitest case `a request the one asked could not do goes back as not done, with why, instead of a "done" with nothing` in `test/delegations.test.ts`, which passed in the focused run. No screenshot of a real cant_do line was captured.
