# Property Tycoon Plan 2: Browser Screens

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A person can play a whole game against one to three rivals in a browser, from one HTML file that opens by double-clicking. A rough version is playable after Task 5.

**Architecture:** A query module in the engine answers what the screens need to ask (why a move is refused, what a space charges, what a building would change). A session object holds the real `GameState`, applies the human's actions, plays the rivals on a clock and saves after every action. Preact components draw the human's view, `viewFor(state, humanSeat)`, as an SVG board with HTML panels over it.

**Tech Stack:** TypeScript 5 (strict), Preact 10, esbuild (one inlined HTML file), Vitest 2, playwright-core 1.49.1 driving the installed Edge or Chrome.

**Spec:** `docs/superpowers/specs/2026-12-16-property-tycoon-design.md`. The picked look is option C in `docs/superpowers/specs/2026-12-16-board-mockup.html`.

**Status (27 Dec 2026):** Tasks 1 to 5 of 11 are done and reviewed on branch `plan-2-screens`. Next: the user plays the rough version (stopping point 1), then Task 6.

## Global Constraints

- Node 18 is the target. Pin `preact@^10.29`, `preact-render-to-string@^6.8`, `esbuild@^0.28` and `playwright-core@1.49.1` (exact: later versions need Node 20). All but `preact` are devDependencies. Do not use Vite 7 or Vitest 4.
- "Runs entirely on the user's computer in a browser, with no internet or account." The built page makes no network request: no web fonts, CDNs or external images.
- "Compiled into a single page that opens by double-clicking, with no server or install." The output is `dist/property-tycoon.html`, tested over `file://`.
- `src/engine` and `src/ai` use no DOM and no Node APIs, and all their existing rules in `CLAUDE.md` still hold. `src/ui` uses no Node APIs.
- No `Math.random` under `src/`. The only outside randomness is the seed of a new game, from `crypto.getRandomValues` in `src/ui/seed.ts`.
- Components receive only the human's view, never the real state. The session is the only holder of the real state.
- Screens never work out a rule or an amount themselves. They ask `src/engine`.
- Owner and zone are never shown by colour alone: a name in text is always available by pointing at, or focusing, the space.
- Original names, artwork and wording only, with nothing from Monopoly's branding.
- Everything works in a window of 1366 × 650 (a laptop with the browser's own bars showing) and 1920 × 950. No phone layout.
- Player-facing text is plain English in sentence case, with money as `$1,250`.
- Out of scope: sound, difficulty levels, a rotating camera, online play.

## Review Focus

1. **Double-clicking a button.** The second click must not land on whatever button replaces the first, such as buying a lot by double-clicking Roll. Test in Task 5.
2. **A save that is damaged, from another version, or blocked by the browser.** The start screen still opens and says what happened, and the game is playable without saving. Test in Task 3.
3. **Closing the page in the middle of something**: a rival's turn, an auction, a debt. Reopening returns to the same decision with the same dice to come. Test in Task 3.
4. **A roll that crosses a whole split** (12 from space 5). Both sides land on the same space, so the choice must show how the fees on the way differ. Test in Task 2.
5. **A small laptop window with a long property list.** Every button stays reachable and no panel covers another. Test in Task 5, and again in Task 11.

## Decisions this plan makes (the spec leaves them to the builder)

- **Drawing:** SVG, not canvas. The board is under 1,500 shapes, and SVG gives pointing, focus and fading for free.
- **Preact** rather than hand-written DOM updates, because panels hold input (bids, trades) while the game moves on around them.
- **Rivals run on the main thread.** Measured over 12 four-player games: at most 11 ms a decision.
- **No "pass every auction" switch.** Measured: about 22 auctions and 2 or 3 rival offers in a 39-round game, so interruptions are rare enough.
- **Saving happens after every action,** which is stricter than the spec's "after every turn". The save is about 13 KB and includes the dice state, so reloading can't change a roll.
- **Time played** is saved with the game and shown at the end, because the spec wants length in minutes confirmed by play. It adds up the gaps between actions, counting at most 2 minutes for each.
- **The board's far side** is the first split and its near side is the second, as in the mockup. Side A is the outer row.

## Stopping points for the user

Stop and ask the user to play at each of these, then amend the remaining tasks with what they say before carrying on.

1. **After Task 5: the rough version.** Whole games are playable with plain blocks. It has no building previews, no animation, and no way to *make* a trade offer (rivals' offers can be answered). Ask: does the tilted board read well, is it clear what to do, is it fun?
2. **After Task 9: the look.** Ask: can they tell the 16 buildings apart, and does the city feel like it grows?
3. **After Task 11: length.** Ask for the time played from one or two medium games. If it is far from 45 minutes, propose new targets. Changing targets needs a simulator run (see `CLAUDE.md`).

## File Structure

```
scripts/build.mjs          bundles src/ui into dist/property-tycoon.html
tsconfig.json              engine, ai, sim and their tests (no DOM types)
tsconfig.ui.json           src/ui, tests/ui, tests/browser (DOM types, JSX)
vitest.config.ts           everything except tests/browser
vitest.browser.config.ts   tests/browser only
src/engine/
  query.ts        what the screens ask: space details, options, previews
  refusals.ts     readable reasons for illegal actions
src/ui/
  main.tsx        mounts the app with the real clock and storage
  app.tsx         start, game or result screen
  seed.ts         seed for a new game
  session.ts      holds the real state; human actions, rivals, saving
  storage.ts      save file and settings
  changes.ts      what happened between two states
  pacing.ts       how long each change is shown
  theme.ts        zone and player colours, money format
  styles.css
  screens/        start.tsx, game.tsx, result.tsx
  board/          geometry.ts, board.tsx, shapes.ts, solids.tsx, pawns.tsx
  panels/         race.tsx, moves.tsx, turn.tsx, side-choice.tsx, buy.tsx, auction.tsx,
                  debt.tsx, offer.tsx, space-card.tsx, build.tsx, property-list.tsx, trade.tsx
tests/engine/query.test.ts, refusals.test.ts
tests/ui/                  pure modules, and components rendered to text
tests/browser/             harness.ts and tests that drive the built page
```

---

### Task 1: The single page, with a start screen

**Files:**
- Create: `scripts/build.mjs`, `tsconfig.ui.json`, `vitest.config.ts`, `vitest.browser.config.ts`, `src/ui/main.tsx`, `src/ui/app.tsx`, `src/ui/seed.ts`, `src/ui/theme.ts`, `src/ui/styles.css`, `src/ui/screens/start.tsx`, `tests/browser/harness.ts`
- Modify: `package.json`, `tsconfig.json`, `CLAUDE.md`
- Test: `tests/ui/start.test.tsx`, `tests/browser/page.test.ts`

**Interfaces:**
- Consumes: `encodeSetup`, `decodeSetup`, `GameSetup` from `src/engine/setup.ts`
- Produces:
  - `freshSeed(): number` in `seed.ts`: `crypto.getRandomValues(new Uint32Array(1))[0]! % 36 ** 6`
  - `setupFrom(form: { rivals: 1 | 2 | 3; length: GameLength; code: string }, seed: number): GameSetup | null` in `start.tsx`. An empty code uses the form and the seed; otherwise the code alone decides; null when the code is invalid.
  - `StartScreen(props: { onStart(setup: GameSetup): void })`. Task 5 adds props.
  - `money(n: number): string` in `theme.ts`: `money(1250) === '$1,250'`, `money(-40) === '-$40'`
  - `ZONE_COLOURS` and `ZONE_NAMES`, keyed `res | mall | ind | off | mixed`, and `playerColour(player: PlayerState): string`. Copy the values from the mockup's `ZONES` and `PLAYERS`; rivals are coloured by style.
  - `openPage(opts?: { width?: number; height?: number; storage?: Record<string, string> }): Promise<{ page: Page; errors: string[]; requests: string[]; close(): Promise<void> }>` in `harness.ts`. It opens the built file over `file://`, puts `storage` into `localStorage` before the page's own script runs on the first load only (a reload must see what the game saved), and collects page errors and any request that isn't `file:` or `data:`.

- [x] **Step 1: Set up the tools.**
  - Install the pinned packages. Scripts: `"build": "node scripts/build.mjs"`, `"typecheck": "tsc --noEmit && tsc --noEmit -p tsconfig.ui.json"`, `"test:browser": "npm run build && vitest run --config vitest.browser.config.ts"`.
  - `tsconfig.json` keeps `lib: ["ES2022"]` and excludes `src/ui`, `tests/ui` and `tests/browser`, so that DOM use in the engine still fails to compile. `tsconfig.ui.json` extends it with `lib: ["ES2022", "DOM", "DOM.Iterable"]`, `jsx: "react-jsx"` and `jsxImportSource: "preact"`, and includes those three folders. It must set its own `exclude`, or it inherits the one that leaves them out.
  - Both Vitest configs set `esbuild: { jsx: 'automatic', jsxImportSource: 'preact' }`.
  - `build.mjs` bundles `src/ui/main.tsx` as `iife`, `platform: 'browser'`, `target: 'es2022'`, minified, `write: false`. It writes one HTML file holding `styles.css` in a `<style>`, `<div id="app">`, and the script inline after it, with `<html lang="en">`, a UTF-8 charset and the title "Property Tycoon".
  - The harness launches `channel: 'msedge'` and falls back to `'chrome'`. Tests that wait on the game's timers use Playwright's `page.clock` to move time on, rather than waiting in real time. If neither is installed it throws "Browser tests need Edge or Chrome installed".

- [x] **Step 2: Write the failing tests**

```tsx
// tests/ui/start.test.tsx
it('uses the form and the fresh seed when no code is typed', () => {
  expect(setupFrom({ rivals: 2, length: 'short', code: '  ' }, 77)).toEqual({ seed: 77, rivals: 2, length: 'short' });
});
it('lets a typed code decide everything', () => {
  const code = encodeSetup({ seed: 5, rivals: 3, length: 'long' });
  expect(setupFrom({ rivals: 1, length: 'short', code: code.toLowerCase() }, 77)).toEqual({ seed: 5, rivals: 3, length: 'long' });
});
it('refuses a code it cannot read', () => expect(setupFrom({ rivals: 1, length: 'short', code: 'M3-??' }, 77)).toBeNull());

// tests/browser/page.test.ts
it('opens from disk without errors or network requests', async () => {
  const { page, errors, requests, close } = await openPage();
  expect(await page.getByRole('heading', { name: 'Property Tycoon' }).isVisible()).toBe(true);
  expect(await page.getByLabel('3 rivals').isChecked()).toBe(true);
  expect(await page.getByLabel('Medium').isChecked()).toBe(true);
  expect(errors).toEqual([]); expect(requests).toEqual([]); await close();
});
it('explains an unreadable setup code', async () => {
  const { page, close } = await openPage();
  await page.getByLabel('Setup code (optional)').fill('nonsense');
  await page.getByRole('button', { name: 'Start game' }).click();
  expect(await page.getByText("That setup code isn't valid. It looks like M3-00ABCD.").isVisible()).toBe(true); await close();
});
```

- [x] **Step 3: Run them and see them fail.** Run `npx vitest run tests/ui` and `npm run test:browser`. Expected: FAIL, the modules don't exist.

- [x] **Step 4: Implement.** The start screen has radio groups for 1, 2 or 3 rivals (3 by default) and for length, labelled "Short", "Medium" and "Long" with "about 25, 45 and 75 minutes" beside them, the optional code, and "Start game". Until Task 5, starting shows the setup code in place of the game.

- [x] **Step 5: Update `CLAUDE.md`.** Replace the `npx tsc --noEmit` command in the pre-commit rule with `npm run typecheck`. Add three rules: a commit that touches `src/ui` also needs `npm run test:browser` to pass; the only outside randomness is `src/ui/seed.ts`; `playwright-core` stays at 1.49.1 for Node 18.

- [x] **Step 6: Run everything.** `npx vitest run`, `npm run typecheck`, `npm run test:browser`. Expected: all pass, and `dist/` holds exactly one file.

- [x] **Step 7: Commit** as `feat: single-page build with a start screen`.

---

### Task 2: What the screens ask the engine

**Files:**
- Create: `src/engine/query.ts`, `src/engine/refusals.ts`
- Modify: `src/engine/rent.ts`, `src/engine/trade.ts` (`describeSide`)
- Test: `tests/engine/query.test.ts`, `tests/engine/refusals.test.ts`, `tests/engine/trade.test.ts`

**Interfaces:**
- Consumes: `isLegal`, `walk`, `rentFor`, `lotRent`, `passingFee`, `liquidationValue`, `mortgageValue`, `unmortgageCost`, `sellBackPerLevel`
- Produces:

```ts
// rent.ts
// RentBreakdown['modifiers'] items gain `from: number[]`: the space ids causing it, empty for a city-wide effect
export function spaceIncome(s: GameState, spaceId: number): number;   // what turnIncome now sums

// refusals.ts
export function refusal(s: GameState, actor: PlayerId, a: Action): string | null;   // isLegal, in words for the player

// query.ts
export interface SpaceInfo {
  id: number; name: string; kind: SpaceKind; zone: Zone | 'mixed' | null;
  district: { name: string; lotIds: number[] } | null;
  price: number; owner: PlayerId | null; mortgaged: boolean;
  building: { id: BuildingId; name: string; description: string; level: 1 | 2 | 3 } | null;
  charge: number;                 // what landing costs a rival now; for an unowned lot, what it would charge as it stands; 0 for an unowned station
  rent: RentBreakdown | null;     // lots only
  stationRents: number[] | null;  // stations only: for 1 to 4 owned, with the city event applied
  income: number; fee: number;    // per turn; per rival passing by
}
export function spaceInfo(s: GameState, spaceId: number): SpaceInfo;

export interface SideOption {
  side: Side; zone: Zone; path: number[]; landing: number; passesGo: boolean;
  fees: number; rent: number; owner: PlayerId | null;
  price: number | null;           // set when the landing space can be bought
}
export function sideOptions(s: GameState): [SideOption, SideOption];   // chooseSide phase only; throws otherwise

export interface MoneyOption { action: Extract<Action, { type: 'sell' | 'mortgage' | 'unmortgage' }>; amount: number; refusal: string | null }
export function moneyOptions(s: GameState, p: PlayerId, spaceId: number): MoneyOption[];   // amount is the change in cash, so negative for unmortgage

export interface Debt { amount: number; reason: string; to: PlayerId | null; cash: number; short: number; canRaise: number }
export function debtOf(s: GameState): Debt | null;   // the first queued payment, or null outside the pay phase
```

`moneyOptions` lists only what makes sense for the space: sell when it has a building, mortgage when it is empty and unmortgaged, unmortgage when it is mortgaged, and nothing for a space the player doesn't own. `short` is never below 0, and `canRaise` is `liquidationValue`.

`refusal` turns each engine reason into these words. Leave the engine's own strings alone, as tests depend on them. An unlisted reason throws, so that a new one can't reach the player unnoticed.

| Engine reason | Text |
|---|---|
| `game over` | The game is over. |
| `not your turn` | It isn't your turn. |
| `… is not allowed in the … phase` | You can't do that right now. |
| `not enough cash`; `cash` when paying | You don't have enough cash. |
| `cash` when trading | Someone in this trade doesn't have that much cash. |
| `can still pay` | You can still raise enough to pay. |
| `the minimum bid is $10` | The lowest bid is $10. |
| `not owner`, `not owner: that space cannot be mortgaged` | That space isn't yours. |
| `not owner` when trading | One of those spaces has changed hands. |
| `there is no building to sell` | There's no building to sell. |
| `already mortgaged` | It's already mortgaged. |
| `the lot has a building` | Sell the building first. |
| `not mortgaged` | It isn't mortgaged. |
| `mortgaged` | Lift the mortgage first. |
| `a station cannot be built on` | You can't build on a station. |
| `wrong zone for this lot` | That building belongs in another zone. |
| `that building is not available in this city` | That building isn't available in this game. |
| `sell first: a different building is there` | Sell the current building first. |
| `already at max level` | It's already at the top level. |
| `level 3 needs the whole district` | Level 3 needs the whole district. |
| `one build per turn` | You've already built this turn. |
| `no such player`, `same player`, `you can only offer on your own behalf` | Choose someone to trade with. |
| `bankrupt` | That player is out of the game. |
| `space listed twice` | A space can only be traded once. |
| `has a building` | Sell the building before trading the lot. |
| `empty` | Add something to the trade first. |
| `limit` | Only one offer is allowed each lap. |

- [x] **Step 1: Write the failing tests** (all on `testState()`)

```ts
it('names the neighbours behind a rent', () => {
  const s = testState(); give(s, 1, 9, 'apartments', 2); give(s, 1, 8, 'townhouses', 1);
  const info = spaceInfo(s, 9);
  expect(info).toMatchObject({ zone: 'res', owner: 1, charge: 96, building: { id: 'apartments', level: 2 } });
  expect(info.rent!.modifiers).toEqual([{ source: 'Apartments', pct: 0.2, from: [8] }]);
});
it('shows what an unowned lot and station would charge', () => {
  const s = testState(); setEvent(s, 'transitFestival');
  expect(spaceInfo(s, 9).charge).toBe(10); expect(spaceInfo(s, 2).stationRents).toEqual([30, 60, 120, 240]);
});
it('a mortgaged lot charges nothing', () => { /* give(s, 1, 9); mortgaged = true */ expect(spaceInfo(s, 9).charge).toBe(0); });
it('adds up to the same income as before', () => { /* one of each industrial building for seat 1, two malls in the city */
  expect(s.board.spaces.filter(x => s.holdings[x.id]!.owner === 1).reduce((n, x) => n + spaceIncome(s, x.id), 0)).toBe(turnIncome(s, 1)); });

it('Review Focus 4: tells the sides apart when a roll crosses the whole split', () => {
  const s = testState(); place(s, 0, 5); give(s, 1, 18, 'foodCourt', 2);
  s.turn.dice = [6, 6]; s.phase = { kind: 'chooseSide', dice: [6, 6], split: 1, landing: { A: 25, B: 25 } };
  const [a, b] = sideOptions(s);
  expect(a).toMatchObject({ side: 'A', zone: 'res', landing: 25, fees: 0, price: 200, passesGo: false });
  expect(b).toMatchObject({ side: 'B', zone: 'mall', landing: 25, fees: 20, price: 200 }); expect(b.path).toHaveLength(12);
});
it('prices every way to raise or spend cash on a space', () => {
  const s = testState(); s.phase = { kind: 'manage' }; give(s, 0, 2); give(s, 0, 9, 'townhouses', 1);
  expect(moneyOptions(s, 0, 2)).toEqual([{ action: { type: 'mortgage', spaceId: 2 }, amount: 100, refusal: null }]);
  expect(moneyOptions(s, 0, 9)).toEqual([{ action: { type: 'sell', spaceId: 9 }, amount: 25, refusal: null }]);
  s.holdings[2]!.mortgaged = true; s.players[0]!.cash = 50;
  expect(moneyOptions(s, 0, 2)).toEqual([{ action: { type: 'unmortgage', spaceId: 2 }, amount: -110, refusal: "You don't have enough cash." }]);
  expect(moneyOptions(s, 1, 2)).toEqual([]);
});
it('describes a debt', () => {
  /* seat 0 has $120 and station 2; owes seat 1 $300 rent; pay phase */
  expect(debtOf(s)).toEqual({ amount: 300, reason: 'rent', to: 1, cash: 120, short: 180, canRaise: 100 });
});
```

  - `refusals.test.ts`: an `it.each` with one row for every line of the table, each reaching the reason through a real state and action, plus `an unlisted reason throws`.
  - `trade.test.ts`: an offer of spaces 1, 2 and $50 for space 9 logs "Old Town 1, North Station and $50".

- [x] **Step 2: Run them and see them fail.** `npx vitest run tests/engine`. Expected: FAIL, modules missing.
- [x] **Step 3: Record the simulator's results before the change.** `npm run sim -- --games 60 --zone-games 10 --json sim-results/p2-before.json`. It may exit 1, as small runs fail checks by chance.
- [x] **Step 4: Implement** the signatures above.
- [x] **Step 5: Prove the rivals are unaffected.** Run the same command into `sim-results/p2-after.json`. Expected: identical apart from any run time.
- [x] **Step 6: Run** `npx vitest run` and `npm run typecheck`. Expected: PASS.
- [x] **Step 7: Commit** as `feat: engine queries and readable refusals for the screens`.

---

### Task 3: The session: playing, rivals and saving

**Files:**
- Create: `src/ui/session.ts`, `src/ui/storage.ts`
- Test: `tests/ui/session.test.ts`, `tests/ui/storage.test.ts`

**Interfaces:**
- Consumes: `refusal` (Task 2), `applyAction`, `actorOf`, `decide`, `weightsFor`, `viewFor`
- Produces:

```ts
// storage.ts
export interface SaveFile { format: 1; state: GameState; playedMs: number }
export type Loaded = { kind: 'none' } | { kind: 'ok'; file: SaveFile } | { kind: 'unreadable' };
export type Store = Pick<Storage, 'getItem' | 'setItem'>;
export const SAVE_KEY = 'property-tycoon:save';
export function loadGame(store: Store): Loaded;                    // never throws
export function saveGame(store: Store, file: SaveFile): boolean;   // false when the browser refuses

// session.ts
export interface Clock { now(): number; after(ms: number, run: () => void): () => void }   // `after` returns a cancel
export interface SessionDeps { clock: Clock; save(file: SaveFile): boolean }
export interface Snapshot {
  view: GameState;                // viewFor(state, humanSeat)
  yourMove: boolean;              // the human is the actor and nothing is still being shown
  playedMs: number; saving: boolean; error: string | null;
  reply: { from: PlayerId; accepted: boolean; text: string } | null;   // the last rival answer to the human's offer; cleared by the human's next action
}
export interface Session {
  snapshot(): Snapshot;           // the same object until something changes
  subscribe(run: () => void): () => void;
  act(a: Action): string | null;  // null when done, otherwise the refusal
  stop(): void;                   // cancels anything scheduled
}
export function createSession(file: SaveFile, deps: SessionDeps): Session;
```

For now every rival action follows the one before it after a flat `RIVAL_DELAY_MS = 400`. Task 7 replaces that.

- [x] **Step 1: Write the failing tests.** `fakeClock()` keeps scheduled calls in a list, and `run()` fires them in time order.

```ts
it('applies a legal action, saves it and tells its subscribers', …  // file.state deep-equals the real state; subscriber called
it('returns the refusal and changes nothing for an illegal action', …  // buy in the roll phase -> "You can't do that right now."
it('plays the rivals until the human must decide', …  // testState with seat 1 to roll; clock.run() ends with yourMove true
it('refuses the human while a rival is acting', …  // act({type:'roll'}) on seat 1's turn -> "It isn't your turn.", state unchanged
it('hides sealed bids and the dice state', …  // auction with bids { 1: 60 }: view.phase.bids has no 1; view.rng.s is 0
it('reports a rival answer to your offer', …  // reply.from 1, text "That isn't worth it to me."
it('counts at most two minutes between actions as play', …  // gaps of 30 s and 10 min -> playedMs 150_000
it('keeps going when saving fails', …  // save returns false: act still works, snapshot().saving is false
it('stops cleanly when a rival fails', …  // decide mocked to throw: error is "A rival got stuck, so this game can't go on. Setup code: M3-000001.", nothing further scheduled
it('stop() cancels the next rival action', …
describe('Review Focus 3: reopening part-way through', () => {
  it.each(['roll', 'auction', 'pay', 'a rival turn'])('continues the same game from: %s', …
  // createSession(JSON.parse(JSON.stringify(saved))) and the uninterrupted session, given the same human actions, end in equal states
});
describe('Review Focus 2: bad saves', () => {
  it.each([
    ['nothing saved', null, 'none'], ['not JSON', '{oops', 'unreadable'], ['another format', '{"format":2}', 'unreadable'],
    ['another state version', withVersion(2), 'unreadable'], ['holdings cut short', withHoldings(47), 'unreadable'], ['unknown phase', withPhase('nap'), 'unreadable'],
  ])('%s', (_, text, kind) => expect(loadGame(storeWith(text)).kind).toBe(kind));
  it('a store that throws reads as none, and saving returns false', …
});
```

  Write each body out in full; the comment on each line fixes its state and its expectation.

- [x] **Step 2: Run them and see them fail.** `npx vitest run tests/ui`. Expected: FAIL.
- [x] **Step 3: Implement.** `loadGame` checks `format`, `state.version`, 48 spaces, 48 holdings, 2 to 4 players, `humanSeat === 0`, a numeric `playedMs` and a known phase kind. It never deletes a save it can't read.
- [x] **Step 4: Run** `npx vitest run` and `npm run typecheck`. Expected: PASS.
- [x] **Step 5: Commit** as `feat: game session with rivals, saving and resuming`.

---

### Task 4: The board, with plain blocks

**Files:**
- Create: `src/ui/board/geometry.ts`, `src/ui/board/board.tsx`, `src/ui/board/solids.tsx`, `src/ui/board/pawns.tsx`
- Test: `tests/ui/geometry.test.ts`, `tests/ui/board.test.tsx`, `tests/browser/board.test.ts`

**Interfaces:**
- Consumes: `segmentOf`, `spaceInfo`, `playerColour`, `ZONE_COLOURS`
- Produces:

```ts
// geometry.ts, in the mockup's units: a 1000 × 530 view box, tiles 38 wide and 19 deep from centre to corner
export const VIEW = { width: 1000, height: 530 };
export function tileOf(id: number): { x: number; y: number };                      // grid position, gaps beside the roads included
export function project(x: number, y: number, z?: number): { x: number; y: number };
export function depthOf(id: number): number;                                       // larger is nearer the viewer
export function drawOrder(): number[];                                             // all 48 ids, far to near
// solids.tsx
export type Solid = { kind: 'box'; x: number; y: number; w: number; d: number; z: number; h: number; colour: string };   // x, y, w, d in tile units; z, h in pixels
export function Solids(props: { at: { x: number; y: number }; solids: Solid[] }): VNode;
// board.tsx
export interface BoardProps { view: GameState; selected: number | null; highlights: number[]; onSelect(id: number): void; onPoint(id: number | null): void }
export function Board(props: BoardProps): VNode;
```

Grid positions before gaps, with `pos` from `segmentOf`: first road `(0, 7 - pos)`, first split `(pos + 1, A ? 0 : 1)`, second road `(9, pos)`, second split `(8 - pos, A ? 7 : 6)`. The gaps add 0.4 to x beyond column 0, and 0.4 more beyond column 8. `project` is the mockup's `P`: `x: 447 + (x - y) * 38`, `y: 130 + (x + y) * 19 - z`.

- [x] **Step 1: Write the failing tests**

```ts
it('places the corners as in the mockup', () => {
  expect(tileOf(0)).toEqual({ x: 0, y: 7 }); expect(tileOf(8)).toEqual({ x: 1.4, y: 0 }); expect(tileOf(16)).toEqual({ x: 1.4, y: 1 });
  expect(tileOf(24)).toEqual({ x: 9.8, y: 0 }); expect(tileOf(32)).toEqual({ x: 8.4, y: 7 }); expect(tileOf(47)).toEqual({ x: 1.4, y: 6 });
});
it('gives every space its own tile inside the view', …      // 48 distinct positions; all projected corners within VIEW
it('puts the two sides of a split next to each other', …    // for p in 0..7: |y(8+p) - y(16+p)| = 1 and same x; likewise 32+p and 40+p
it('draws far tiles before near ones', …                    // depthOf never falls along drawOrder()
// board.test.tsx, rendered to text
it('names every space for screen readers, with owner and building', …
  // give(s, 1, 9, 'condo', 2): aria-label "Willow Close 2, Residential, owned by The Hoarder, Condo tower level 2"
  // space 10: "Willow Close 3, Residential, for sale at $100"; space 0: "GO"
it('shows no pawn for a bankrupt player', …
// board browser test: clicking and focusing each of the 48 tiles reaches onSelect and onPoint with its own id
```

- [x] **Step 2: Run them and see them fail.**
- [x] **Step 3: Implement.** Take colours, ground, central park and tile styling from the mockup's option C. Every tile is a focusable `<g role="button">` that Enter or Space selects. An owned tile has the owner's strip on its near edge. A mortgaged tile is hatched. GO, stations and City Hall carry "GO", "T" and "?". Buildings are one box in the zone's `bld` colour, 13, 27 or 48 pixels high for levels 1 to 3. Pawns sharing a tile spread out so that all four are visible. The selected tile and the highlighted tiles have different outlines. Buildings ignore the pointer, so that a tile behind one can still be pointed at.
- [x] **Step 4: Look at it.** Screenshot a mid-game state at 1366 × 650 and 1920 × 950, and compare it with the mockup. Fix anything cut off or drawn in the wrong order. Name the screenshots in the report.
- [x] **Step 5: Run** `npx vitest run`, `npm run typecheck` and `npm run test:browser`. Expected: PASS.
- [x] **Step 6: Commit** as `feat: tilted board with plain blocks`.

---

### Task 5: Every decision, and the rough playable version

**Files:**
- Create: `src/ui/screens/game.tsx`, `src/ui/screens/result.tsx`, and in `src/ui/panels/`: `race.tsx`, `moves.tsx`, `turn.tsx`, `side-choice.tsx`, `buy.tsx`, `auction.tsx`, `debt.tsx`, `offer.tsx`, `space-card.tsx`, `property-list.tsx`
- Modify: `src/ui/app.tsx`, `src/ui/main.tsx`, `src/ui/screens/start.tsx`, `src/ui/styles.css`, `README.md`
- Test: `tests/ui/panels.test.tsx`, `tests/browser/play.test.ts`

**Interfaces:**
- Consumes: `Session`, `Snapshot`, `loadGame`, `saveGame`, `Board`, and every query from Task 2
- Produces:
  - `type Act = (a: Action) => void`
  - `TurnPanel(props: { view: GameState; act: Act; onSelect(id: number): void })`, which picks the panel for `view.phase`
  - `SpaceCard(props: { view: GameState; spaceId: number; act: Act })`
  - `StartScreen` gains `saved: Loaded`, `onContinue(): void`
  - `ResultScreen(props: { view: GameState; playedMs: number; onNewGame(): void })`
  - `ActionButton(props: { onClick(): void; disabled?: boolean; children })`, used for every button that changes the game. It ignores clicks for 300 ms after it first appears.

What each phase shows when it is the human's move. Amounts come from the queries, and a refused action is disabled with its refusal beside it.

| Phase | Panel |
|---|---|
| `roll` | "Your turn." **Roll dice** |
| `chooseSide` | "You rolled 6. Which way?" One button per side: zone, landing space, then "Pay $40 rent to The Builder", "For sale at $120", "Your own space" or "City event"; "plus $20 in fees on the way"; "Collect $400 at GO". Both landing spaces are highlighted. |
| `buy` | Name, price, what it charges now, your cash. **Buy for $120**, **Send to auction**. When short: "You can mortgage your other spaces first: choose one on the board." |
| `auction` | Name, list price, your cash, "Bids are secret. The highest wins and ties go to whoever bid first." A bid field in steps of $10. **Bid**, **Pass** |
| `pay` | "You owe The Trader $300 rent. You're $180 short." The property list with sell and mortgage amounts. **Pay $300**, and **Declare bankruptcy** only when it is legal. |
| `trade` | "The Trader offers you North Station and $50 for Old Town 1." **Accept**, **Reject** |
| `manage` | "Build, or manage your spaces." **End turn** |
| anything, not the human's move | Whose move it is |

- `RacePanel`: "Race to $10,000", each player's name, bar and net worth, the human's cash, the round, and the active event with its text and the rounds left.
- `MovesPanel`: the last 8 log lines, with everything since the human's last turn marked as new.
- `SpaceCard`: name, zone, district, owner, building, and rent with each reason ("+20% North Station"). For the human's own space it adds the money options and a plain list of what can be built, with costs. Task 6 replaces that list.
- `PropertyList`: the human's spaces by district. Choosing one selects it on the board.

- [x] **Step 1: Write the failing tests**
  - `panels.test.tsx`: one test for each row of the table, rendering `TurnPanel` to text from a `testState()` in that phase and asserting the quoted words. Also: `Declare bankruptcy` is absent when `canRaise` covers the debt and present when it doesn't; `Pay $300` is disabled at $299 and enabled at $300; the bid field refuses $5, $15 and more than the player's cash.
  - `play.test.ts`:

```ts
it('plays a whole short game by clicking', …)
  // setup code S1-000005; seeded choices among the enabled buttons, preferring Roll, Buy, End turn; ends on the result screen with no page errors
it('Review Focus 1: a double-click on Roll takes no second decision', …)
  // save with forcedDice [1, 2] from GO: dblclick Roll -> the buy panel for the landing space shows, and it is still unowned
it('Review Focus 5: every button is reachable in a small window', …)
  // 1366 × 650, the human owning 20 spaces, in each phase: every enabled button is inside the window, or inside a panel that scrolls to it,
  // is not covered at its centre, and no two panels overlap
it('continues a saved game after closing the page', …)      // same round, cash and panel
it('asks before replacing a game in progress', …)           // "Start a new game? This replaces your game in round 12."
it('says when a save cannot be opened', …)                  // "Your saved game couldn't be opened. You can start a new one."
it('says when the browser is not saving', …)                // setItem throws: "This browser isn't saving your game. Keep this page open."
```

- [x] **Step 2: Run them and see them fail.**
- [x] **Step 3: Implement.** Panels sit over the board's empty corners as in the mockup: race at the top left, the turn panel at the top right, moves at the bottom left, the space card and property list at the bottom right. A **Menu** button returns to the start screen, where **Continue** shows the round and the human's net worth. A finished game goes to the result screen. For now that shows who won and how, the final net worths, the rounds and the time played.
- [x] **Step 4: Update `README.md`** with how to build and open the game, and say that it is a rough version.
- [x] **Step 5: Play one short game yourself** through the browser harness, looking at screenshots at each kind of decision. Fix anything unclear or cut off.
- [x] **Step 6: Run** `npx vitest run`, `npm run typecheck` and `npm run test:browser`. Expected: PASS.
- [x] **Step 7: Commit** as `feat: rough playable version`.
- [ ] **Step 8: Stop.** This is stopping point 1. Give the user the full path of `dist/property-tycoon.html` and the questions above.

---

### Task 6: Build previews, and seeing past tall buildings

**Files:**
- Create: `src/ui/panels/build.tsx`
- Modify: `src/engine/query.ts`, `src/ui/panels/space-card.tsx`, `src/ui/board/geometry.ts`, `src/ui/board/board.tsx`
- Test: `tests/engine/query.test.ts`, `tests/ui/build.test.tsx`, `tests/ui/geometry.test.ts`, `tests/browser/board.test.ts`

**Interfaces:**
- Produces:

```ts
// query.ts
export interface Shift { spaceId: number; owner: PlayerId | null; before: number; after: number }
export interface BuildOption {
  building: BuildingId; name: string; description: string; level: 1 | 2 | 3; cost: number; refusal: string | null;
  rent: { before: number; after: number }; income: { before: number; after: number }; fee: { before: number; after: number };
  rentShifts: Shift[]; incomeShifts: Shift[];   // every other space in the city it would change, by id
}
export function buildOptions(s: GameState, p: PlayerId, spaceId: number): BuildOption[];
// geometry.ts
export function blockers(s: GameState, id: number): number[];   // spaces whose building is drawn over this tile
```

An empty lot offers every available building its zone allows. A built lot offers only its next level, and nothing at level 3. Previews are worked out even when the build is refused, so that the player can see what they are saving for. Rents before and after are `spaceInfo(...).charge`.

- [ ] **Step 1: Write the failing tests**

```ts
it('shows what a factory does to its neighbours', () => {
  const s = testState(); s.phase = { kind: 'manage' }; give(s, 0, 33); give(s, 1, 41, 'smallOffice', 1);
  expect(buildOptions(s, 0, 33).find(o => o.building === 'factory')).toMatchObject({
    level: 1, cost: 80, refusal: null, rent: { before: 10, after: 10 }, income: { before: 0, after: 7 },
    rentShifts: [{ spaceId: 41, owner: 1, before: 40, after: 34 }], incomeShifts: [] });
});
it('shows effects across the city', () => {
  const s = testState(); s.phase = { kind: 'manage' }; give(s, 0, 17); give(s, 1, 35, 'warehouse', 2);
  expect(buildOptions(s, 0, 17).find(o => o.building === 'cornerShops')!.incomeShifts).toEqual([{ spaceId: 35, owner: 1, before: 6, after: 8 }]);
});
it('previews exactly what building then does', …)
  // over 30 seeded rival-only games, at every build a rival makes: the option's cost, rent, income and shifts equal the real difference applyAction makes
it('offers only the next level of what is there, and nothing at level 3', …)
it('still previews a building the player cannot afford', …)      // refusal set, numbers present
it('finds the buildings in front of a tile', …)                  // level 3 on 19 blocks 10; an empty 19 blocks nothing; nothing farther away than the tile ever blocks it
// build.test.tsx: "Rent $10 → $10", "Income $0 → $7 a turn", "The Hoarder's Tower Plaza 2: rent $40 → $34"
// browser: pointing at tile 10 fades the building on 19 to an opacity of 0.25 or less, and leaving restores it
```

- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** `blockers` compares each nearer building's outline (its footprint raised to its height) with the tile's diamond. While an option is pointed at or focused, the board highlights every space in its shifts. The space card also follows the pointer, returning to the selected space when the pointer leaves the board.
- [ ] **Step 4: Run** `npx vitest run`, `npm run typecheck` and `npm run test:browser`. Expected: PASS.
- [ ] **Step 5: Commit** as `feat: build previews and fading buildings`.

---

### Task 7: Watching the rivals play

**Files:**
- Create: `src/ui/changes.ts`, `src/ui/pacing.ts`
- Modify: `src/ui/session.ts`, `src/ui/storage.ts`, `src/ui/board/pawns.tsx`, `src/ui/board/board.tsx`, `src/ui/panels/turn.tsx`, `src/ui/screens/game.tsx`
- Test: `tests/ui/changes.test.ts`, `tests/ui/pacing.test.ts`, `tests/ui/session.test.ts`, `tests/browser/play.test.ts`

**Interfaces:**
- Produces:

```ts
// changes.ts
export type Change =
  | { kind: 'rolled'; player: PlayerId; dice: [number, number] } | { kind: 'moved'; player: PlayerId; path: number[] }
  | { kind: 'cash'; player: PlayerId; amount: number } | { kind: 'owner'; spaceId: number; owner: PlayerId | null }
  | { kind: 'building'; spaceId: number; from: number; to: number } | { kind: 'mortgage'; spaceId: number; mortgaged: boolean }
  | { kind: 'event'; id: EventId | null } | { kind: 'turn'; player: PlayerId } | { kind: 'bankrupt'; player: PlayerId } | { kind: 'over' };
export function changesBetween(before: GameState, a: Action, after: GameState): Change[];   // in the order listed above
// pacing.ts
export type Speed = 'normal' | 'fast';
export function showFor(changes: Change[], speed: Speed): number;   // milliseconds
// storage.ts
export interface Settings { speed: Speed }
export function loadSettings(store: Store): Settings;   // normal when missing or unreadable
export function saveSettings(store: Store, settings: Settings): boolean;
// session.ts: Snapshot gains `changes: Change[]` (from the latest action) and `speed: Speed`; Session gains
setSpeed(speed: Speed): void;
skip(): void;   // plays on at once until the human must decide or the game ends
```

Normal speed in milliseconds: 500 for a roll, 70 for each step moved, 1,200 for a drawn event or a bankruptcy, 500 if anything was bought, built, sold, mortgaged or traded, 150 as a minimum. Different kinds add up. Fast is 0.35 of that, rounded. The state and the save move on at once; only the next step waits. `yourMove` stays false until the showing is over, for the human's own actions too.

- [ ] **Step 1: Write the failing tests**
  - `changes.test.ts`: one test per kind. Also `a side choice moves along the chosen side` (12 from space 5 on side B gives a path through 16 to 23), and `no change is missed`: across a whole seeded game, applying each step's changes to a plain summary (positions, cash, owners, levels, mortgages) reproduces the next state's summary.
  - `pacing.test.ts`: a roll and 7 steps is 990 normally and 347 on fast; an action with no changes is 150.
  - `session.test.ts`: `skip` reaches the human's next decision without the clock; `skip` stops at a rival's offer to the human and at an auction; a rival turn averages under 2,500 ms at normal speed over 5 seeded games; changing speed takes effect from the next step.
  - `play.test.ts`: the speed choice survives reopening the page; with `prefers-reduced-motion` pawns jump instead of stepping.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** Pawns step along the path, dice faces show in the turn panel, money changes float beside the names in the race panel, and buildings rise into place. An animation is only decoration: if a new state arrives part-way, everything jumps to where it belongs. While rivals play, the turn panel shows whose turn it is, **Skip to my move** and the speed choice, "Normal" or "Fast".
- [ ] **Step 4: Watch a few rounds** through the browser harness, with screenshots during a move, a purchase and an event.
- [ ] **Step 5: Run** `npx vitest run`, `npm run typecheck` and `npm run test:browser`. Expected: PASS.
- [ ] **Step 6: Commit** as `feat: show rival turns with speed and skip`.

---

### Task 8: Making trade offers

**Files:**
- Create: `src/ui/panels/trade.tsx`
- Modify: `src/engine/query.ts`, `src/ui/panels/turn.tsx`, `src/ui/panels/offer.tsx`, `src/ui/panels/debt.tsx`, `src/ui/screens/game.tsx`
- Test: `tests/engine/query.test.ts`, `tests/ui/trade.test.tsx`, `tests/browser/play.test.ts`

**Interfaces:**
- Consumes: `applyTrade`, `districtOwner`, `netWorth`, `refusal`, `Snapshot.reply`
- Produces:

```ts
export interface TradePreview {
  refusal: string | null;
  worth: { player: PlayerId; before: number; after: number }[];   // proposer, then responder
  completes: { player: PlayerId; district: string }[]; breaks: { player: PlayerId; district: string }[];
}
export function tradePreview(s: GameState, o: TradeOffer): TradePreview;
// breaks: districts the player holds whole only before the trade. A refused offer has empty lists.
```

- [ ] **Step 1: Write the failing tests**

```ts
it('shows what a trade changes', () => {
  const s = testState(); s.phase = { kind: 'manage' }; give(s, 0, 8); give(s, 0, 9); give(s, 1, 10);
  expect(tradePreview(s, { from: 0, to: 1, giveCash: 150, giveSpaces: [], getCash: 0, getSpaces: [10] })).toEqual({
    refusal: null, completes: [{ player: 0, district: 'Willow Close' }], breaks: [],
    worth: [{ player: 0, before: 1700, after: 1650 }, { player: 1, before: 1600, after: 1650 }] });
});
it('shows a district you would break up', …) ; it('says why an offer is refused', …)   // empty offer: "Add something to the trade first."
// trade.test.tsx: a lot with a building is listed but disabled, with "Sell the building before trading the lot."
// play.test.ts
it('makes an offer and shows the answer', …)            // the panel shows "The Hoarder rejected: …" and keeps the offer, ready to change
it('keeps a half-made offer while you look at a space', …)
it('raises cash for a debt by selling a lot to a rival', …)   // the debt is then paid and the turn carries on
```

- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** **Trade** is offered in the roll, manage and pay phases. The panel chooses a rival, then has two columns, "You give" and "You get", with tick boxes for spaces grouped by district and a whole-dollar cash field in each. Under them are the preview and **Make offer**. Clicking a space on the board while the panel is open also ticks it. A rival's own offer uses the same preview, from the human's side.
- [ ] **Step 4: Run** `npx vitest run`, `npm run typecheck` and `npm run test:browser`. Expected: PASS.
- [ ] **Step 5: Commit** as `feat: make trade offers to rivals`.

---

### Task 9: Sixteen recognisable buildings

**Files:**
- Create: `src/ui/board/shapes.ts`, `tests/browser/gallery.test.ts`
- Modify: `src/ui/board/solids.tsx`, `src/ui/board/geometry.ts` (`blockers` uses the real heights), `src/ui/board/board.tsx`, `src/ui/panels/build.tsx`
- Test: `tests/ui/shapes.test.ts`

**Interfaces:**
- Produces:
  - `Solid` gains the kinds `gable` (a ridged roof), `cylinder`, `cone`, `tree` and `sign` (an upright flat panel), and an optional `windows: { rows: number; columns: number }` on `box`
  - `shapeOf(building: BuildingId, level: 1 | 2 | 3): Solid[]`, far to near
  - `heightOf(building: BuildingId, level: 1 | 2 | 3): number`

Each type keeps its zone's colour family. What makes it recognisable, and how it grows:

| Building | Shape | Level 2, level 3 |
|---|---|---|
| Townhouses | Row of small houses with ridged roofs | 2, then 3 houses, taller |
| Apartments | One wide block with rows of windows | More floors |
| Condo tower | Slim tower with balconies and a set-back top | Taller, then a second tower |
| Park | Lawn, trees and a pond; no walls | More trees, then a bandstand |
| Corner shops | Low L-shaped shops with striped awnings | A second floor, then a corner turret |
| Shopping mall | Broad, low hall with a glass dome | A wing, then a bigger dome |
| Cinema | Box with a tall upright sign and a canopy | Bigger sign, then a second screen |
| Food court | Open pavilion with parasols | More parasols, then a clock mast |
| Workshop | Shed with a saw-tooth roof | More teeth |
| Factory | Hall with tall chimneys | 1, 2, then 3 chimneys |
| Warehouse | Long, low barn roof and loading doors | Longer, then stacked containers |
| Recycling plant | Two round tanks and a conveyor | 3, then 4 tanks |
| Small office | Plain block with an entrance canopy | More floors |
| Business park | Several low blocks around a green | 2, 3, then 4 blocks |
| Skyscraper | Stepped tower with a spire, the tallest of all | More steps, taller |
| Hotel | Slab with a rooftop sign and a coloured entrance | Taller, then a side wing |

- [ ] **Step 1: Write the failing tests**

```ts
it.each(all48)('%s level %i stays on its tile', …)       // every footprint within 0.08 to 0.92 across and 0.08 to 0.78 deep, clear of the owner strip
it('rises with each level', …)                            // heightOf strictly grows for all but the park, whose number of solids grows
it('gives every building its own shape', …)               // no two of the 48 have equal solids once colour is ignored
it('makes the skyscraper the tallest at every level', …)
it('keeps the tallest building inside the view', …)       // a level 3 skyscraper on each lot projects within VIEW
```

- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement** the shapes. The build panel shows each option's shape as a small picture.
- [ ] **Step 4: Look at them.** `gallery.test.ts` saves two pictures to the scratchpad: all 48 shapes in a labelled grid, and a full late-game board. Look at both at the size they have on a 1366 × 650 board. Redraw any two buildings you'd confuse without the labels.
- [ ] **Step 5: Run** `npx vitest run`, `npm run typecheck` and `npm run test:browser`. Expected: PASS, including Task 6's fading test with the new heights.
- [ ] **Step 6: Commit** as `feat: recognisable shapes for all sixteen buildings`.
- [ ] **Step 7: Stop.** This is stopping point 2. Give the user the page, both pictures and the questions above.

---

### Task 10: The result screen and a short guide

**Files:**
- Create: `src/ui/panels/guide.tsx`
- Modify: `src/ui/screens/result.tsx`, `src/ui/screens/start.tsx`, `src/ui/screens/game.tsx`
- Test: `tests/ui/result.test.tsx`, `tests/browser/play.test.ts`

**Interfaces:**
- Produces:
  - `ResultScreen(props: { view: GameState; playedMs: number; onReplay(setup: GameSetup): void; onNewGame(): void })`
  - `worthParts(s: GameState, p: PlayerId): { cash: number; land: number; buildings: number }` in `query.ts`, whose sum is `netWorth(s, p)`
  - `Guide()`, one page of rules

The view hides the seed (`viewFor` sets it to 0), so the setup code and `onReplay` need the real setup. Add `setup: GameSetup | null` to `Snapshot`, null until the game is over so that it can't leak the dice.

- [ ] **Step 1: Write the failing tests**
  - Headings by ending: "You win!" with "You reached the $10,000 target."; "You win!" with "You're the last player standing."; "The Builder wins" with "The Builder reached the $10,000 target."; "You went bankrupt" with "The game ends here."
  - A table of every player with cash, land, buildings and total, richest first, the bankrupt marked "Bankrupt". `worthParts` adds up to `netWorth` across a seeded game.
  - "39 rounds, 43 minutes" and the setup code. Under a minute reads "less than a minute".
  - `Snapshot.setup` is null in every phase but `over`.
  - Browser: **Play this setup again** starts round 1 with the same board; closing and reopening on the result screen returns to it; the guide opens and closes with the keyboard, and returns focus.
- [ ] **Step 2: Run them and see them fail.**
- [ ] **Step 3: Implement.** The guide covers, in about 200 words: the aim, a turn, the split paths, neighbours, districts and level 3, auctions, debt, and how the game ends. It takes its amounts from `TUNING`. It is reachable from the start screen and from the game's menu.
- [ ] **Step 4: Run** `npx vitest run`, `npm run typecheck` and `npm run test:browser`. Expected: PASS.
- [ ] **Step 5: Commit** as `feat: result screen and guide`.

---

### Task 11: Whole-game checks and documents

**Files:**
- Create: `tests/browser/games.test.ts`
- Modify: `README.md`, `CLAUDE.md`, the spec, this plan

- [ ] **Step 1: Play many games by clicking.** In `games.test.ts`, seeded choices play 12 games to the end on **Skip**: 1, 2 and 3 rivals, all three lengths, Edge and Chrome if both are installed. After each click: no page error, no network request, no snapshot error, and the net worths on screen equal `netWorth` of the saved state. Reload the page at 5 seeded moments in each game. Run the games side by side, at most 4 at once. Expected: 12 results reached.
- [ ] **Step 2: Repeat Review Focus 5** at both window sizes, now with the trade panel, build previews, guide and result screen. Fix what fails.
- [ ] **Step 3: Check by keyboard and by contrast.** Play three rounds using only the keyboard, with the focus always visible. All text has a contrast of at least 4.5 to 1, computed from the theme's colours in a unit test.
- [ ] **Step 4: Update the documents.**
  - `README.md`: how to build, open and play the game; where the save lives ("clearing its data or using another browser starts fresh"); the new folders and commands. Remove "rough version" and "There is nothing to play on screen yet".
  - `CLAUDE.md`: components get only the view; screens ask `src/engine/query.ts` instead of working out rules.
  - Spec: a dated note that saving happens after every action and that the time played is shown.
  - This plan: tick the steps and add a status line.
- [ ] **Step 5: Run** `npx vitest run`, `npm run typecheck` and `npm run test:browser`. Expected: PASS.
- [ ] **Step 6: Commit** as `test: whole games in the browser, and documents for the screens`.
- [ ] **Step 7: Stop.** This is stopping point 3. Ask the user for the time played.
