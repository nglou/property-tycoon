# Property Tycoon Plan 1: Rules Engine, Rivals and Balance Simulator

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The complete game rules and the three computer rivals, running with no graphics, plus a simulator that plays thousands of rival-only games and passes the spec's balance checks.

**Architecture:** A pure rules engine. `applyAction(state, actor, action)` returns a new plain-JSON `GameState` and never mutates its input. Rivals sit outside the engine. They see only `viewFor(state, seat)`, score candidate actions by applying them to that view, and differ only in their weights. The simulator drives games by asking the rival for each pending decision. Plan 2 (the Skyline screens, written after this plan) will drive the same engine, with the human answering instead.

**Tech Stack:** TypeScript 5 (strict), Node 18.20 (installed), Vitest 2 for tests, tsx to run the simulator. No runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-16-property-tycoon-design.md`

**Status (22 Dec 2026):** Complete. All 15 tasks and the final review are done, and the work was merged to `main` as one commit. The balance numbers are tuned and pass every check (see `docs/balance/`). Plan 2 continues in `2026-12-22-browser-screens.md`.

## Global Constraints

- Node 18 is installed, so pin `typescript@^5.6`, `vitest@^2.1` and `tsx@^4.19`. Vite 7 and Vitest 4 need Node 20 and must not be used.
- `src/engine` and `src/ai` use no DOM APIs and no Node APIs. Only `src/sim/cli.ts` and `src/sim/worker.ts` may import Node modules.
- All randomness goes through `src/engine/rng.ts`. `Math.random` must not appear anywhere under `src/`.
- `GameState` is plain JSON: `JSON.parse(JSON.stringify(s))` deep-equals `s`. It holds no classes, Maps, Sets or functions.
- Engine functions never mutate their inputs. `applyAction` takes one `structuredClone` and the handlers mutate that draft.
- Money is whole dollars. Rent, building costs and fees are rounded with `Math.round`. Mortgage values are rounded down. Unmortgage costs are rounded up.
- Every number that balancing may change lives in `src/engine/tuning.ts`, `src/engine/buildings.ts` or `src/engine/events.ts`, and nowhere else.
- Use original names and wording only. Nothing may come from Monopoly's branding: no "Monopoly", "Chance", "Community Chest", "Jail", "Free Parking", "Boardwalk", "Park Place", "Mayfair" or the like. The spec's own word "GO" is kept.
- Rivals receive nothing but `viewFor(state, seat)`. They get no dice state, no other player's sealed bid and no bonuses (spec: "no hidden money, dice knowledge or bonuses").
- Player-facing seat names are `You`, `The Hoarder`, `The Builder` and `The Trader`. A duplicate style in the simulator gets a suffix: `The Hoarder 2`.

## Review Focus

1. **A roll that crosses a whole split.** For example, a 12 from space 5. The side choice must still be offered, and food courts on the chosen side must still charge as the player passes them. The test is in Task 5.
2. **Several payments in one move that together exceed what the player owns.** A food-court fee and then rent on landing. Payments settle in order; bankruptcy hands everything to the creditor of the payment that failed and drops the rest. The test is in Task 7.
3. **A player short of cash who sells a lot to a rival in the middle of a debt.** The trade happens, the debt then settles, and the turn carries on to where it was going. The test is in Task 8.
4. **Auction edge cases.** Everyone passes, so the lot stays unowned. A bid above cash is rejected. A tie goes to whoever comes first in bidding order, which starts with the player who declined. The test is in Task 6.
5. **Building subsidy and selling back.** A building bought during Building subsidy sells back for half of its full cost, so it can't be built and sold at a profit. The test is in Task 6.

## Decisions this plan makes (the spec leaves them to the builder)

- **Auctions are sealed bid.** Every player still in the game bids once, in turn order starting with the player who declined. The highest bid wins and pays its own bid. The minimum bid is $10, a bid of 0 means pass, and a tie goes to the earlier bidder. This keeps auctions to one decision each, in line with the "waiting" anti-goal.
- **Affordable payments settle automatically.** The `pay` phase only appears when the player is short of cash.
- **Only the current player ever owes money.** Rent, food-court fees and debts all fall on the player whose turn it is.
- **Neighbour modifiers apply to empty lots too.** This covers the station +20%, Park +15% and Factory −15%. The building factor for an empty lot is 1, or 2 when its owner holds the whole district.
- **The Skyscraper ignores positive bonuses from neighbouring buildings** (Parks). It still gets the station bonus and still suffers Factory penalties.
- **Station rent counts every station the owner holds, mortgaged ones included.** A mortgaged station itself charges nothing.
- **Industrial events change both industrial rent and income.** Factory strike makes both 0. Industrial boom doubles income.
- **"Per lap" for offer limits uses the proposer's own lap counter.** A rival may make one offer to each other player per lap. The human has no limit.
- **"Near the target" means net worth of at least 80% of the target.**
- **A city event lasts through `round + 5`.** It is cleared at the start of the first round after that.

## File Structure

```
package.json, tsconfig.json, .gitignore (exists)
src/engine/
  rng.ts        seeded RNG with JSON state
  setup.ts      GameSetup, setup codes
  types.ts      every shared type
  tuning.ts     money and rule numbers
  buildings.ts  the 16 buildings: data and effect descriptors
  events.ts     the 10 city events
  names.ts      district and station names
  board.ts      topology, neighbours, walking, board generation
  rent.ts       rent with breakdown, income, building costs
  worth.ts      net worth, liquidation value
  game.ts       newGame, actorOf, isLegal, applyAction, turn flow, movement
  property.ts   buy, auction, build, sell, mortgage handlers
  payments.ts   payment queue, debt, bankruptcy, win checks
  trade.ts      offer validation and transfer
  testing.ts    test helpers (not used by game code)
src/ai/
  view.ts       viewFor: what a rival may see
  styles.ts     weights per style, neutral weights, zone-focus variant
  value.ts      shared valuation: score of a position
  decide.ts     decide(view, seat, weights) -> Action for every phase
  trade.ts      evaluateOffer, findOffer
src/sim/
  play.ts       playGame: one AI-only game -> GameRecord
  metrics.ts    summarize records, balance checks
  plan.ts       command arguments; seeds and seats for every game
  worker.ts     child process that plays games for cli.ts
  cli.ts        npm run sim: plays games in parallel, prints the checks
tests/ mirrors src/
docs/balance/   simulator reports (Task 14)
```

---

### Task 1: Project scaffold, seeded RNG and setup codes

**Files:**
- Create: `package.json`, `tsconfig.json`, `src/engine/rng.ts`, `src/engine/setup.ts`
- Test: `tests/engine/rng.test.ts`, `tests/engine/setup.test.ts`

**Interfaces:**
- Produces:
  - `interface RngState { s: number }`
  - `createRng(seed: number): RngState`
  - `random(r: RngState): number`, which returns a value in [0, 1) and advances `r.s`
  - `randInt(r: RngState, lo: number, hi: number): number`, inclusive of both ends
  - `pick<T>(r: RngState, arr: readonly T[]): T`
  - `shuffle<T>(r: RngState, arr: readonly T[]): T[]`, which returns a new array
  - `type GameLength = 'short' | 'medium' | 'long'`
  - `interface GameSetup { seed: number; rivals: 1 | 2 | 3; length: GameLength }`
  - `encodeSetup(s: GameSetup): string`
  - `decodeSetup(code: string): GameSetup | null`

- [x] **Step 1: Scaffold the project.** `package.json` uses `"type": "module"` and these scripts: `"test": "vitest run"`, `"typecheck": "tsc --noEmit"`, `"sim": "tsx src/sim/cli.ts"`. The devDependencies are `typescript@^5.6`, `vitest@^2.1`, `tsx@^4.19` and `@types/node@^18`. In `tsconfig.json`, set `strict`, `noUncheckedIndexedAccess`, target `ES2022`, module `ESNext`, moduleResolution `Bundler`, `include: ["src", "tests"]`. Run `npm install`.

- [x] **Step 2: Write the failing tests**

```ts
// tests/engine/rng.test.ts
import { describe, it, expect } from 'vitest';
import { createRng, random, randInt, shuffle } from '../../src/engine/rng';

describe('rng', () => {
  it('same seed gives the same sequence', () => {
    const a = createRng(42), b = createRng(42);
    const xs = Array.from({ length: 5 }, () => random(a));
    expect(Array.from({ length: 5 }, () => random(b))).toEqual(xs);
  });
  it('different seeds differ', () => {
    expect(random(createRng(1))).not.toEqual(random(createRng(2)));
  });
  it('randInt stays in range and hits every value', () => {
    const r = createRng(7); const seen = new Set<number>();
    for (let i = 0; i < 10000; i++) { const v = randInt(r, 1, 6); expect(v).toBeGreaterThanOrEqual(1); expect(v).toBeLessThanOrEqual(6); seen.add(v); }
    expect(seen.size).toBe(6);
  });
  it('shuffle returns a permutation and leaves its input alone', () => {
    const input = [1, 2, 3, 4, 5]; const out = shuffle(createRng(3), input);
    expect([...out].sort()).toEqual(input); expect(input).toEqual([1, 2, 3, 4, 5]);
  });
  it('state survives JSON', () => {
    const r = createRng(9); random(r);
    const copy = JSON.parse(JSON.stringify(r));
    expect(random(copy)).toEqual(random(r));
  });
});
```

```ts
// tests/engine/setup.test.ts
import { it, expect } from 'vitest';
import { encodeSetup, decodeSetup } from '../../src/engine/setup';

it('encodes length, rivals and a base-36 seed', () => {
  expect(encodeSetup({ seed: 123456, rivals: 3, length: 'medium' })).toBe('M3-002N9C');
});
it('decodes case-insensitively with spaces around', () => {
  expect(decodeSetup('  m3-002n9c ')).toEqual({ seed: 123456, rivals: 3, length: 'medium' });
});
it('rejects malformed codes', () => {
  for (const bad of ['X3-000001', 'M4-000001', 'M0-000001', 'M3-ZZZZZZZ', 'M3-00001', 'M3-00000!', ''])
    expect(decodeSetup(bad)).toBeNull();
});
it('round-trips S, M and L', () => {
  for (const length of ['short', 'medium', 'long'] as const)
    expect(decodeSetup(encodeSetup({ seed: 36 ** 6 - 1, rivals: 1, length }))).toEqual({ seed: 36 ** 6 - 1, rivals: 1, length });
});
```

- [x] **Step 3: Run the tests and confirm they fail.** Run `npx vitest run tests/engine`. Expected: FAIL with "Failed to resolve import".

- [x] **Step 4: Implement `rng.ts`.** Use mulberry32. `createRng` stores `seed >>> 0`. `random` advances `r.s` and returns `t / 2**32`. `shuffle` is Fisher–Yates on a copy.

- [x] **Step 5: Implement `setup.ts`.** The format is `${S|M|L}${rivals}-${seed in base 36, upper case, padded to 6}`. A valid seed satisfies `0 <= seed < 36**6`. `decodeSetup` trims the code, upper-cases it, matches `/^([SML])([123])-([0-9A-Z]{6})$/` and returns null on any mismatch.

- [x] **Step 6: Run the tests and confirm they pass.** Run `npx vitest run tests/engine && npx tsc --noEmit`. Expected: all PASS, no type errors.

- [x] **Step 7: Commit**

```bash
git add package.json package-lock.json tsconfig.json src tests
git commit -m "feat: project scaffold, seeded RNG and setup codes"
```

---

### Task 2: Shared types, tuning and catalogues

**Files:**
- Create: `src/engine/types.ts`, `src/engine/tuning.ts`, `src/engine/buildings.ts`, `src/engine/events.ts`, `src/engine/names.ts`
- Test: `tests/engine/catalogue.test.ts`

**Interfaces:**
- Consumes: `RngState`, `GameSetup`, `GameLength` (Task 1)
- Produces: everything below, used by every later task.

```ts
// src/engine/types.ts
import type { RngState } from './rng';
import type { GameSetup } from './setup';
export type Zone = 'res' | 'mall' | 'ind' | 'off';
export type Style = 'hoarder' | 'builder' | 'trader';
export type Side = 'A' | 'B';
export type PlayerId = number;                       // seat index
export type SpaceKind = 'go' | 'lot' | 'station' | 'event';
export type BuildingId =
  | 'townhouses' | 'apartments' | 'condo' | 'park'
  | 'cornerShops' | 'shoppingMall' | 'cinema' | 'foodCourt'
  | 'workshop' | 'factory' | 'warehouse' | 'recycling'
  | 'smallOffice' | 'businessPark' | 'skyscraper' | 'hotel';
export type EventId =
  | 'housingBoom' | 'housingGlut' | 'shoppingSeason' | 'storeClosures' | 'industrialBoom'
  | 'factoryStrike' | 'businessExpo' | 'remoteWork' | 'buildingSubsidy' | 'transitFestival';

export interface Space {
  id: number; kind: SpaceKind; name: string;
  zone: Zone | 'mixed' | null;        // null for go, station and event
  districtId: number | null;          // lots only
  price: number;                      // lots and stations, 0 otherwise
  baseRent: number;                   // lots only, 0 otherwise
}
export interface District { id: number; name: string; lotIds: number[] }   // lotIds in lap order
export interface Board {
  spaces: Space[];                    // index === id, 48 entries
  districts: District[];
  splitZones: { 1: Record<Side, Zone>; 2: Record<Side, Zone> };
  available: BuildingId[];            // 12: three per zone
}
export interface Holding { owner: PlayerId | null; mortgaged: boolean; building: BuildingId | null; level: 0 | 1 | 2 | 3 }
export interface PlayerState {
  id: PlayerId; name: string; style: Style | null;  // null = the human
  cash: number; position: number; lap: number; bankrupt: boolean;
  lastOfferLap: Record<number, number>;              // target seat -> proposer's lap of last offer
}
export interface TurnState { dice: [number, number] | null; extraRollUsed: boolean; pendingExtraRoll: boolean; buildsUsed: number }
export interface Payment { from: PlayerId; to: PlayerId | null; amount: number; reason: string }
export interface TradeOffer { from: PlayerId; to: PlayerId; giveCash: number; giveSpaces: number[]; getCash: number; getSpaces: number[] }
export interface ActiveEvent { id: EventId; endsAfterRound: number }
export interface LogEntry { round: number; player: PlayerId | null; text: string }
export type Phase =
  | { kind: 'roll' }
  | { kind: 'chooseSide'; dice: [number, number]; split: 1 | 2; landing: Record<Side, number> }
  | { kind: 'buy'; spaceId: number }
  | { kind: 'auction'; spaceId: number; bidders: PlayerId[]; bids: Record<number, number> }
  | { kind: 'pay'; then: Phase }
  | { kind: 'trade'; offer: TradeOffer; resume: Phase }
  | { kind: 'manage' }
  | { kind: 'over'; winner: PlayerId | null; reason: 'target' | 'lastStanding' | 'humanBankrupt' };
export interface GameState {
  version: 1; setup: GameSetup; board: Board;
  holdings: Holding[];                // index === space id
  players: PlayerState[]; humanSeat: PlayerId | null;
  startingPlayer: PlayerId; current: PlayerId; round: number;   // round starts at 1
  turn: TurnState; phase: Phase; payments: Payment[];
  event: ActiveEvent | null; target: number; rng: RngState;
  forcedDice?: [number, number][];    // test-only queue, consumed before rng
  log: LogEntry[];                    // last TUNING.logLimit entries
}
export type Action =
  | { type: 'roll' } | { type: 'chooseSide'; side: Side }
  | { type: 'buy' } | { type: 'decline' } | { type: 'bid'; amount: number }
  | { type: 'build'; spaceId: number; building: BuildingId } | { type: 'sell'; spaceId: number }
  | { type: 'mortgage'; spaceId: number } | { type: 'unmortgage'; spaceId: number }
  | { type: 'proposeTrade'; offer: TradeOffer } | { type: 'respondTrade'; accept: boolean; reason: string }
  | { type: 'pay' } | { type: 'bankrupt' } | { type: 'endTurn' };
```

Building definitions:

```ts
// src/engine/buildings.ts (types; data below)
export type NeighbourMatch = { zone: Zone } | 'anyBuilding' | 'stationOrMall';
export type Effect =
  | { kind: 'selfPerNeighbour'; pct: number; match: NeighbourMatch } // + pct × own level for each matching neighbour
  | { kind: 'selfPerCity'; pct: number; zone: Zone }                  // + pct × own level for each counting building of zone in the city
  | { kind: 'neighbourRent'; pct: number; target: 'all' | 'nonIndustrial' } // adds pct × own level to each neighbouring lot (negative = penalty)
  | { kind: 'cancelFactoryPenalty' }                                  // neighbours of this building ignore factory penalties
  | { kind: 'ignoreBuildingBonuses' }                                 // this lot ignores positive neighbourRent from buildings
  | { kind: 'incomePerCity'; amount: number; zone: Zone }             // + amount × own level per counting building of zone, per turn
  | { kind: 'passingFee'; amount: number };                           // amount × level from each other player passing without stopping
export interface BuildingDef {
  id: BuildingId; zone: Zone; name: string; description: string;
  costMult: number;                       // cost per level = round(lot price × costMult)
  rentFactor: [number, number, number];   // levels 1..3
  income: number;                         // $ per level per turn
  countsAsZone: boolean;                  // false only for park
  effects: Effect[];
}
export const BUILDINGS: Record<BuildingId, BuildingDef>;
export const BUILDINGS_BY_ZONE: Record<Zone, BuildingId[]>;
```

Starting values. These are the numbers to tune in Task 14. Percentages are written as fractions.

| id | zone | costMult | rentFactor | income | effects |
|---|---|---|---|---|---|
| townhouses | res | 0.5 | 4,10,20 | 0 | none |
| apartments | res | 0.5 | 3,8,16 | 0 | selfPerNeighbour 0.10 {zone:'res'} |
| condo | res | 0.8 | 6,15,30 | 0 | none |
| park | res | 0.4 | 0,0,0 | 0 | neighbourRent +0.15 'all'; countsAsZone false |
| cornerShops | mall | 0.5 | 4,10,20 | 0 | selfPerNeighbour 0.10 {zone:'res'} |
| shoppingMall | mall | 0.8 | 5,13,26 | 0 | selfPerNeighbour 0.10 'anyBuilding' |
| cinema | mall | 0.8 | 4,10,20 | 0 | selfPerCity 0.02 'res' |
| foodCourt | mall | 0.5 | 2,5,10 | 0 | passingFee 10 |
| workshop | ind | 0.5 | 1,3,6 | 5 | none |
| factory | ind | 0.8 | 1,3,6 | 12 | neighbourRent −0.15 'nonIndustrial' |
| warehouse | ind | 0.7 | 1,3,6 | 3 | incomePerCity 1 'mall' |
| recycling | ind | 0.4 | 1,3,6 | 3 | cancelFactoryPenalty |
| smallOffice | off | 0.5 | 4,10,20 | 0 | none |
| businessPark | off | 0.7 | 4,10,20 | 0 | selfPerNeighbour 0.10 {zone:'off'} |
| skyscraper | off | 1.0 | 7,18,36 | 0 | ignoreBuildingBonuses |
| hotel | off | 0.8 | 4,10,20 | 0 | selfPerNeighbour 0.15 'stationOrMall' |

The `description` strings are the spec's "What it does" wording, for example `"Modest rent, +10% for each neighbouring residential building."`.

```ts
// src/engine/tuning.ts
export const TUNING = {
  startCash: 1500, goReward: 200,
  targets: { short: 7000, medium: 10000, long: 14000 },
  stationPrice: 200, stationRent: [25, 50, 100, 200], stationNeighbourPct: 0.2,
  baseRentRate: 0.10,                      // base rent = round(price × rate)
  priceTiers: { res: [80, 120, 160], ind: [80, 120, 160], mall: [200, 260, 320], off: [220, 280, 340], road1: [100, 140], road2: [160, 220] },
  priceJitterSteps: 2,                     // price = tier + randInt(-2, 2) × 10
  mortgageRate: 0.5, unmortgageInterestPct: 10, sellBackRate: 0.5,   // whole percent, so unmortgage cost is exact
  eventRounds: 5, buildsPerTurn: 1, auctionMinBid: 10,
  nearTargetShare: 0.8, logLimit: 50,
} as const;
```

```ts
// src/engine/events.ts
export interface EventDef {
  id: EventId; name: string; text: string;
  rentMult?: Partial<Record<Zone | 'station', number>>;
  incomeMult?: number;          // industrial income
  buildCostMult?: number;
}
export const EVENTS: EventDef[];   // exactly these 10:
// housingBoom res×2 · housingGlut res×0.5 · shoppingSeason mall×1.5 · storeClosures mall×0.5
// industrialBoom incomeMult 2 · factoryStrike rentMult ind 0 + incomeMult 0
// businessExpo off×1.5 · remoteWork off×0.5 · buildingSubsidy buildCostMult 0.75 · transitFestival station×2
```

`names.ts` exports `DISTRICT_NAMES: Record<Zone | 'mixed', string[]>`, with these six per key:
- res: Willow Close, Maple Row, Birch Lane, Rowan Gardens, Hazel Court, Linden Walk
- mall: Market Square, Arcade Row, Bazaar Street, Galleria Way, The Promenade, Exchange Place
- ind: Foundry Road, Dockside, Mill Lane, Ironworks Way, Canal Yard, Kiln Street
- off: Tower Plaza, Commerce Street, Capitol Avenue, Meridian Square, Summit Row, Charter Lane
- mixed: Old Town, Riverside, Station Quarter, High Street, Harbour Front, Clock Lane

It also exports `STATION_NAMES = ['North Station', 'East Station', 'South Station', 'West Station']` and `EVENT_SPACE_NAME = 'City Hall'`.

- [x] **Step 1: Write the failing test**

```ts
// tests/engine/catalogue.test.ts
import { it, expect } from 'vitest';
import { BUILDINGS, BUILDINGS_BY_ZONE } from '../../src/engine/buildings';
import { EVENTS } from '../../src/engine/events';
import { DISTRICT_NAMES } from '../../src/engine/names';

it('has 16 buildings, four per zone', () => {
  expect(Object.keys(BUILDINGS)).toHaveLength(16);
  for (const z of ['res', 'mall', 'ind', 'off'] as const) {
    expect(BUILDINGS_BY_ZONE[z]).toHaveLength(4);
    for (const id of BUILDINGS_BY_ZONE[z]) expect(BUILDINGS[id].zone).toBe(z);
  }
});
it('only the park does not count as its zone', () => {
  expect(Object.values(BUILDINGS).filter(b => !b.countsAsZone).map(b => b.id)).toEqual(['park']);
});
it('has 10 events and each zone has one that helps and one that hurts', () => {
  expect(EVENTS).toHaveLength(10);
  for (const z of ['res', 'mall', 'ind', 'off'] as const) {
    const effect = (e: (typeof EVENTS)[number]) => (e.rentMult?.[z] ?? 1) * (z === 'ind' ? e.incomeMult ?? 1 : 1);
    expect(EVENTS.filter(e => effect(e) > 1)).toHaveLength(1);
    expect(EVENTS.filter(e => effect(e) < 1)).toHaveLength(1);
  }
});
it('has enough distinct district names', () => {
  for (const names of Object.values(DISTRICT_NAMES)) expect(new Set(names).size).toBe(6);
});
```

- [x] **Step 2: Run the test and confirm it fails.** Run `npx vitest run tests/engine/catalogue.test.ts`. Expected: FAIL, import not resolved.
- [x] **Step 3: Create the five files** with the types and values above.
- [x] **Step 4: Run the tests and confirm they pass.** Run `npx vitest run && npx tsc --noEmit`. Expected: PASS.
- [x] **Step 5: Commit** with `git add src tests && git commit -m "feat: shared types, tuning, building and event catalogues"`.

---

### Task 3: Board topology and generation

**Files:**
- Create: `src/engine/board.ts`
- Test: `tests/engine/board.test.ts`

**Interfaces:**
- Consumes: `RngState`, `randInt`, `shuffle`, `pick` (Task 1); the types, `TUNING`, `BUILDINGS_BY_ZONE` and names (Task 2)
- Produces:
  - `LAP_STEPS = 32`
  - `segmentOf(id: number): { segment: 'road1' | 'split1' | 'road2' | 'split2'; side: Side | null; pos: number }`
  - `neighbours(id: number): number[]`, sorted ascending; depends only on topology
  - `splitEntered(from: number, steps: number): 1 | 2 | null`
  - `walk(from: number, steps: number, side: Side | null): number[]`, listing the ids stepped onto with the landing space last. It uses `side` for any split it enters and throws `Error('side required')` if it enters a split with `side === null`.
  - `generateBoard(rng: RngState): Board`

The layout is fixed and shared by every game:
- Road 1: ids 0–7, with 0 = GO.
- Split 1: side A ids 8–15, side B ids 16–23.
- Road 2: ids 24–31.
- Split 2: side A ids 32–39, side B ids 40–47.
- After split 2 the road returns to 0.

The position `pos` on a split side runs 0–7. Space `8+p` is across from `16+p`, and `32+p` is across from `40+p`.

Neighbours follow the spec:
- the spaces before and after on the path;
- the space across on a split;
- at a split point, 7 ↔ 8 and 7 ↔ 16, and 31 ↔ 32 and 31 ↔ 40;
- at a rejoin, 15 ↔ 24 and 23 ↔ 24, and 39 ↔ 0 and 47 ↔ 0.

`generateBoard` does the following:
1. **Split zones.** Pair each cheap zone (res, ind) with an expensive zone (mall, off), at random. Assign the pairs to split 1 and split 2 at random, and randomise which side each zone takes.
2. **Road contents.** Shuffle slots 1–7 to hold `[event, station, station, lot, lot, lot, lot]`, and slots 24–31 to hold `[event, station, station, lot×5]`.
3. **Districts.** Each split side has sizes 3, 3 and 2; road 1 has 2 and 2; road 2 has 3 and 2. Each district takes consecutive lots in lap order, skipping stations and events. Each segment's price tiers are shuffled and assigned one per district. A lot's price is `tier + randInt(-2, 2) × 10`, and its `baseRent` is `round(price × 0.10)`.
4. **Names.** District names are drawn from the zone's list (`mixed` for roads) without repeats. A lot is named `"<district> <n>"`, where n counts from 1 within its district. Stations take `STATION_NAMES` in id order, event spaces are called `City Hall`, and space 0 is `GO`.
5. **Available buildings.** For each zone, shuffle its 4 buildings and keep the first 3.

- [x] **Step 1: Write the failing tests**

```ts
// tests/engine/board.test.ts
import { describe, it, expect } from 'vitest';
import { neighbours, walk, splitEntered, generateBoard } from '../../src/engine/board';
import { createRng } from '../../src/engine/rng';

describe('topology', () => {
  it.each([
    [9, [8, 10, 17]], [8, [7, 9, 16]], [7, [6, 8, 16]], [16, [7, 8, 17]], [15, [14, 23, 24]],
    [24, [15, 23, 25]], [31, [30, 32, 40]], [39, [0, 38, 47]], [0, [1, 39, 47]],
  ])('neighbours(%i)', (id, expected) => expect(neighbours(id)).toEqual(expected));
  it('neighbours are symmetric', () => {
    for (let a = 0; a < 48; a++) for (const b of neighbours(a)) expect(neighbours(b)).toContain(a);
  });
  it('a lap is 32 steps on either side', () => {
    expect(walk(0, 32, 'A')).toHaveLength(32); expect(walk(0, 32, 'A').at(-1)).toBe(0);
    expect(walk(0, 32, 'B')).toEqual([1,2,3,4,5,6,7,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,40,41,42,43,44,45,46,47,0]);
  });
  it('detects entering a split only when the roll reaches it', () => {
    expect(splitEntered(5, 2)).toBeNull(); expect(splitEntered(5, 3)).toBe(1);
    expect(splitEntered(9, 4)).toBeNull(); expect(splitEntered(29, 3)).toBe(2);
    expect(splitEntered(15, 9)).toBe(2);
  });
  it('walks through a whole split and out the other end', () => {
    expect(walk(5, 12, 'B')).toEqual([6, 7, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25]);
  });
  it('continues on its own side and rejoins', () => {
    expect(walk(12, 5, null)).toEqual([13, 14, 15, 24, 25]);
    expect(walk(20, 5, null)).toEqual([21, 22, 23, 24, 25]);
    expect(walk(44, 5, null)).toEqual([45, 46, 47, 0, 1]);
  });
  it('requires a side when entering a split', () => expect(() => walk(5, 3, null)).toThrow('side required'));
});

describe('generateBoard', () => {
  const b = generateBoard(createRng(42));
  it('has the right counts', () => {
    expect(b.spaces).toHaveLength(48); b.spaces.forEach((s, i) => expect(s.id).toBe(i));
    const count = (k: string) => b.spaces.filter(s => s.kind === k).length;
    expect([count('go'), count('lot'), count('station'), count('event')]).toEqual([1, 41, 4, 2]);
    expect(b.spaces[0]!.kind).toBe('go');
    expect(b.spaces.slice(1, 8).filter(s => s.kind === 'station')).toHaveLength(2);
    expect(b.spaces.slice(24, 32).filter(s => s.kind === 'event')).toHaveLength(1);
  });
  it('pairs a cheap and an expensive zone on each split, using all four zones', () => {
    for (const k of [1, 2] as const) {
      const zs = Object.values(b.splitZones[k]);
      expect(zs.filter(z => z === 'res' || z === 'ind')).toHaveLength(1);
    }
    expect(new Set([...Object.values(b.splitZones[1]), ...Object.values(b.splitZones[2])]).size).toBe(4);
    for (let p = 0; p < 8; p++) {
      expect(b.spaces[8 + p]!.zone).toBe(b.splitZones[1].A); expect(b.spaces[40 + p]!.zone).toBe(b.splitZones[2].B);
    }
    expect(b.spaces.slice(1, 8).filter(s => s.kind === 'lot').every(s => s.zone === 'mixed')).toBe(true);
  });
  it('makes 16 districts with the agreed sizes, consecutive in lap order', () => {
    expect(b.districts).toHaveLength(16);
    const sizesIn = (lo: number, hi: number) => b.districts.filter(d => d.lotIds[0]! >= lo && d.lotIds[0]! <= hi).map(d => d.lotIds.length).sort();
    expect(sizesIn(1, 7)).toEqual([2, 2]); expect(sizesIn(24, 31)).toEqual([2, 3]);
    for (const [lo, hi] of [[8, 15], [16, 23], [32, 39], [40, 47]]) expect(sizesIn(lo!, hi!)).toEqual([2, 3, 3]);
    const lotOrder = b.spaces.filter(s => s.kind === 'lot').map(s => s.id);
    for (const d of b.districts) {
      const i = lotOrder.indexOf(d.lotIds[0]!); expect(lotOrder.slice(i, i + d.lotIds.length)).toEqual(d.lotIds);
    }
  });
  it('prices lots from their tiers', () => {
    for (const s of b.spaces.filter(s => s.kind === 'lot')) expect(s.baseRent).toBe(Math.round(s.price * 0.1));
    for (const id of [8, 16, 32, 40]) { const s = b.spaces[id]!; expect(s.price).toBeGreaterThanOrEqual(60); expect(s.price).toBeLessThanOrEqual(360); }
    expect(b.spaces.filter(s => s.kind === 'station').every(s => s.price === 200)).toBe(true);
  });
  it('offers three buildings per zone', () => {
    expect(b.available).toHaveLength(12);
  });
  it('is deterministic and varies by seed', () => {
    expect(generateBoard(createRng(42))).toEqual(b);
    const pairings = new Set(Array.from({ length: 50 }, (_, i) => JSON.stringify(generateBoard(createRng(i)).splitZones)));
    expect(pairings.size).toBeGreaterThan(4);
  });
});
```

- [x] **Step 2: Run the tests and confirm they fail.** Run `npx vitest run tests/engine/board.test.ts`. Expected: FAIL, import not resolved.
- [x] **Step 3: Implement `board.ts`** with the interfaces and rules above.
- [x] **Step 4: Run the tests and confirm they pass.** Run `npx vitest run && npx tsc --noEmit`. Expected: PASS.
- [x] **Step 5: Commit** with `git commit -am "feat: board topology, walking and random generation"`, after `git add src tests`.

---

### Task 4: Rent, income, building cost and net worth

**Files:**
- Create: `src/engine/rent.ts`, `src/engine/worth.ts`, `src/engine/testing.ts` (first part)
- Test: `tests/engine/rent.test.ts`, `tests/engine/worth.test.ts`

**Interfaces:**
- Consumes: Task 2 types and catalogues; `neighbours` (Task 3)
- Produces:
  - `rent.ts`:
    - `interface RentBreakdown { total: number; base: number; factor: number; modifiers: { source: string; pct: number }[]; eventMult: number }`
    - `lotRent(s: GameState, spaceId: number): RentBreakdown`, which ignores ownership and mortgage and is what the screens will show
    - `rentFor(s: GameState, spaceId: number): number`, the amount a visitor pays; 0 if unowned or mortgaged; handles both lots and stations
    - `stationRent(s: GameState, spaceId: number): number`
    - `turnIncome(s: GameState, p: PlayerId): number`
    - `baseBuildingCost(board: Board, spaceId: number, b: BuildingId): number`
    - `buildingCost(s: GameState, spaceId: number, b: BuildingId): number`, which includes any event discount
    - `districtOwner(s: GameState, districtId: number): PlayerId | null`
    - `cityBuildingCount(s: GameState, zone: Zone): number`, counting only buildings with `countsAsZone`
  - `worth.ts`:
    - `netWorth(s: GameState, p: PlayerId): number`
    - `liquidationValue(s: GameState, p: PlayerId): number`, the cash obtainable by selling every level and then mortgaging every space
  - `testing.ts`:
    - `testBoard(): Board`
    - `testState(players?: 2 | 3 | 4): GameState`. Seat 0 is the human; seats 1–3 are hoarder, builder and trader. Everyone has $1,500 and stands on 0. Current, starting player and `humanSeat` are all 0; `round` is 1; the phase is `roll`; the target is 10,000; the seed is 1.
    - `give(s: GameState, p: PlayerId, spaceId: number, building?: BuildingId, level?: 1 | 2 | 3): void`, which mutates and ignores the build rules
    - `setEvent(s: GameState, id: EventId | null): void`

The rent formula comes from the spec:

`total = round(base × factor × max(0, 1 + Σpct) × eventMult)`

- `factor` is the building's `rentFactor[level-1]`. For an empty lot it is 1, or 2 when its owner holds the whole district.
- `Σpct` is the sum of:
  - the lot's own `selfPerNeighbour` and `selfPerCity` effects. A neighbour matches `{ zone }` only if its building has `countsAsZone`, so a Park is never residential. `'anyBuilding'` counts any building, Parks included. `'stationOrMall'` counts station spaces and mall buildings;
  - +0.20 for each neighbouring station;
  - `neighbourRent` from each neighbouring building, times that building's level. Positive values are skipped when this lot's building has `ignoreBuildingBonuses`. A `nonIndustrial` penalty is skipped when this lot's zone is `ind`, or when any of this lot's neighbours has `cancelFactoryPenalty`.
- The lot's zone is its building's zone. For an empty lot it is the space's zone, and `mixed` has none.
- `eventMult` is `event.rentMult[zone] ?? 1`.

Station rent is `stationRent[n-1]`, where n counts every station the owner holds, times any event `rentMult.station`.

Income per industrial building is `(income + incomePerCity amount × cityBuildingCount(zone)) × level × (event incomeMult ?? 1)`. An industrial lot's rent is also multiplied by `rentMult.ind`.

`testBoard()` is fixed. Every lot costs 100 (base rent 10), stations cost 200, and all 16 buildings are available.
- Road 1: 0 GO, 1 lot, 2 station, 3 lot, 4 event, 5 station, 6 lot, 7 lot. Districts are [1, 3] and [6, 7].
- Split 1: A = res (8–15), B = mall (16–23).
- Road 2: 24 lot, 25 station, 26 lot, 27 lot, 28 event, 29 station, 30 lot, 31 lot. Districts are [24, 26, 27] and [30, 31].
- Split 2: A = ind (32–39), B = off (40–47).
- Each split side's districts are [p0, p1, p2], [p3, p4, p5] and [p6, p7].
- Names follow `"<district> <n>"`, using the first names in each list.

- [x] **Step 1: Write the failing tests.** Each test builds `const s = testState()`, sets things up with `give`, and checks `rentFor(s, id)` against the expected value.

```ts
// tests/engine/rent.test.ts (cases; each row is its own `it`)
// setup → expected
// give(1,9) → rentFor(9) = 10                                    unbuilt base
// give(1,8); give(1,9); give(1,10) → rentFor(9) = 20              whole district doubles unbuilt
// give(1,9,'townhouses',1) → 40
// give(1,9,'apartments',2); give(2,8,'townhouses',1); give(2,10,'condo',1); give(2,17,'cornerShops',1) → 112   (80 × 1.4)
// give(1,9,'townhouses',1); give(2,10,'park',1) → 46
// give(1,6,'townhouses',1); give(2,7,'park',1) → 54               station +20% and park +15% ADD (not 55)
// give(1,40,'smallOffice',1); give(2,31,'factory',1) → 34
//   … plus give(2,32,'recycling',1) → 40                          recycling cancels the penalty
// give(1,40,'skyscraper',1); give(2,31,'park',1) → 70             skyscraper ignores the park
// give(1,40,'smallOffice',1); give(2,31,'park',1) → 46
// give(1,40,'skyscraper',2); give(2,31,'factory',1) → 153         but takes the factory penalty
// give(1,3,'hotel',1) → 54                                        station: +0.15 hotel, +0.20 general
// give(1,17,'cornerShops',1); give(2,9,'apartments',1) → 44
// give(1,17,'cornerShops',1); give(2,9,'park',1) → 46             park is not residential, only its +15%
// give(1,17,'shoppingMall',1); give(2,16,'cinema',1); give(2,9,'apartments',1) → 60
// give(1,16,'cinema',1); give(2,8,'townhouses',1); give(2,9,'apartments',1); give(2,11,'townhouses',1); give(2,10,'park',1) → 42
// give(1,2); give(1,5) → rentFor(2) = 50; then s.holdings[5].mortgaged = true → rentFor(5) = 0, rentFor(2) = 50
// give(1,9); s.holdings[9].mortgaged = true → 0;  rentFor(13) on unowned = 0
// setEvent(s,'housingBoom'); give(1,9,'townhouses',1) → 80
// setEvent(s,'remoteWork'); give(1,40,'smallOffice',1) → 20
// setEvent(s,'transitFestival'); give(1,2); give(1,5) → rentFor(2) = 100
// setEvent(s,'factoryStrike'); give(1,33,'workshop',1) → rentFor(33) = 0 and turnIncome(s,1) = 0
it('sums industrial income', () => {
  const s = testState();
  give(s, 1, 33, 'workshop', 1); give(s, 1, 34, 'factory', 2); give(s, 1, 35, 'warehouse', 2); give(s, 1, 36, 'recycling', 1);
  give(s, 2, 16, 'cornerShops', 1); give(s, 2, 17, 'cornerShops', 1); give(s, 2, 18, 'cornerShops', 1);
  expect(turnIncome(s, 1)).toBe(5 + 24 + 12 + 3);
  setEvent(s, 'industrialBoom'); expect(turnIncome(s, 1)).toBe(88);
});
it('prices buildings from the lot price, with event discounts', () => {
  const s = testState();
  expect(buildingCost(s, 9, 'townhouses')).toBe(50); expect(buildingCost(s, 40, 'skyscraper')).toBe(100);
  setEvent(s, 'buildingSubsidy'); expect(buildingCost(s, 33, 'factory')).toBe(60);
  expect(baseBuildingCost(s.board, 33, 'factory')).toBe(80);
});
it('explains its sum', () => {
  const s = testState(); give(s, 1, 6, 'townhouses', 1); give(s, 2, 7, 'park', 1);
  const r = lotRent(s, 6);
  expect(r).toMatchObject({ total: 54, base: 10, factor: 4, eventMult: 1 });
  expect(r.modifiers.map(m => m.pct).sort()).toEqual([0.15, 0.2]);
});
```

```ts
// tests/engine/worth.test.ts
it('counts cash, list prices (half if mortgaged) and full building cost', () => {
  const s = testState(); s.players[1]!.cash = 1000;
  give(s, 1, 9, 'townhouses', 2); give(s, 1, 2); s.holdings[2]!.mortgaged = true;
  expect(netWorth(s, 1)).toBe(1000 + 100 + 100 + 100);
});
it('liquidation sells every level, then mortgages', () => {
  const s = testState(); give(s, 1, 9, 'townhouses', 2); give(s, 1, 2);
  expect(liquidationValue(s, 1)).toBe(25 * 2 + 50 + 100);
});
```

- [x] **Step 2: Run the tests and confirm they fail.** Run `npx vitest run tests/engine/rent.test.ts tests/engine/worth.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement `testing.ts`, `rent.ts` and `worth.ts`** with the formulas above.
- [x] **Step 4: Run the tests and confirm they pass.** Run `npx vitest run && npx tsc --noEmit`. Expected: PASS.
- [x] **Step 5: Commit** with `git add src tests && git commit -m "feat: rent, income, building cost and net worth"`.

---

### Task 5: New game, turn flow and movement

**Files:**
- Create: `src/engine/game.ts`, `src/engine/payments.ts` (first part)
- Modify: `src/engine/testing.ts`, adding `forceDice` and `place`
- Test: `tests/engine/turn.test.ts`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces:
  - `game.ts`:
    - `newGame(setup: GameSetup, opts?: { seats?: Style[] }): GameState`
    - `actorOf(s: GameState): PlayerId | null`, which is null when the game is over
    - `isLegal(s: GameState, actor: PlayerId, a: Action): string | null`, returning null if legal and a reason otherwise
    - `applyAction(s: GameState, actor: PlayerId, a: Action): GameState`, which throws `IllegalAction` (an Error subclass whose message is the reason)
    - `afterLanding(d: GameState): void`, which sets the phase to `roll` (with `extraRollUsed = true`) when an extra roll is pending, and to `manage` otherwise
    - `nextTurn(d: GameState): void`
  - `payments.ts`:
    - `queuePayment(d: GameState, p: Payment): void`
    - `settlePayments(d: GameState, then: Phase): void`. It pays the queued payments in order while the payer can afford them, then sets `d.phase = then`. When the payer is short, it sets `d.phase = { kind: 'pay', then }`.
  - `testing.ts`:
    - `forceDice(s: GameState, ...rolls: [number, number][]): void`
    - `place(s: GameState, p: PlayerId, spaceId: number): void`

These rules are pinned:
- **`newGame` without `seats`.** Seat 0 is the human ("You", style null), plus `setup.rivals` rivals. With three rivals, the styles are a shuffle of all three; with fewer, they are a random sample of distinct styles. Seats are in that order.
- **`newGame` with `seats`.** Every seat is a rival with the given style, `humanSeat` is null, and duplicate styles get name suffixes.
- **Setup randomness.** The RNG is `createRng(setup.seed)`, then `generateBoard`, then the styles, then `startingPlayer = randInt(0, n-1)`. The target is `TUNING.targets[length]` and everyone has $1,500.
- **`roll`** is legal in phase `roll` for the current player. The dice come from `forcedDice` if it is non-empty, and from `randInt(rng, 1, 6)` twice otherwise. If `splitEntered` is non-null, the phase becomes `chooseSide` with both landing spaces; otherwise the player moves.
- **`chooseSide`** moves along the chosen side.
- **Moving:**
  - Walk the path.
  - If the path contains 0, add $200 and increase `lap` by one.
  - Queue a passing fee for every food court the player passes, but not one they land on, when it is owned by another player who isn't bankrupt. The fee is `10 × level`.
  - Resolve the landing space:
    - An unowned lot or station: `then = { kind: 'buy', spaceId }`.
    - One owned by another player and not mortgaged: queue rent from `rentFor`, then call `afterLanding`.
    - An event space: draw `pick(rng, EVENTS)` and set `event = { id, endsAfterRound: round + 5 }`. This replaces any active event, including one with the same id.
    - Anything else: nothing.
  - Rolling doubles with `extraRollUsed === false` sets `pendingExtraRoll`.
- **`endTurn`** is legal in phase `manage`. It runs the win check (a stub that does nothing until Task 7), then calls `nextTurn`.
- **`nextTurn`:**
  - Pass to the next seat that isn't bankrupt.
  - If this passes or reaches `startingPlayer`'s seat, increase `round`, and clear the event when `round > event.endsAfterRound`.
  - Reset the turn state.
  - Add `turnIncome` to the new current player.
  - The phase becomes `roll`.
- **The log.** Every resolved step appends a `LogEntry` and the log is trimmed to the last 50 entries. The wording is free, but it must name the player and amounts, for example `"The Builder paid $40 rent to You."`.
- **Actors.** In `roll`, `chooseSide`, `buy`, `manage` and `pay`, the actor is the current player. In `auction`, it is the first bidder without a bid. In `trade`, it is `offer.to`. Any other actor gets the reason `"not your turn"`. An action not allowed in the phase gets a reason that contains `"phase"`.

- [x] **Step 1: Write the failing tests**

```ts
// tests/engine/turn.test.ts
const act = (s: GameState, a: Action) => applyAction(s, actorOf(s)!, a);
it('newGame is deterministic and seats the human first', () => {
  const g = newGame({ seed: 5, rivals: 2, length: 'medium' });
  expect(newGame({ seed: 5, rivals: 2, length: 'medium' })).toEqual(g);
  expect(g.players).toHaveLength(3); expect(g.players[0]).toMatchObject({ name: 'You', style: null, cash: 1500 });
  expect(new Set(g.players.slice(1).map(p => p.style)).size).toBe(2); expect(g.target).toBe(10000);
});
it('seats override gives an all-rival game with suffixed duplicates', () => {
  const g = newGame({ seed: 5, rivals: 3, length: 'short' }, { seats: ['hoarder', 'hoarder', 'builder', 'trader'] });
  expect(g.humanSeat).toBeNull(); expect(g.players.map(p => p.name)).toEqual(['The Hoarder', 'The Hoarder 2', 'The Builder', 'The Trader']);
});
it('passing GO pays $200 and counts a lap', () => {
  const s = testState(); place(s, 0, 44); forceDice(s, [2, 3]);
  const t = act(s, { type: 'roll' });
  expect(t.players[0]).toMatchObject({ position: 1, cash: 1700, lap: 1 }); expect(t.phase).toEqual({ kind: 'buy', spaceId: 1 });
});
it('offers a side when the roll enters a split', () => {
  const s = testState(); place(s, 0, 5); forceDice(s, [1, 2]);
  const t = act(s, { type: 'roll' });
  expect(t.phase).toMatchObject({ kind: 'chooseSide', split: 1, landing: { A: 8, B: 16 } });
  expect(act(t, { type: 'chooseSide', side: 'B' }).players[0]!.position).toBe(16);
});
it('Review Focus 1: crossing a whole split still offers a side and charges food courts on it', () => {
  const s = testState(); place(s, 0, 5); give(s, 1, 18, 'foodCourt', 1); forceDice(s, [6, 6]);
  const t = act(s, { type: 'roll' });
  expect(t.phase).toMatchObject({ kind: 'chooseSide', landing: { A: 25, B: 25 } });
  expect(act(t, { type: 'chooseSide', side: 'B' }).players[0]!.cash).toBe(1490);
  expect(act(t, { type: 'chooseSide', side: 'A' }).players[0]!.cash).toBe(1500);
});
it('no side choice inside a split', () => {
  const s = testState(); place(s, 0, 9); forceDice(s, [1, 3]);
  expect(act(s, { type: 'roll' }).players[0]!.position).toBe(13);
});
it('doubles give one extra roll only', () => {
  const s = testState(); place(s, 0, 10); give(s, 1, 12); give(s, 1, 14); forceDice(s, [1, 1], [1, 1]);
  const t = act(s, { type: 'roll' }); expect(t.phase).toEqual({ kind: 'roll' }); expect(t.turn.extraRollUsed).toBe(true);
  expect(act(t, { type: 'roll' }).phase).toEqual({ kind: 'manage' });
});
it('pays rent automatically when affordable', () => {
  const s = testState(); place(s, 0, 10); give(s, 1, 13, 'townhouses', 1); forceDice(s, [1, 2]);
  const t = act(s, { type: 'roll' });
  expect(t.players[0]!.cash).toBe(1460); expect(t.players[1]!.cash).toBe(1540); expect(t.phase).toEqual({ kind: 'manage' });
});
it('draws a city event for five rounds', () => {
  const s = testState(); place(s, 0, 1); forceDice(s, [1, 2]);
  const t = act(s, { type: 'roll' }); expect(t.event?.endsAfterRound).toBe(6);
});
it('expires events and counts rounds', () => {
  let s = testState(); setEvent(s, 'housingBoom'); s.event!.endsAfterRound = 1; s.phase = { kind: 'manage' };
  for (let i = 0; i < 4; i++) { s = act(s, { type: 'endTurn' }); s.phase = { kind: 'manage' }; }
  expect(s.round).toBe(2); expect(s.event).toBeNull(); expect(s.current).toBe(0);
});
it('pays industrial income at the start of the owner’s turn', () => {
  const s = testState(); give(s, 1, 33, 'workshop', 1); s.phase = { kind: 'manage' };
  expect(act(s, { type: 'endTurn' }).players[1]!.cash).toBe(1505);
});
it('rejects the wrong actor and the wrong phase', () => {
  const s = testState();
  expect(() => applyAction(s, 1, { type: 'roll' })).toThrow('not your turn');
  expect(() => applyAction(s, 0, { type: 'endTurn' })).toThrow(/phase/);
});
it('never mutates its input and stays JSON', () => {
  const s = testState(); place(s, 0, 10); forceDice(s, [1, 2]); const before = structuredClone(s);
  const t = act(s, { type: 'roll' }); expect(s).toEqual(before);
  expect(JSON.parse(JSON.stringify(t))).toEqual(t);
});
```

- [x] **Step 2: Run the tests and confirm they fail.** Run `npx vitest run tests/engine/turn.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement it.** Write `newGame`, `actorOf`, `isLegal`, `applyAction` (a clone followed by a switch on `a.type` that calls handlers), the movement, `afterLanding`, `nextTurn`, `queuePayment` and `settlePayments`, plus the `forceDice` and `place` helpers. Buy, decline and the rest return the reason `"phase"` until Task 6 adds them.
- [x] **Step 4: Run the tests and confirm they pass.** Run `npx vitest run && npx tsc --noEmit`. Expected: PASS.
- [x] **Step 5: Commit** with `git add src tests && git commit -m "feat: new game, turn flow, movement, GO, doubles, events"`.

---

### Task 6: Buying, auctions, building, selling and mortgages

**Files:**
- Create: `src/engine/property.ts`
- Modify: `src/engine/game.ts`, adding these actions to `isLegal` and `applyAction`
- Test: `tests/engine/property.test.ts`

**Interfaces:**
- Consumes: `afterLanding`, `isLegal`, `applyAction` (Task 5); `buildingCost`, `baseBuildingCost`, `districtOwner` (Task 4)
- Produces: the handlers behind the actions `buy`, `decline`, `bid`, `build`, `sell`, `mortgage` and `unmortgage`. No new exports are needed by later tasks.

These rules are pinned. The reason keywords that the tests match on are given in quotes.
- **`buy`** is legal in `buy` when cash is at least the price (otherwise `"cash"`). The player pays the price, becomes the owner, and `afterLanding` runs.
- **`decline`** starts the phase `auction` with `bidders` set to every player who isn't bankrupt, in turn order starting with the current player.
- **`bid`.** The amount must be an integer. It is either 0 (pass), or at least 10 and no more than the bidder's cash (otherwise `"cash"`). Once everyone has bid, the highest positive bid wins and pays, with a tie going to the earlier bidder. If every bid is 0, the space stays unowned. Then `afterLanding` runs.
- **`build`** is legal in `roll` or `manage` for the current player. It is a new building at level 1, or an upgrade when the same building is already there. The checks are:
  - `"not owner"`;
  - `"mortgaged"`;
  - `"station"` when the space isn't a lot;
  - `"zone"` when the building's zone doesn't match the lot's zone (mixed lots allow any zone);
  - `"not available"` when it isn't in `board.available`;
  - `"sell first"` when a different building is there;
  - `"max level"` beyond level 3;
  - `"whole district"` when going to level 3 without holding the whole district;
  - `"one build per turn"` when `buildsUsed >= 1`;
  - `"cash"` when the player can't afford it.

  The player pays `buildingCost` (event discount included) and `buildsUsed` increases by one.
- **`sell`** is legal in `roll`, `manage` or `pay` for the current player. It removes one level and refunds `floor(baseBuildingCost × 0.5)`, the full cost and never the discounted one. At level 0, `building` becomes null.
- **`mortgage`** is legal in `roll`, `manage` or `pay`. It applies to an owned lot with no building, or a station; a lot with a building gets `"has a building"`. The player receives `floor(price × 0.5)`.
- **`unmortgage`** is legal in `roll` or `manage`. With `mv = floor(price × 0.5)`, it costs `mv + Math.ceil(mv × unmortgageInterestPct / 100)`. Use integer arithmetic here, because `50 × 1.1` is `55.000…01` in floating point and would round up to 56.

- [x] **Step 1: Write the failing tests**

```ts
// tests/engine/property.test.ts
const atBuy = (spaceId: number) => { const s = testState(); s.phase = { kind: 'buy', spaceId }; return s; };
it('buys at list price', () => {
  const t = applyAction(atBuy(9), 0, { type: 'buy' });
  expect(t.holdings[9]!.owner).toBe(0); expect(t.players[0]!.cash).toBe(1400); expect(t.phase).toEqual({ kind: 'manage' });
});
it('cannot buy without the cash', () => { const s = atBuy(9); s.players[0]!.cash = 99; expect(() => applyAction(s, 0, { type: 'buy' })).toThrow('cash'); });
describe('Review Focus 4: sealed auctions', () => {
  const declined = () => { const s = atBuy(9); s.current = 2; return applyAction(s, 2, { type: 'decline' }); };
  it('bids in turn order from the decliner', () => {
    const s = declined(); expect(s.phase).toMatchObject({ kind: 'auction', bidders: [2, 3, 0, 1] }); expect(actorOf(s)).toBe(2);
  });
  it('highest bid wins, ties go to the earlier bidder', () => {
    let s = declined();
    for (const [p, amount] of [[2, 60], [3, 80], [0, 80], [1, 0]] as const) s = applyAction(s, p, { type: 'bid', amount });
    expect(s.holdings[9]!.owner).toBe(3); expect(s.players[3]!.cash).toBe(1420); expect(s.players[0]!.cash).toBe(1500);
  });
  it('everyone passing leaves it unowned', () => {
    let s = declined(); for (const p of [2, 3, 0, 1]) s = applyAction(s, p, { type: 'bid', amount: 0 });
    expect(s.holdings[9]!.owner).toBeNull(); expect(s.phase).toEqual({ kind: 'manage' });
  });
  it('rejects bids above cash or below the minimum', () => {
    const s = declined();
    expect(() => applyAction(s, 2, { type: 'bid', amount: 1501 })).toThrow('cash');
    expect(() => applyAction(s, 2, { type: 'bid', amount: 5 })).toThrow();
  });
});
describe('building', () => {
  const owned = (id: number) => { const s = testState(); s.phase = { kind: 'manage' }; give(s, 0, id); return s; };
  it('builds and upgrades', () => {
    const s = applyAction(owned(9), 0, { type: 'build', spaceId: 9, building: 'townhouses' });
    expect(s.holdings[9]).toMatchObject({ building: 'townhouses', level: 1 }); expect(s.players[0]!.cash).toBe(1450);
  });
  it.each([
    ['zone', 17, 'townhouses'], ['not available', 9, 'park'],
  ])('rejects %s', (reason, id, b) => {
    const s = owned(id as number); s.board.available = s.board.available.filter(x => x !== 'park');
    expect(() => applyAction(s, 0, { type: 'build', spaceId: id as number, building: b as BuildingId })).toThrow(reason as string);
  });
  it('mixed lots take any zone', () => expect(applyAction(owned(1), 0, { type: 'build', spaceId: 1, building: 'skyscraper' }).holdings[1]!.level).toBe(1));
  it('one build per turn', () => {
    const s = applyAction(owned(9), 0, { type: 'build', spaceId: 9, building: 'townhouses' });
    expect(() => applyAction(s, 0, { type: 'build', spaceId: 9, building: 'townhouses' })).toThrow('one build per turn');
  });
  it('level 3 needs the whole district', () => {
    const s = owned(9); give(s, 0, 9, 'townhouses', 2);
    expect(() => applyAction(s, 0, { type: 'build', spaceId: 9, building: 'townhouses' })).toThrow('whole district');
    give(s, 0, 8); give(s, 0, 10); expect(applyAction(s, 0, { type: 'build', spaceId: 9, building: 'townhouses' }).holdings[9]!.level).toBe(3);
  });
  it('must sell before changing type; cannot build on mortgaged', () => {
    const s = owned(9); give(s, 0, 9, 'townhouses', 1);
    expect(() => applyAction(s, 0, { type: 'build', spaceId: 9, building: 'condo' })).toThrow('sell first');
    const m = owned(10); m.holdings[10]!.mortgaged = true;
    expect(() => applyAction(m, 0, { type: 'build', spaceId: 10, building: 'townhouses' })).toThrow('mortgaged');
  });
  it('stations cannot be built on', () => {
    const s = owned(2); expect(() => applyAction(s, 0, { type: 'build', spaceId: 2, building: 'hotel' })).toThrow('station');
  });
  it('Review Focus 5: subsidy discounts building but not the sell-back', () => {
    const s = owned(9); setEvent(s, 'buildingSubsidy');
    const b = applyAction(s, 0, { type: 'build', spaceId: 9, building: 'townhouses' }); expect(b.players[0]!.cash).toBe(1462);
    const sold = applyAction(b, 0, { type: 'sell', spaceId: 9 });
    expect(sold.players[0]!.cash).toBe(1487); expect(sold.holdings[9]).toMatchObject({ building: null, level: 0 });
  });
});
it('mortgages and lifts with 10% interest', () => {
  const s = testState(); s.phase = { kind: 'manage' }; give(s, 0, 9); give(s, 0, 2);
  const m = applyAction(applyAction(s, 0, { type: 'mortgage', spaceId: 9 }), 0, { type: 'mortgage', spaceId: 2 });
  expect(m.players[0]!.cash).toBe(1650);
  expect(applyAction(m, 0, { type: 'unmortgage', spaceId: 9 }).players[0]!.cash).toBe(1595);
  const b = testState(); b.phase = { kind: 'manage' }; give(b, 0, 9, 'townhouses', 1);
  expect(() => applyAction(b, 0, { type: 'mortgage', spaceId: 9 })).toThrow('has a building');
});
```

- [x] **Step 2: Run the tests and confirm they fail.** Run `npx vitest run tests/engine/property.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement `property.ts`** and wire the actions into `game.ts`.
- [x] **Step 4: Run the tests and confirm they pass.** Run `npx vitest run && npx tsc --noEmit`. Expected: PASS.
- [x] **Step 5: Commit** with `git add src tests && git commit -m "feat: buying, sealed auctions, building, selling, mortgages"`.

---

### Task 7: Debt, bankruptcy and winning

**Files:**
- Modify: `src/engine/payments.ts`, `src/engine/game.ts`
- Test: `tests/engine/endgame.test.ts`

**Interfaces:**
- Consumes: `liquidationValue`, `netWorth` (Task 4); `nextTurn` (Task 5)
- Produces:
  - `declareBankruptcy(d: GameState, debtor: PlayerId, creditor: PlayerId | null): void`
  - `checkWin(d: GameState): void`, which sets `phase = over` when the game has ended
  - the actions `pay` and `bankrupt`

These rules are pinned:
- **In phase `pay`:**
  - `pay` is legal when cash is at least the amount of the first payment; otherwise the reason is `"cash"`. It pays that one and then continues `settlePayments(d, phase.then)`.
  - `sell` and `mortgage` are legal (Task 6), and `proposeTrade` is added in Task 8.
  - `bankrupt` is legal only when `cash + liquidationValue < amount`; otherwise the reason is `"can still pay"`.
- **Bankruptcy to a player.** The creditor receives all the cash and every holding as it stands, buildings and mortgages included. The debtor is flagged bankrupt, all remaining queued payments are dropped, and the turn passes with `nextTurn`.
- **Bankruptcy to the bank** (creditor null). Every holding is reset to `{ owner: null, mortgaged: false, building: null, level: 0 }`. Nothing in this plan's rules creates a payment to the bank, so this path is tested directly.
- **The game ends:**
  - If the human goes bankrupt, the phase becomes `over` with `{ winner: null, reason: 'humanBankrupt' }`.
  - If only one player is left who isn't bankrupt, it becomes `over` with that winner and the reason `lastStanding`.
  - **`endTurn`** runs `checkWin` before `nextTurn`. If any player who isn't bankrupt has a net worth at or above the target, the winner is the one with the highest net worth (a tie goes to the current player, then seat order from the current player) and the reason is `target`.
- **After `over`,** every action has the reason `"game over"` and `actorOf` returns null.

- [x] **Step 1: Write the failing tests**

```ts
// tests/engine/endgame.test.ts
it('waits in pay until the debtor raises the cash', () => {
  const s = testState(); s.players[0]!.cash = 30; give(s, 0, 9, 'townhouses', 1); give(s, 1, 13, 'townhouses', 1); place(s, 0, 10); forceDice(s, [1, 2]);
  let t = applyAction(s, 0, { type: 'roll' });
  expect(t.phase).toMatchObject({ kind: 'pay', then: { kind: 'manage' } });
  expect(() => applyAction(t, 0, { type: 'pay' })).toThrow('cash');
  expect(() => applyAction(t, 0, { type: 'bankrupt' })).toThrow('can still pay');
  t = applyAction(applyAction(t, 0, { type: 'sell', spaceId: 9 }), 0, { type: 'pay' });
  expect(t.players[0]!.cash).toBe(15); expect(t.players[1]!.cash).toBe(1540); expect(t.phase).toEqual({ kind: 'manage' });
});
it('Review Focus 2: bankruptcy goes to the creditor of the failed payment and drops the rest', () => {
  const s = testState(); s.humanSeat = null; s.players[0]!.style = 'builder';
  s.players[0]!.cash = 15; give(s, 1, 17, 'foodCourt', 2); give(s, 2, 19, 'condo', 1); place(s, 0, 5); forceDice(s, [3, 3]);
  let t = applyAction(s, 0, { type: 'roll' }); t = applyAction(t, 0, { type: 'chooseSide', side: 'B' });
  expect(t.phase.kind).toBe('pay');
  t = applyAction(t, 0, { type: 'bankrupt' });
  expect(t.players[0]!.bankrupt).toBe(true); expect(t.players[1]!.cash).toBe(1515); expect(t.players[2]!.cash).toBe(1500);
  expect(t.current).toBe(1); expect(t.payments).toEqual([]);
});
it('bankruptcy hands holdings over intact', () => {
  const s = testState(); give(s, 0, 9, 'townhouses', 2); give(s, 0, 2); s.holdings[2]!.mortgaged = true;
  declareBankruptcy(s, 0, 3);
  expect(s.holdings[9]).toMatchObject({ owner: 3, building: 'townhouses', level: 2 }); expect(s.holdings[2]).toMatchObject({ owner: 3, mortgaged: true });
});
it('bankruptcy to the bank returns property unowned', () => {
  const s = testState(); give(s, 1, 9, 'townhouses', 2); declareBankruptcy(s, 1, null);
  expect(s.holdings[9]).toEqual({ owner: null, mortgaged: false, building: null, level: 0 });
});
it('the human going bankrupt ends the game as a loss', () => {
  const s = testState(); declareBankruptcy(s, 0, 1); expect(s.phase).toEqual({ kind: 'over', winner: null, reason: 'humanBankrupt' });
});
it('the last player standing wins', () => {
  const s = testState(2); s.humanSeat = null; s.players[0]!.style = 'builder'; declareBankruptcy(s, 0, 1);
  expect(s.phase).toEqual({ kind: 'over', winner: 1, reason: 'lastStanding' }); expect(actorOf(s)).toBeNull();
});
it('reaching the target at the end of a turn wins; highest net worth breaks ties', () => {
  const s = testState(); s.phase = { kind: 'manage' }; s.players[2]!.cash = 10500; s.players[3]!.cash = 11000;
  const t = applyAction(s, 0, { type: 'endTurn' });
  expect(t.phase).toEqual({ kind: 'over', winner: 3, reason: 'target' });
  expect(() => applyAction(t, 0, { type: 'roll' })).toThrow('game over');
});
it('rounds still advance when the starting player is bankrupt', () => {
  let s = testState(); s.players[0]!.bankrupt = true; s.humanSeat = null; s.current = 1; s.phase = { kind: 'manage' };
  for (let i = 0; i < 3; i++) { s = applyAction(s, s.current, { type: 'endTurn' }); s.phase = { kind: 'manage' }; }
  expect(s.round).toBe(2); expect(s.current).toBe(1);
});
```

The bankruptcy scenario moves from space 5 with a 6 on side B, so the path is 6, 7, 16, 17, 18, 19. It passes the food court on 17 (level 2, so the fee is $20) and lands on the condo on 19 (rent $60). The player has $15 and holds nothing, so the $20 fee fails first and the condo's owner receives nothing.

- [x] **Step 2: Run the tests and confirm they fail.** Run `npx vitest run tests/engine/endgame.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement it** in `payments.ts` and `game.ts`.
- [x] **Step 4: Run the tests and confirm they pass.** Run `npx vitest run && npx tsc --noEmit`. Expected: PASS.
- [x] **Step 5: Commit** with `git add src tests && git commit -m "feat: debt, bankruptcy and win conditions"`.

---

### Task 8: Trading

**Files:**
- Create: `src/engine/trade.ts`
- Modify: `src/engine/game.ts`
- Test: `tests/engine/trade.test.ts`

**Interfaces:**
- Consumes: Tasks 5–7
- Produces:
  - `validateOffer(s: GameState, o: TradeOffer): string | null`
  - `applyTrade(d: GameState, o: TradeOffer): void`
  - the actions `proposeTrade` and `respondTrade`

These rules are pinned:
- **`proposeTrade`** is legal in `roll`, `manage` and `pay`, where `offer.from` must be the current player. It sets the phase to `{ kind: 'trade', offer, resume: <current phase> }`. A rival proposer also sets `lastOfferLap[to] = lap`.
- **`validateOffer` reasons:**
  - `"same player"`;
  - `"bankrupt"` when either side is bankrupt;
  - `"not owner"` when a space isn't held by the side giving it;
  - `"has a building"`;
  - `"cash"` when cash is negative, not an integer, or more than the giver holds;
  - `"empty"` when nothing moves;
  - `"limit"` when a rival proposer already has `lastOfferLap[to] === lap`. The human has no limit.
- **`respondTrade`** is made by `offer.to`. Its `reason` is free text and is always logged, as the last log entry of the response, for example `"The Hoarder accepted: Deal."`. On accept, the offer is checked again: if it is still valid, `applyTrade` swaps the spaces (each keeping its mortgage flag) and the cash; if not, it is logged as no longer valid. Either way the phase returns to `resume`. When `resume` is `pay`, call `settlePayments(d, resume.then)` so that a now-affordable debt settles.

- [x] **Step 1: Write the failing tests**

```ts
// tests/engine/trade.test.ts
const offer = (o: Partial<TradeOffer>): TradeOffer => ({ from: 0, to: 1, giveCash: 0, giveSpaces: [], getCash: 0, getSpaces: [], ...o });
it('swaps spaces and cash, keeping mortgages', () => {
  const s = testState(); s.phase = { kind: 'manage' }; give(s, 0, 9); give(s, 1, 2); s.holdings[2]!.mortgaged = true;
  let t = applyAction(s, 0, { type: 'proposeTrade', offer: offer({ giveSpaces: [9], getSpaces: [2], giveCash: 50 }) });
  expect(actorOf(t)).toBe(1);
  t = applyAction(t, 1, { type: 'respondTrade', accept: true, reason: 'Deal.' });
  expect(t.holdings[9]!.owner).toBe(1); expect(t.holdings[2]).toMatchObject({ owner: 0, mortgaged: true });
  expect(t.players[0]!.cash).toBe(1450); expect(t.phase).toEqual({ kind: 'manage' });
  expect(t.log.at(-1)!.text).toContain('Deal.');
});
it.each([
  ['has a building', (s: GameState) => give(s, 0, 9, 'townhouses', 1), offer({ giveSpaces: [9] })],
  ['not owner', () => {}, offer({ giveSpaces: [9] })],
  ['cash', () => {}, offer({ getCash: 1501 })],
  ['empty', () => {}, offer({})],
])('rejects offers: %s', (reason, prep, o) => {
  const s = testState(); s.phase = { kind: 'manage' }; prep(s);
  expect(() => applyAction(s, 0, { type: 'proposeTrade', offer: o })).toThrow(reason);
});
it('a rival makes at most one offer per player per lap; the human has no limit', () => {
  const s = testState(); s.current = 1; s.phase = { kind: 'manage' };
  let t = applyAction(s, 1, { type: 'proposeTrade', offer: offer({ from: 1, to: 2, giveCash: 10 }) });
  t = applyAction(t, 2, { type: 'respondTrade', accept: false, reason: 'No.' });
  expect(() => applyAction(t, 1, { type: 'proposeTrade', offer: offer({ from: 1, to: 2, giveCash: 20 }) })).toThrow('limit');
  expect(() => applyAction(t, 1, { type: 'proposeTrade', offer: offer({ from: 1, to: 3, giveCash: 20 }) })).not.toThrow();
  const h = testState(); h.phase = { kind: 'manage' };
  let u = applyAction(h, 0, { type: 'proposeTrade', offer: offer({ giveCash: 10 }) });
  u = applyAction(u, 1, { type: 'respondTrade', accept: false, reason: 'No.' });
  expect(() => applyAction(u, 0, { type: 'proposeTrade', offer: offer({ giveCash: 20 }) })).not.toThrow();
});
it('Review Focus 3: selling a lot mid-debt settles the debt and resumes the turn', () => {
  const s = testState(); s.players[0]!.cash = 0; give(s, 0, 1); give(s, 1, 13, 'townhouses', 1); place(s, 0, 10); forceDice(s, [1, 2]);
  let t = applyAction(s, 0, { type: 'roll' }); expect(t.phase.kind).toBe('pay');
  t = applyAction(t, 0, { type: 'proposeTrade', offer: offer({ to: 2, giveSpaces: [1], getCash: 120 }) });
  t = applyAction(t, 2, { type: 'respondTrade', accept: true, reason: 'Deal.' });
  expect(t.players[0]!.cash).toBe(80); expect(t.players[1]!.cash).toBe(1540); expect(t.phase).toEqual({ kind: 'manage' });
});
```

- [x] **Step 2: Run the tests and confirm they fail.** Run `npx vitest run tests/engine/trade.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement `trade.ts`** and wire it into `game.ts`.
- [x] **Step 4: Run the tests and confirm they pass.** Run `npx vitest run && npx tsc --noEmit`. Expected: PASS.
- [x] **Step 5: Commit** with `git add src tests && git commit -m "feat: trading with rival offer limits"`.

---

### Task 9: What rivals see, style weights and the shared valuation

**Files:**
- Create: `src/ai/view.ts`, `src/ai/styles.ts`, `src/ai/value.ts`
- Test: `tests/ai/value.test.ts`

**Interfaces:**
- Consumes: the engine (Tasks 1–8)
- Produces:
  - `viewFor(s: GameState, p: PlayerId): GameState`. It returns a deep clone with `rng = { s: 0 }`, `setup.seed = 0`, no `forcedDice`, and in an auction only the viewer’s own bid kept in `bids` and other players who have already bid left out of `bidders`.
  - `interface Weights`, `STYLE_WEIGHTS: Record<Style, Weights>`, `NEUTRAL_WEIGHTS: Weights`, and `weightsFor(s: GameState, p: PlayerId): Weights` (the style's weights, or neutral for the human)
  - `landingChance(spaceId: number): number`
  - `expectedIncomePerRound(v: GameState, p: PlayerId): number`
  - `score(v: GameState, p: PlayerId, w: Weights): number`
  - `tryAction(v: GameState, actor: PlayerId, a: Action): GameState | null`, which returns null when the action isn't legal

```ts
export interface Weights {
  horizon: number;      // rounds of future income counted
  setBonus: number;     // $ per whole district held
  nearSetBonus: number; // $ per district missing exactly one lot, that lot not held by anyone else
  splitBonus: number;   // $ per split position where both sides (8+p and 16+p, or 32+p and 40+p) are held
  reserveMult: number;  // reserve = reserveMult × highest rentFor among opponents' spaces
  riskPenalty: number;  // score lost per $ of cash below the reserve
  buyMargin: number;    // buy only if the score gain exceeds this
  bidShade: number;     // max bid = value × bidShade
  envy: number;         // weight on a trade partner's gain
  proposeEvery: 'lap' | 'setOnly';
  tradeMargin: number;  // minimum own gain to propose or accept
  onlyZone?: Zone;      // zone-focus test bot: never takes a lot of the other three zones
}
```

| | horizon | setBonus | nearSetBonus | splitBonus | reserveMult | riskPenalty | buyMargin | bidShade | envy | proposeEvery | tradeMargin |
|---|---|---|---|---|---|---|---|---|---|---|---|
| hoarder | 16 | 400 | 100 | 120 | 0.5 | 0.5 | −40 | 1.0 | 0.5 | setOnly | 50 |
| builder | 20 | 300 | 60 | 60 | 1.0 | 1.0 | 20 | 0.9 | 0.5 | setOnly | 50 |
| trader | 12 | 300 | 80 | 60 | 1.5 | 1.2 | 0 | 0.8 | 0.7 | lap | 30 |
| neutral | 15 | 300 | 80 | 80 | 1.0 | 1.0 | 0 | 0.9 | 0.5 | setOnly | 40 |

These are the valuation rules, the same for every style:
- `landingChance` is 1/28 for spaces on roads 1 and 2 and 1/56 for spaces on a split side. It is the chance of one opponent landing there in one turn.
- `expectedIncomePerRound`:
  1. Work on a copy of the view with `event = null`.
  2. Add up `rentFor(space) × landingChance(space) × (active opponents)` over every space the player owns.
  3. Add `turnIncome(p)`.
- `score`:
  - `netWorth(p)`;
  - plus `H × expectedIncomePerRound(p)`, where `H = w.horizon × clamp(2 × (target − max net worth of active players) / target, 0.25, 1)`;
  - plus `setBonus × whole districts`, `nearSetBonus × near districts` and `splitBonus × split pairs`;
  - minus `riskPenalty × max(0, reserve − cash)`.

- [x] **Step 1: Write the failing tests**

```ts
// tests/ai/value.test.ts
it('viewFor hides dice and other sealed bids', () => {
  const s = testState(); forceDice(s, [6, 6]); s.phase = { kind: 'auction', spaceId: 9, bidders: [0, 1, 2, 3], bids: { 0: 120, 1: 90 } };
  const v = viewFor(s, 1);
  expect(v.rng).toEqual({ s: 0 }); expect(v.forcedDice).toBeUndefined();
  expect(v.phase).toMatchObject({ bids: { 1: 90 } }); expect((v.phase as any).bids[0]).toBeUndefined();
  expect(s.rng).not.toEqual({ s: 0 });
});
it('more rent means a higher score', () => {
  const a = testState(); give(a, 1, 9);
  const b = testState(); give(b, 1, 9, 'townhouses', 1); b.players[1]!.cash -= 50;
  expect(score(b, 1, STYLE_WEIGHTS.builder)).toBeGreaterThan(score(a, 1, STYLE_WEIGHTS.builder));
});
it('a whole district and both sides of a split are worth extra', () => {
  const base = testState(); give(base, 1, 8); give(base, 1, 9); give(base, 2, 10);
  const set = structuredClone(base); set.holdings[10]!.owner = 1; set.players[1]!.cash -= 100; set.players[2]!.cash += 100;
  expect(score(set, 1, STYLE_WEIGHTS.hoarder) - score(base, 1, STYLE_WEIGHTS.hoarder)).toBeGreaterThan(200);
  const pair = testState(); give(pair, 1, 9); give(pair, 1, 17);
  const lone = testState(); give(lone, 1, 9); give(lone, 1, 20);
  expect(score(pair, 1, STYLE_WEIGHTS.hoarder)).toBeGreaterThan(score(lone, 1, STYLE_WEIGHTS.hoarder));
});
it('cash below the reserve costs score', () => {
  const s = testState(); give(s, 2, 13, 'condo', 3); s.players[1]!.cash = 100;
  const rich = structuredClone(s); rich.players[1]!.cash = 1000;
  expect(score(rich, 1, STYLE_WEIGHTS.trader) - score(s, 1, STYLE_WEIGHTS.trader)).toBeGreaterThan(900);
});
it('tryAction returns null for illegal actions', () => {
  expect(tryAction(testState(), 1, { type: 'roll' })).toBeNull();
});
```

- [x] **Step 2: Run the tests and confirm they fail.** Run `npx vitest run tests/ai`. Expected: FAIL.
- [x] **Step 3: Implement `view.ts`, `styles.ts` and `value.ts`.**
- [x] **Step 4: Run the tests and confirm they pass.** Run `npx vitest run && npx tsc --noEmit`. Expected: PASS.
- [x] **Step 5: Commit** with `git add src tests && git commit -m "feat: rival view, style weights and shared valuation"`.

---

### Task 10: Rival decisions for every phase

**Files:**
- Create: `src/ai/decide.ts`
- Test: `tests/ai/decide.test.ts`

**Interfaces:**
- Consumes: Task 9; the engine
- Produces: `decide(v: GameState, p: PlayerId, w: Weights): Action`. The result is always legal for `p` in `v`. The function is deterministic. Task 11 adds the trade parts.

The rules for each phase are below. "Gain" means `score(after) − score(before)` with the rival's own weights.
- **`roll`:** roll.
- **`chooseSide`:** for each side, work out `−(passing fees + rent on landing)`. Add `max(0, buy gain at list price)` when the landing space is unowned and affordable. Pick the higher total, with a tie going to A.
- **`buy`:** buy if the gain is above `buyMargin` and `onlyZone` allows the lot. Otherwise decline. `onlyZone` blocks the lots of the other three zones; stations and mixed lots stay allowed, or the test bot goes bankrupt and its check proves nothing.
- **`auction`:**
  1. Take `value` as the gain from owning the space at a price of 0.
  2. The ceiling is `floor(min(value × bidShade, cash) / 10) × 10`. The bid is the highest $10 step at or below it whose gain at that price is above `buyMargin`, so a rival never bids money it would not safely spend (changed during Task 10).
  3. Bid 0 if no step of at least $10 qualifies, or if `onlyZone` blocks the space.
- **`pay`:**
  - If the cash covers the payment, pay.
  - If `cash + liquidationValue < amount`, go bankrupt.
  - Otherwise, take the legal `sell` or `mortgage` that loses the least score per dollar raised.
- **`manage`:**
  1. Task 11's trade step goes first.
  2. Then the legal `build` with the greatest positive gain, checking every owned lot against every available building.
  3. Then the `unmortgage` with the greatest positive gain.
  4. Otherwise end the turn.
- **`trade`** (as the target): Task 11. Until then, reject with "Not now."

- [x] **Step 1: Write the failing tests**

```ts
// tests/ai/decide.test.ts
const d = (s: GameState, p: PlayerId, style: Style) => decide(viewFor(s, p), p, STYLE_WEIGHTS[style]);
it('takes the cheaper side', () => {
  const s = testState(); s.current = 1; place(s, 1, 5); give(s, 2, 8, 'condo', 3);
  s.phase = { kind: 'chooseSide', dice: [1, 2], split: 1, landing: { A: 8, B: 16 } };
  expect(d(s, 1, 'builder')).toEqual({ type: 'chooseSide', side: 'B' });
});
it('the Hoarder buys an affordable lot', () => {
  const s = testState(); s.current = 1; s.phase = { kind: 'buy', spaceId: 9 };
  expect(d(s, 1, 'hoarder')).toEqual({ type: 'buy' });
});
it('the Builder will not buy into a cash squeeze', () => {
  const s = testState(); s.current = 2; s.players[2]!.cash = 120; give(s, 3, 13, 'condo', 3);
  s.phase = { kind: 'buy', spaceId: 9 };
  expect(d(s, 2, 'builder')).toEqual({ type: 'decline' });
});
it('the Builder builds when it can', () => {
  const s = testState(); s.current = 2; give(s, 2, 9); s.phase = { kind: 'manage' };
  expect(d(s, 2, 'builder')).toMatchObject({ type: 'build', spaceId: 9 });
});
it('bids within cash, and the Trader shades harder than the Hoarder', () => {
  const s = testState(); give(s, 1, 8); give(s, 1, 9); give(s, 3, 1); give(s, 3, 3);
  s.phase = { kind: 'auction', spaceId: 10, bidders: [0, 1, 2, 3], bids: {} };
  const hoarder = d(s, 1, 'hoarder') as { amount: number }; const trader = d(s, 3, 'trader') as { amount: number };
  expect(hoarder.amount).toBeLessThanOrEqual(1500); expect(trader.amount).toBeLessThan(hoarder.amount);
});
it('raises cash instead of going bankrupt, and goes bankrupt when hopeless', () => {
  const s = testState(); s.current = 1; s.players[1]!.cash = 50; give(s, 1, 9);
  s.payments = [{ from: 1, to: 2, amount: 80, reason: 'rent' }]; s.phase = { kind: 'pay', then: { kind: 'manage' } };
  expect(d(s, 1, 'trader')).toEqual({ type: 'mortgage', spaceId: 9 });
  s.payments[0]!.amount = 500; expect(d(s, 1, 'trader')).toEqual({ type: 'bankrupt' });
});
it('the zone-focus bot only buys in its zone', () => {
  const s = testState(); s.current = 1; s.phase = { kind: 'buy', spaceId: 9 };
  expect(decide(viewFor(s, 1), 1, { ...STYLE_WEIGHTS.builder, onlyZone: 'off' })).toEqual({ type: 'decline' });
});
it('always returns a legal action', () => {
  const s = testState(); s.current = 1; s.phase = { kind: 'manage' }; give(s, 1, 9); give(s, 1, 2);
  for (const style of ['hoarder', 'builder', 'trader'] as const) expect(isLegal(s, 1, d(s, 1, style))).toBeNull();
});
```

- [x] **Step 2: Run the tests and confirm they fail.** Run `npx vitest run tests/ai/decide.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement `decide.ts`.**
- [x] **Step 4: Run the tests and confirm they pass.** Run `npx vitest run && npx tsc --noEmit`. Expected: PASS. If the cash-squeeze test fails, check the reserve calculation: condo level 3 on a 100 lot charges $300, and after buying the lot the Builder would have $20 left.
- [x] **Step 5: Commit** with `git add src tests && git commit -m "feat: rival decisions for every phase"`.

---

### Task 11: Rival trading: answering with reasons and making offers

**Files:**
- Create: `src/ai/trade.ts`
- Modify: `src/ai/decide.ts`, so that `manage` tries `findOffer` first and `trade` uses `evaluateOffer`
- Test: `tests/ai/trade.test.ts`

**Interfaces:**
- Consumes: Tasks 9–10; `validateOffer`, `applyTrade` (Task 8)
- Produces:
  - `evaluateOffer(v: GameState, me: PlayerId, o: TradeOffer, w: Weights): { accept: boolean; reason: string }`
  - `findOffer(v: GameState, me: PlayerId, w: Weights): TradeOffer | null`

These rules are pinned. `them` is the other side of the offer.
- **Gains.** `Δme` and `Δthem` are score changes from `applyTrade` on a clone. Δme uses `w`; Δthem uses `weightsFor(v, them)`.
- **The answer, checked in this order:**
  1. If `them` has a net worth of at least 80% of the target and the trade helps them (Δthem > 0, or their net worth rises, since net worth is what wins), reject. The reason is `"You are too close to winning."` when `them` is the human, and `"<Name> is too close to winning."` otherwise.
  2. If `Δme − envy × Δthem < tradeMargin` and the offer gives `them` a whole district they didn't hold, reject. The reason is `"That would complete your <District name>."` for the human, and `"That would complete <Name>'s <District name>."` otherwise.
  3. If `Δme − envy × Δthem < tradeMargin`, reject with `"That isn't worth it to me."`.
  4. Otherwise accept with `"Deal."`.
- **Finding an offer.**
  - Consider each other active player whose `lastOfferLap` allows it.
  - The candidates are each of their spaces with no building, offered for cash at 1.0×, 1.25×, 1.5×, 2.0×, 2.5× and 3.0× list price (rounded to $10, and affordable while staying at or above the reserve). Also each 1-for-1 swap of one of my spaces with no building for theirs, plus cash of 0, ±50 or ±100.
  - With `proposeEvery: 'setOnly'`, only consider candidates that give me a whole district or a new split pair.
  - Keep the candidates where `Δme > tradeMargin` and `evaluateOffer(v, them, o, weightsFor(v, them)).accept` holds. Return the one with the greatest Δme, with the cheapest cash winning a tie.
  - Skip any candidate where `them` has a net worth of at least 80% of the target and the trade helps them in the same sense, so rivals don't offer what they would refuse.
  - Swap cash is positive when the proposer pays. The reserve rule covers every offer where the proposer pays, judged before the trade.
  - With `onlyZone` set, never ask for a space it blocks (see Task 10).
  - Return null if there are none.
- **Where it runs.** In `decide`'s `manage` step, a non-null `findOffer` result is proposed before any build. The per-lap limit stops it repeating, because `findOffer` skips targets already offered to this lap.

- [x] **Step 1: Write the failing tests**

```ts
// tests/ai/trade.test.ts
const o = (x: Partial<TradeOffer>): TradeOffer => ({ from: 0, to: 2, giveCash: 0, giveSpaces: [], getCash: 0, getSpaces: [], ...x });
it('refuses to complete the proposer’s district, and says so', () => {
  const s = testState(); give(s, 0, 8); give(s, 0, 9); give(s, 2, 10);
  const r = evaluateOffer(viewFor(s, 2), 2, o({ giveCash: 110, getSpaces: [10] }), STYLE_WEIGHTS.builder);
  expect(r.accept).toBe(false); expect(r.reason).toBe(`That would complete your ${s.board.districts.find(d => d.lotIds.includes(10))!.name}.`);
});
it('accepts a generous price for a lone lot', () => {
  const s = testState(); give(s, 2, 1);
  expect(evaluateOffer(viewFor(s, 2), 2, o({ giveCash: 500, getSpaces: [1] }), STYLE_WEIGHTS.builder)).toEqual({ accept: true, reason: 'Deal.' });
});
it('refuses to help a player near the target', () => {
  const s = testState(); s.players[0]!.cash = 8500; give(s, 0, 8); give(s, 0, 9); give(s, 2, 10);
  const r = evaluateOffer(viewFor(s, 2), 2, o({ giveCash: 110, getSpaces: [10] }), STYLE_WEIGHTS.trader);
  expect(r).toEqual({ accept: false, reason: 'You are too close to winning.' });
});
it('the Trader offers to complete its district; the per-lap limit stops repeats', () => {
  const s = testState(); s.current = 3; s.phase = { kind: 'manage' }; give(s, 3, 8); give(s, 3, 9); give(s, 1, 10);
  const offer = findOffer(viewFor(s, 3), 3, STYLE_WEIGHTS.trader);
  expect(offer).toMatchObject({ from: 3, to: 1, getSpaces: [10] });
  expect(decide(viewFor(s, 3), 3, STYLE_WEIGHTS.trader)).toMatchObject({ type: 'proposeTrade' });
  s.players[3]!.lastOfferLap[1] = s.players[3]!.lap;
  expect(findOffer(viewFor(s, 3), 3, STYLE_WEIGHTS.trader)?.to ?? null).not.toBe(1);
});
it('the Builder does not chase a lone lot', () => {
  const s = testState(); give(s, 1, 1);
  expect(findOffer(viewFor(s, 2), 2, STYLE_WEIGHTS.builder)).toBeNull();
});
it('a rival answering a trade returns respondTrade with the reason', () => {
  const s = testState(); give(s, 2, 1); s.phase = { kind: 'trade', offer: o({ giveCash: 500, getSpaces: [1] }), resume: { kind: 'manage' } };
  expect(decide(viewFor(s, 2), 2, STYLE_WEIGHTS.builder)).toEqual({ type: 'respondTrade', accept: true, reason: 'Deal.' });
});
```

- [x] **Step 2: Run the tests and confirm they fail.** Run `npx vitest run tests/ai/trade.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement `trade.ts`** and wire it into `decide.ts`.
- [x] **Step 4: Run the tests and confirm they pass.** Run `npx vitest run && npx tsc --noEmit`. Expected: PASS.

  This worked example is for checking the Trader test.
  - **The Trader's gain from lot 10 at price P:** −(P − 100) in net worth, +(300 − 80) for the set bonus minus the near-set bonus it loses, and about +26 in income (rent 20 → 60 per landing, × 3/56 × 12). That is about 346 − P.
  - **The Hoarder's condition to accept:** (P − 100 − about 9) − 0.5 × (346 − P) ≥ 50, which gives P ≥ about 221.
  - **The result:** the first candidate that satisfies both sides is P = 250, and there the Trader's own gain is about 96, above 30.

  If the test fails, print both gains for each candidate price and compare them with these figures.
- [x] **Step 5: Commit** with `git add src tests && git commit -m "feat: rival trade offers and reasoned answers"`.

---

### Task 12: Whole-game driver

**Files:**
- Create: `src/sim/play.ts`
- Test: `tests/sim/play.test.ts`

**Interfaces:**
- Consumes: `newGame`, `applyAction`, `actorOf`, `netWorth`, `encodeSetup`; `decide`, `viewFor`, `STYLE_WEIGHTS`
- Produces:

```ts
export interface SeatSpec { style: Style; onlyZone?: Zone }
export interface GameRecord {
  setupCode: string; seats: SeatSpec[];
  winner: number | null; reason: 'target' | 'lastStanding' | 'timeout';
  rounds: number; leaderAtHalf: number | null;        // seat with the highest net worth at the end of round floor(rounds/2)
  builds: Partial<Record<BuildingId, number>>;         // level-1 placements during the game
  available: BuildingId[];
}
export function playGame(setup: GameSetup, seats: SeatSpec[], opts?: { maxRounds?: number }): GameRecord   // maxRounds defaults to 200
```

The driver works like this:
1. Loop: take `actor = actorOf(s)`, get the action from `decide(viewFor(s, actor), actor, { ...STYLE_WEIGHTS[style], onlyZone })`, and apply it.
2. Before applying a `build` action, count it as a placement in `builds` when the lot is currently empty.
3. When `round` increases, record the seat with the highest net worth among active players.
4. Stop at `over`, or when `round > maxRounds` (reason `timeout`, winner null).
5. If more than 500 actions happen inside one turn, throw `Error('stuck: ' + setupCode)`.

- [x] **Step 1: Write the failing tests**

```ts
// tests/sim/play.test.ts
const seats: SeatSpec[] = [{ style: 'hoarder' }, { style: 'builder' }, { style: 'trader' }, { style: 'builder' }];
it('plays 20 seeded games to an end without illegal actions', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const r = playGame({ seed, rivals: 3, length: 'medium' }, seats);
    expect(r.rounds).toBeGreaterThan(5);
    expect(r.reason === 'timeout' ? r.winner === null : r.winner !== null).toBe(true);
  }
}, 120_000);
it('is reproducible', () => {
  expect(playGame({ seed: 7, rivals: 3, length: 'short' }, seats)).toEqual(playGame({ seed: 7, rivals: 3, length: 'short' }, seats));
}, 60_000);
it('records builds and the halfway leader', () => {
  const r = playGame({ seed: 3, rivals: 3, length: 'medium' }, seats);
  expect(Object.values(r.builds).reduce((a, b) => a + b!, 0)).toBeGreaterThan(0);
  if (r.reason !== 'timeout') expect(r.leaderAtHalf).not.toBeNull();
}, 60_000);
```

- [x] **Step 2: Run the tests and confirm they fail.** Run `npx vitest run tests/sim/play.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement `play.ts`.**
- [x] **Step 4: Run the tests and confirm they pass.** Run `npx vitest run tests/sim/play.test.ts`. Expected: PASS.
  - An `IllegalAction` thrown from `applyAction` is a rival bug. Fix it in `decide`, never by loosening `isLegal`.
  - A `stuck` error points to a rival repeating an action. Look first at trades and at mortgage/unmortgage loops.
  - If one game takes longer than 3 seconds, profile `score`. Cloning the view for each candidate is the likely cost, so cut the candidate set before optimising the cloning.
- [x] **Step 5: Commit** with `git add src tests && git commit -m "feat: whole-game driver for rival-only games"`.

---

### Task 13: Balance metrics and the `npm run sim` command

**Files:**
- Create: `src/sim/metrics.ts`, `src/sim/plan.ts`, `src/sim/worker.ts`, `src/sim/cli.ts`
- Test: `tests/sim/metrics.test.ts`

**Interfaces:**
- Consumes: `playGame`, `GameRecord` (Task 12)
- Produces:
  - `interface Summary { games: number; timeouts: number; avgRounds: number; styleShare: Record<Style, number>; buildingUsage: Partial<Record<BuildingId, number>>; buildingShare: Partial<Record<BuildingId, number>>; halfLeaderWins: number }`
  - `summarize(records: GameRecord[]): Summary`
  - `interface Check { name: string; value: number; limit: string; pass: boolean }`
  - `checkBalance(main: Summary, zoneFocusWinRate: Record<Zone, number>): Check[]`

These are the metrics. Timed-out games count only in `timeouts`, and every other rate uses finished games only.
- **`styleShare[x]`** is `rate(x) / Σ rate`, where `rate(x)` is wins by seats of style x divided by the number of seats of style x. Seats with `onlyZone` are excluded.
- **`buildingUsage[b]`** is the number of games where b was available and placed at least once, divided by the games where b was available.
- **`buildingShare[b]`** is b's placements divided by all placements.
- **`halfLeaderWins`** is the number of games where `leaderAtHalf === winner`, divided by finished games.
- **The zone-focus win rate for a zone** is the focus seat's wins divided by that zone's finished games.

Check names are `style share: <style>`, `building usage: <id>`, `building share: <id>`, `zone focus: <zone>`, `halfway leader wins` and `timeouts`. These are the checks, as in the spec:
- each `styleShare` is in [0.25, 0.42];
- each `buildingUsage` is at least 0.10;
- each `buildingShare` is at most 0.20;
- each zone-focus win rate is at most 0.40;
- `halfLeaderWins` is at most 0.70;
- `timeouts / games` is below 0.02.

The command is `npm run sim -- --games 2000 --zone-games 500 --length medium --seed-start 1 [--json sim-results/<name>.json]`.
- **Main games.** Game i uses seed `seed-start + i`. Its seats are the three styles plus one more style, chosen and shuffled with a random stream derived from the seed but separate from the game's own, so that seating doesn't depend on the board.
- **Zone games.** For each zone, play `zone-games` games with seat 0 as `{ style: 'builder', onlyZone: zone }` and the other three seats one of each style. The seeds are `seed-start + 100000 + i`.
- **Output.** Print a table of every check with its value, limit and PASS or FAIL, then the average rounds and the total time taken. If `--json` is given, write the summaries and checks there. Exit with code 1 if any check fails, and 2 on an error or bad argument.
- **Parallel games.** Games run in child processes, by default on half the logical processors (`--workers N` overrides). Results don't depend on the number of workers.
- **No data.** A rate with nothing to divide by fails its check. `--zone-games 0` leaves the zone checks out and says so.

- [x] **Step 1: Write the failing tests**

```ts
// tests/sim/metrics.test.ts
const rec = (seats: Style[], winner: number | null, extra: Partial<GameRecord> = {}): GameRecord => ({
  setupCode: 'M3-000001', seats: seats.map(style => ({ style })), winner, reason: winner === null ? 'timeout' : 'target',
  rounds: 40, leaderAtHalf: winner, builds: {}, available: [], ...extra });
it('adjusts style wins for how many seats each style had', () => {
  const S = summarize([
    rec(['hoarder', 'hoarder', 'builder', 'trader'], 0), rec(['hoarder', 'hoarder', 'builder', 'trader'], 1),
    rec(['hoarder', 'builder', 'builder', 'trader'], 1), rec(['hoarder', 'builder', 'builder', 'trader'], 0),
  ]);
  // hoarder: 3 wins / 6 seats = .5; builder: 1 win / 6 seats = 1/6; trader: 0
  expect(S.styleShare.hoarder).toBeCloseTo(0.75); expect(S.styleShare.builder).toBeCloseTo(0.25); expect(S.styleShare.trader).toBe(0);
});
it('measures building usage and share', () => {
  const S = summarize([
    rec(['hoarder', 'builder', 'trader', 'trader'], 0, { available: ['park', 'condo'], builds: { condo: 3 } }),
    rec(['hoarder', 'builder', 'trader', 'trader'], 0, { available: ['park', 'condo'], builds: { condo: 1, park: 1 } }),
  ]);
  expect(S.buildingUsage.park).toBe(0.5); expect(S.buildingUsage.condo).toBe(1); expect(S.buildingShare.condo).toBe(0.8);
});
it('leaves timeouts out of the rates and counts them separately', () => {
  const S = summarize([rec(['hoarder', 'builder', 'trader', 'trader'], null), rec(['hoarder', 'builder', 'trader', 'trader'], 2, { leaderAtHalf: 1 })]);
  expect(S.timeouts).toBe(1); expect(S.halfLeaderWins).toBe(0);
});
it('flags each failing check', () => {
  const S = summarize([rec(['hoarder', 'builder', 'trader', 'trader'], 0)]);
  const checks = checkBalance(S, { res: 0.5, mall: 0.2, ind: 0.2, off: 0.2 });
  expect(checks.find(c => c.name === 'zone focus: res')!.pass).toBe(false);
  expect(checks.find(c => c.name === 'style share: hoarder')!.pass).toBe(false);
});
```

- [x] **Step 2: Run the tests and confirm they fail.** Run `npx vitest run tests/sim/metrics.test.ts`. Expected: FAIL.
- [x] **Step 3: Implement `metrics.ts` and `cli.ts`.** Parse the arguments by hand with `process.argv`.
- [x] **Step 4: Run the tests and confirm they pass.** Run `npx vitest run && npx tsc --noEmit`. Expected: PASS.
- [x] **Step 5: Smoke-run the command.** Run `npm run sim -- --games 40 --zone-games 10`. Expected: the table prints and the process exits 0 or 1. Failing checks are fine at this stage.
- [x] **Step 6: Commit** with `git add src tests && git commit -m "feat: balance metrics and sim command"`.

---

### Task 14: Tune the numbers until the balance checks pass

**Files:**
- Modify: `src/engine/tuning.ts`, `src/engine/buildings.ts`, `src/engine/events.ts`, `src/ai/styles.ts`
- Create: `docs/balance/2026-12-XX-balance-report.md`, using the date of the final run

**Interfaces:** No signature changes. Only numbers in the four tuning files may change. If a check can't pass by changing numbers, stop and report it rather than changing rules.

- [x] **Step 1: Take a baseline.** Run `npm run sim -- --games 2000 --zone-games 500 --json sim-results/baseline.json`. Record the run time. If it is over 15 minutes, first reduce the cost of rival candidate evaluation in `decide` (Task 12, Step 4) and commit that separately.
- [x] **Step 2: Change one knob at a time** for whichever check failed, using the table below. Re-run with `--games 500 --zone-games 150` while iterating, and keep a line per run in the report: the change, then the check values.

| Failing check | Knobs to try first |
|---|---|
| One style above 42% | Narrow its edge in `styles.ts`: Hoarder `buyMargin` or `setBonus`; Builder `horizon`; Trader `envy` or `tradeMargin` |
| One style below 25% | The reverse of the row above for that style |
| A building used in under 10% of games where it's available | Raise its `rentFactor`, cut its `costMult`, or strengthen its effect percentage |
| A building above 20% of placements | The reverse of the row above |
| Zone focus above 40% | Lower that zone's `priceTiers`/`rentFactor` balance, for example its buildings' `rentFactor` |
| Halfway leader wins above 70% | Lower the rent factors at level 3, raise `stationRent`, or make events stronger |
| Timeouts at 2% or more | Raise `rentFactor` at all levels, or lower `targets.medium` |

- [x] **Step 3: Confirm the final run.** Run `npm run sim -- --games 2000 --zone-games 500 --json sim-results/final.json`. Expected: every check PASS and exit code 0.
- [x] **Step 4: Run the short and long lengths.** Run `npm run sim -- --games 500 --zone-games 0 --length short`, then the same with `--length long`. Record the average rounds for each in the report. No pass threshold applies; Plan 2 converts these to minutes.
- [x] **Step 5: Run the full test suite.** Run `npx vitest run && npx tsc --noEmit`. Expected: PASS. Rent tests that pin numbers from Task 4 will fail when `buildings.ts` values change. Update the expected values in those tests to the new numbers, keeping each test's scenario the same.
- [x] **Step 6: Write the balance report.** It records the final value of every check, the average rounds for each length, the changes made and why, and the run time.
- [x] **Step 7: Commit** with `git add src tests docs/balance && git commit -m "balance: tune numbers to pass all simulator checks"`.

---

### Task 15: README and CLAUDE.md

**Files:**
- Create: `README.md`, `CLAUDE.md`

**Interfaces:** None. These are documentation, describing what Tasks 1–14 actually built. Read the code and `docs/balance/` for facts, and don't copy the plan's intentions where the code differs.

`README.md` is written for someone working on the code. It has these sections, in this order:
1. **What this is.** Two or three sentences: a Monopoly-inspired property game against computer rivals, where building choices interact with neighbours. Plan 1 delivers the rules, rivals and balance simulator; the browser screens are Plan 2.
2. **Requirements.** Node 18 or later, and npm.
3. **Getting started.** `npm install`, `npm test`, `npm run typecheck`.
4. **Balance simulator.** `npm run sim` with its flags (`--games`, `--zone-games`, `--length`, `--seed-start`, `--json`), what the checks mean, and that the exit code is 1 when any check fails. Link the latest report in `docs/balance/`.
5. **Project layout.** One line per folder under `src/` (`engine`, `ai`, `sim`) and per key file, taken from the actual tree.
6. **Design documents.** Links to the spec, this plan and the balance report.

`CLAUDE.md` holds the rules future sessions must follow. Each is one line, with a short reason where it isn't obvious:
- The spec (`docs/superpowers/specs/2026-12-16-property-tycoon-design.md`) is the authority; plans argue from it.
- The engine is pure: `applyAction` clones once, and handlers mutate only that draft. `GameState` stays plain JSON, because saving and replaying depend on it.
- All randomness goes through `src/engine/rng.ts`. No `Math.random` under `src/`, because setup codes and replays depend on it.
- Rivals see only `viewFor(state, seat)`: no dice state and no other player's sealed bids, because the spec forbids rivals that appear to cheat.
- Balance numbers live only in `tuning.ts`, `buildings.ts`, `events.ts` and `src/ai/styles.ts`. After changing them, re-run `npm run sim` and update the balance report.
- Original names and wording only; nothing from Monopoly's branding.
- Node 18 is the target, so keep `vitest@^2` and `typescript@^5`; Vite 7 and Vitest 4 need Node 20.
- Work test first. Run `npx vitest run && npx tsc --noEmit` before every commit.
- Use `src/engine/testing.ts` helpers (`testState`, `give`, `place`, `forceDice`) in tests rather than building states by hand.

- [x] **Step 1: Read the actual tree and scripts.** Run `git ls-files src tests docs` and read `package.json` and `src/sim/cli.ts` (for the flags), so that both files describe what exists.
- [x] **Step 2: Write `README.md` and `CLAUDE.md`** with the content above.
- [x] **Step 3: Check every command in them.** Run each command the README names (`npm test`, `npm run typecheck`, and `npm run sim -- --games 20 --zone-games 5`). Expected: they run as described.
- [x] **Step 4: Commit** with `git add README.md CLAUDE.md && git commit -m "docs: README and CLAUDE.md"`.
