# Rules for this repository

- The spec (`docs/superpowers/specs/2026-12-16-property-tycoon-design.md`) is the authority and plans argue from it; when tuning changes an amount the spec states, update the spec too, once the user accepts the change.
- The engine is pure: `applyAction` clones once and handlers mutate only that draft.
- `GameState` stays plain JSON, because saving and replaying depend on it.
- All randomness goes through `src/engine/rng.ts`, with no `Math.random` under `src/`, because setup codes and replays depend on it.
- Rivals see only `viewFor(state, seat)`, with no dice state and no other player's sealed bids, because the spec forbids rivals that appear to cheat.
- `src/engine` and `src/ai` use no DOM or Node APIs, so that they can run in a browser; in `src/sim` only `cli.ts` and `worker.ts` use Node's.
- Balance numbers live only in `src/engine/tuning.ts`, `src/engine/buildings.ts`, `src/engine/events.ts` and `src/ai/styles.ts`.
- After changing balance numbers or how rivals decide (`src/ai`), re-run `npm run sim`, confirm the result on hold-out seeds, and update the balance report in `docs/balance/`.
- Start hold-out seeds (`--seed-start`) well away from every start already used, which are 1, 1,000,000, 2,000,000 and 3,000,000 so far, because a run also uses the seeds from 100,000 above its start.
- Use original names and wording only, with nothing from Monopoly's branding.
- Node 18 is the target, so keep `vitest@^2` and `typescript@^5`; Vite 7 and Vitest 4 need Node 20.
- Work test first.
- Before every commit run `npx vitest run`, then `npm run typecheck`, and commit only if both pass.
- A commit that touches `src/ui` also needs `npm run test:browser` to pass.
- The only outside randomness is `src/ui/seed.ts`, which draws the seed of a new game.
- `playwright-core` stays at 1.49.1, because later versions need Node 20.
- In tests, use the `src/engine/testing.ts` helpers (`testState`, `give`, `place`, `forceDice`) rather than building states by hand.
