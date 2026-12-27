# Property Tycoon

## What this is

A property-trading board game against computer rivals, where the rent a building earns depends partly on what stands next to it. So far the repository holds the rules engine, the rivals and a balance simulator. The browser screens (Plan 2) are being built. There is a rough version that can be played from start to finish, with plain blocks for buildings. It has no animation or building previews yet, and you can answer rivals' trade offers but not make your own.

## Requirements

- Node 18.14 or later
- npm

## Getting started

To play:

```
npm install
npm run build
```

Then open `dist/property-tycoon.html` by double-clicking it. It is one file that needs no server or internet. The game saves itself in that browser after every move, and **Continue** on the start screen picks it up again.

To check the code:

```
npm test
npm run typecheck
npm run test:browser
```

`npm run test:browser` builds it and tests it in Edge or Chrome, one of which must be installed.

## Balance simulator

The simulator plays four-player games between computer rivals and checks that no style, building or zone is too strong.

```
npm run sim
npm run sim -- --games 20 --zone-games 5
```

| Flag | Default | Meaning |
|---|---|---|
| `--games N` | 2000 | Games with mixed rivals, at least 1. |
| `--zone-games N` | 500 | Games per zone in which one rival focuses on that zone. 0 skips the zone checks. |
| `--length L` | `medium` | `short`, `medium` or `long`. |
| `--seed-start N` | 1 | Seed of the first game. The same options give the same results. |
| `--workers N` | half the logical processors | Child processes that play games in parallel, from 1 to the number of logical processors. |
| `--json FILE` | off | Also write the options, results and checks to this file. Its folder is created if needed; `sim-results/` is ignored by git. |

The full default run takes roughly 8 to 9 minutes on a machine with 16 logical processors. Small runs are quick but noisy, and can fail checks by chance: a failing 20-game run does not by itself mean something is broken.

The checks are listed below. Zone focus uses the zone games and the others use the mixed games. Games that reach the 200-round limit count only towards timeouts.

| Check | Passes when |
|---|---|
| style share | Each style's win rate per seat, as a share of the three rates added together, is from 0.25 to 0.42. |
| building usage | Each building is used in at least 0.10 of the games where it is available. |
| building share | No building is more than 0.20 of all buildings placed. |
| zone focus | A rival focusing on one zone wins at most 0.40 of games. |
| halfway leader wins | The player with the highest net worth halfway through wins at most 0.70 of games. |
| timeouts | Under 0.02 of the mixed games reach the 200-round limit. |

A check with no data shows `n/a` and fails. The exit code is 0 when every check passes, 1 when any check fails, and 2 on an error or a bad argument.

Latest results: [balance report, 22 December 2026](docs/balance/2026-12-22-balance-report.md).

## Project layout

- `src/engine/`: the game rules, with no graphics.
  - `types.ts`: the game state, actions and phases.
  - `game.ts`: new game, legal actions, `applyAction`, turns and winning.
  - `setup.ts`: game options and setup codes.
  - `rng.ts`: the seeded random number generator.
  - `board.ts`: the board layout, movement and board generation.
  - `rent.ts`: rent, passing fees, income and building costs.
  - `property.ts`: buying, auctions, building, selling and mortgages.
  - `trade.ts`: trade offers between players.
  - `payments.ts`: the queue of money owed.
  - `worth.ts`: net worth and how much cash a player can raise.
  - `log.ts`: the game log.
  - `money.ts`: how amounts are written, in the log and on the screens.
  - `query.ts`: what the screens ask about a game.
  - `refusals.ts`: why an action is refused, in words for the player.
  - `tuning.ts`: money amounts, limits and other balance numbers.
  - `buildings.ts`: the buildings and their numbers.
  - `events.ts`: the city events.
  - `names.ts`: names of districts, stations and players.
  - `testing.ts`: board and state builders for tests.
- `src/ai/`: the computer rivals.
  - `view.ts`: the part of the state a player is allowed to see.
  - `decide.ts`: chooses a rival's next action.
  - `value.ts`: scores how good a position is.
  - `trade.ts`: finds and answers trade offers.
  - `styles.ts`: the weights that make the three styles differ.
- `src/sim/`: the balance simulator.
  - `cli.ts`: the `npm run sim` command.
  - `plan.ts`: reads the flags and sets up each game's seed and seats.
  - `worker.ts`: child process that plays games.
  - `play.ts`: plays one game and records it.
  - `metrics.ts`: the summary figures and checks.
- `src/ui/`: the browser screens, in progress.
  - `main.tsx` and `app.tsx`: start the page and choose the screen.
  - `screens/`: the start, game and result screens.
  - `panels/`: the race, the recent moves, each decision, the space details and the list of your spaces.
  - `board/`: the tilted board.
  - `session.ts`: the game in progress, with the rivals' moves.
  - `storage.ts`: the saved game.
  - `seed.ts`: picks the seed of a new game.
  - `theme.ts` and `styles.css`: colours, names and page styles.
- `scripts/build.mjs`: builds the single page.
- `tests/`: tests, in the same `engine`, `ai`, `sim` and `ui` folders. `tests/browser/` drives the built page.

## Design documents

- [Design spec](docs/superpowers/specs/2026-12-16-property-tycoon-design.md)
- [Plan 1: rules engine, rivals and balance simulator](docs/superpowers/plans/2026-12-21-engine-rivals-sim.md)
- [Plan 2: browser screens](docs/superpowers/plans/2026-12-22-browser-screens.md)
- [Balance report](docs/balance/2026-12-22-balance-report.md)
