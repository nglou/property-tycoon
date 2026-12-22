# Property Tycoon: design

Working title, taken from the folder name. Status: approved by the user, 21 Dec 2026.

Everything here was agreed in conversation. Some items were first proposed by Claude to fill gaps; the user reviewed each of them on 21 Dec 2026 and kept them all. All money amounts are starting values, to be tuned by simulation (see "Balance"). The first tuning changed the GO payment, station rent and the Skyscraper's description below; the user accepted these on 22 Dec 2026.

## Intent

The user has nobody to play Monopoly with and wants to play against computer opponents. They find regular Monopoly low on replayability because building is limited to houses and hotels. They want a Monopoly-inspired game, still centred on acquiring real estate, where what you build is a real choice and games turn out differently.

## Goals

- One person against one to three computer rivals, three by default.
- The best building choice depends on the situation: what is nearby, who owns it, and this game's setup.
- A medium game lasts about 45 minutes.
- Rivals buy, build, bid and trade sensibly, with noticeably different styles.
- The city visibly grows as the game goes on.

## Non-goals

- Online play, or several people sharing a screen.
- A printed or physical version.
- Paying to rezone a path (possible later).
- A rotating 3D camera (possible later).
- Difficulty levels, sound, accounts, phone layouts.

## Anti-goals

The game has failed, even if it works, when:

- one building, path or recipe wins most games;
- the winner is obvious long before the end;
- rivals make plainly foolish moves, or appear to cheat;
- the person spends more time waiting or being interrupted than deciding.

## Constraints

- Runs entirely on the user's computer in a browser, with no internet or account.
- Written in TypeScript and compiled into a single page that opens by double-clicking, with no server or install.
- Original names, artwork and wording. Nothing copied from Monopoly's branding.

## Approaches considered

1. **Browser game, fixed tilted view (picked).** Quickest to something playable, and Claude can check the screens directly. The city cannot be rotated, so hidden spaces rely on fading buildings in front.
2. **Browser game in full 3D.** Rotation solves hidden spaces and looks more impressive, but much effort goes into models, lighting and camera before the game improves.
3. **Desktop game in Godot.** A proper app and a good base for selling or heavy effects, but another tool to install, and harder for Claude to check visually.

The user picked 1. Effort should go first to decisions and rivals. Rules stay separate from graphics so a later move to 3D replaces only the graphics.

## The board

48 spaces. Every lap is 32 steps, whichever paths are taken.

```
              +- 8 spaces, zone A (cheap) ------+             +- 8 spaces, zone C (cheap) ------+
GO + 7 shared-+                                 +- 8 shared --+                                 +-> GO
              +- 8 spaces, zone B (expensive) --+             +- 8 spaces, zone D (expensive) --+
```

| Part | Contents |
|---|---|
| First shared road (8) | GO, 1 city event, 2 stations, 4 mixed-use lots |
| Second shared road (8) | 1 city event, 2 stations, 5 mixed-use lots |
| Each of four paths (8) | 8 lots in that path's zone |

That gives 41 lots, 4 stations, 2 event spaces and GO. Four stations rather than the mockup's two, so that collecting them matters.

**Zones.** Residential and Industrial are cheap. Malls and Offices are expensive. Zoning is strict: a path allows only its own zone's buildings. Mixed-use lots allow any zone's buildings.

**Districts.** Lots are grouped into districts, the equivalent of colour sets. Each path has three (3, 3 and 2 lots). The first shared road has two (2 and 2), the second has two (3 and 2). Lots in a district follow each other along the path, ignoring any station or event space between them.

**Neighbours.** A space's neighbours are:

- the spaces directly before and after it on the path;
- on a split path, the space directly across on the other side (same position number);
- where paths split or rejoin, the shared space and the end spaces of both sides.

Neighbour effects apply whoever owns the spaces.

## Setup of each game

Randomised every game:

- each split pairs one cheap zone with one expensive zone; which pair, which split, and which side of the road each takes all vary;
- order of districts and prices of individual lots within each path and shared road;
- positions of stations and event spaces on the shared roads (GO never moves);
- available buildings: each zone has four types and three are available in a given game;
- starting player, and rival styles when there are fewer than three rivals.

The player chooses the number of rivals and a short, medium or long game. Each setup has a code, so a setup can be replayed.

Everyone starts with $1,500.

## A turn

1. Collect per-turn income from industrial buildings.
2. Roll two dice.
3. If the roll carries the player into a split, choose a side. The choice comes after the roll, with both landing spaces and their costs shown. No choice is offered if the roll stops before the split. The player then stays on that side until the paths rejoin.
4. Move. Passing or landing on GO pays $400.
5. Resolve the landing space: buy or auction, pay rent, or draw a city event.
6. Manage: build, sell buildings, mortgage, or propose trades. Also allowed before rolling.
7. End the turn. The win check happens here.

Doubles give one extra roll, at most once per turn. There is no jail and there are no tax spaces.

## Property

**Buying.** Landing on an unowned lot or station offers it at list price. The player may first mortgage spaces they own to raise the cash (agreed with the user on 22 Dec 2026). Declining starts an auction open to everyone, including the player who declined. If nobody bids, it stays unowned.

**Rent.** Lot rent = base rent x building factor x (1 + sum of bonuses and penalties), never below zero. Bonuses add together rather than multiplying. City events then multiply the result. A lot without a building charges its base rent, doubled when the owner holds the whole district.

**Stations.** Rent is $15, $30, $60 or $120 for one to four owned. Every lot beside a station gets +20% rent. Stations cannot be built on.

**Mortgages.** Only lots without a building, and stations, can be mortgaged. Pays half the list price. A mortgaged space earns nothing. Lifting it costs the amount received plus 10%.

## Buildings

- A lot can be built on as soon as it is owned. The full district is not needed.
- One building per lot, with levels 1 to 3. Level 3 needs the whole district.
- One build or upgrade per turn, so each turn forces a priority.
- Buildings sell back one level at a time for half their cost. To change type, sell the old building first.

The pool. The examples shown in conversation are included. Percentages are per level of this building unless stated otherwise.

| Zone | Building | Cost | What it does |
|---|---|---|---|
| Residential | Townhouses | Low | Steady, modest rent. No conditions. |
| Residential | Apartments | Low | Modest rent, +10% for each neighbouring residential building. |
| Residential | Condo tower | Medium | Highest residential rent. |
| Residential | Park | Low | Charges no rent. Neighbouring lots get +15%. |
| Malls | Corner shops | Medium | Good rent, +10% for each neighbouring residential building. |
| Malls | Shopping mall | High | High rent, +10% for each neighbour with any building. |
| Malls | Cinema | High | Good rent, +2% for each residential building in the whole city. |
| Malls | Food court | Medium | Low rent, plus $10 from every rival who passes without stopping. |
| Industrial | Workshop | Low | Small per-turn income. Low rent. |
| Industrial | Factory | Medium | Large per-turn income. Low rent. Neighbouring non-industrial lots get -15%. |
| Industrial | Warehouse | Medium | Per-turn income that grows with the number of mall buildings in the city. Low rent. |
| Industrial | Recycling plant | Low | Small per-turn income. Cancels factory penalties on its neighbours. Low rent. |
| Offices | Small office | Medium | High rent. No conditions. |
| Offices | Business park | High | High rent, +10% for each neighbouring office building. |
| Offices | Skyscraper | Very high | Highest basic rent in the game. No bonuses from neighbouring buildings. |
| Offices | Hotel | High | High rent, +15% for each neighbouring station or mall building. |

A park does not count as a residential building for other buildings' bonuses.

## City events

Landing on an event space draws an event that affects everyone. It lasts five rounds, about one lap, and stays visible on screen. Only one is active; a new one replaces it.

The first version has about ten, in this spirit:

- Housing boom: residential rent doubles.
- Factory strike: industrial buildings pay nothing.
- Shopping season: mall rent +50%.
- Remote work: office rent -50%.
- Building subsidy: building costs 25% less.
- Transit festival: station rent doubles.

Between them, events should help and hurt each zone about equally.

## Trading

- The player can offer any mix of cash, lots and stations to any rival. Lots with buildings cannot be traded until the buildings are sold.
- Each rival makes the player at most one offer per lap.
- A rival that refuses says roughly why, such as "That would complete your Offices."
- Rivals can trade with each other, under the same limit.
- As someone nears the target, rivals refuse trades that help them. This applies to the player and to rivals.

## Winning, losing and debt

- Net worth = cash + list price of lots and stations (half if mortgaged) + full cost of buildings.
- The first player at or above the target at the end of any turn wins. If several qualify at once, the highest net worth wins.
- Being the last one not bankrupt also wins.
- Someone who cannot pay may sell buildings, mortgage and trade to raise cash. If that is not enough, they are bankrupt. Everything goes to the player owed. If nobody is owed, the property returns to unowned.
- The game ends with a loss if the human goes bankrupt.
- Targets: medium is about 45 minutes, starting from $10,000. Short is about 25 and long about 75.

## Rivals

Three styles:

- **The Hoarder** buys almost everything and aims for whole districts and both sides of a split.
- **The Builder** buys selectively, builds early and favours strong neighbour combinations.
- **The Trader** keeps more cash, bids shrewdly and often proposes deals.

Requirements:

- All three share one way of estimating what a space, building or deal is worth: expected income, net worth, and the risk of running out of cash. Styles are different weightings of it. A new building is then understood from its described effects, with no special handling per style.
- They weigh landing costs and opportunities when choosing a path, and value owning both sides of a split.
- They follow the same rules as the player and get no hidden money, dice knowledge or bonuses.

## What the player sees

Three screens: new game, the board, and the result. Picked look: the Skyline mockup, kept at `docs/superpowers/specs/2026-12-16-board-mockup.html`, option C.

```
+----------------+                               +----------------------+
| Race to target |          /\                   | You rolled 6.        |
| You     ====   |        /    \   buildings     | Which way?           |
| Hoarder =====  |      /  park  \ rise as they  | [Residential][Malls] |
| Builder ===    |      \  area  /  level up     |  Pay $40     Pay $520|
| Trader  ==     |        \    /                 +----------------------+
+----------------+          \/                     zone colour key
  recent moves                        [Roll] [Build] [Trade] [End turn]
```

- The tilted board fills the screen, coloured by zone, with an owner-coloured strip on each owned space.
- Buildings rise with each level. Each type has a recognisable shape, beyond the mockup's plain blocks.
- Pointing at a space shows its name, owner, rent, building and the neighbours affecting it. Buildings in front of it fade.
- When building, each option shows the resulting rent or income before the player commits, including effects on neighbours.
- A path choice highlights both landing spaces and what each would cost or offer.
- Net worth for everyone, the target and the active city event are always visible.
- Rival turns play out visibly but quickly, with a speed setting and a skip.
- Owner and zone are never shown by colour alone: pointing at a space also names them.

The game saves itself after every turn and can be resumed after closing the browser. The save lives in that browser: clearing its data or using another browser starts fresh.

## Balance

The rules and rivals must run without any graphics, so that thousands of rival-only games can be played automatically. Starting checks, over at least 2,000 four-player games with mixed styles and random setups:

- each style wins between 25% and 42% of games, after adjusting for how many of each are playing;
- every building type is used in at least 10% of the games where it is available;
- no building type makes up more than 20% of all buildings;
- buyers focused on any one zone do not win more than 40% of four-player games;
- the leader at the halfway point wins no more than 70% of the time;
- fewer than 2% of games fail to finish within 200 rounds.

Length in minutes is confirmed by actual play, then the targets adjusted.

## Left to the builder

- Libraries, drawing method, file layout and tests. The language is agreed: TypeScript, compiled into one page that opens directly from disk (see Constraints).
- Exact prices, rents, costs and income, within the balance checks.
- Lot and district names, building artwork and the remaining events.
- How rivals estimate value, within the requirements above.
