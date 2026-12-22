# Balance report, 22 December 2026

**All 41 balance checks pass, on the usual set of games and on a second set the numbers were never tuned on.** Each set is 2,000 four-player games with mixed rivals, plus 500 games for each zone in which one player focuses on that zone.

This was the second full attempt. The first passed on the usual games but failed on its own second set: an industrial-focused player won 44.4%, over the 40% limit. Making the Hoarder and Builder choosier fixed that, and both sets were then run again, the second one with new games.

**Checked again after a later fix.** Rivals now also refuse trades that raise the net worth of a player who is close to the target. A third full run, on new games starting at seed 3,000,000, passed all 41 checks with that fix in place. Closest results: Skyscrapers 17.8% of buildings, the halfway leader winning 66.8% and Factories 16.5% of buildings. Average length was 39.2 rounds, with no timeouts. The run took 339 s with 12 workers. The figures below are from the first two sets.

## What to know

- **The closest results**, by distance to the limit and with both sets shown: Skyscrapers at 17.9% and 18.7% of all buildings (limit 20%), the halfway leader winning 67.1% both times (limit 70%), and Factories at 16.0% and 16.5% of buildings (limit 20%). Then come the Hoarder's win share at 36.3% and 34.2% (limit 42%), the Trader's at 31.0% and 31.1% (at least 25%), Shopping malls at 13.7% of buildings both times (limit 20%), and the industrial-focused player at 32.8% and 30.8% (limit 40%). In short games Skyscrapers reached 19.4%.
- **GO is now a big part of the race.** It pays each player about $3,800 over a medium game (9 to 10 laps), against a $10,000 target. Before, it paid about $1,900.
- **Stations are weak on their own.** Each costs $200 and charges $15 if you own one, or $120 if you own all four.
- **The Builder has become very choosy.** It buys 25% of the lots and stations it lands on and can afford at list price, down from 44%.
- **Long games fall outside the halfway-leader limit.** The checks apply only to medium games, but in long games the halfway leader won 74.0%. That is worth revisiting when the game lengths are settled.
- **The design document has been updated to match:** GO pays $400, not $200, station rent is $15 to $120, not $25 to $200, and the Skyscraper has the highest *basic* rent. The owner accepted the tuned numbers on 22 December 2026.
- **The Factory's income is less "large" than it was:** $7 a level, against $5 for a Workshop. It is still the highest fixed income, but a Warehouse earns more once the city has five or more mall buildings.
- **Business parks and food courts are still niche.** They pass, being used in 22% to 27% of the games where they are available, but each is under 1% of all buildings.

## Game length

| Length | Target | Average rounds | Games | Run time |
|---|---|---|---|---|
| Short | $7,000 | 29.4 | 500 | 55 s |
| Medium | $10,000 | 39.2 (second set 39.1) | 2,000 each | see below |
| Long | $14,000 | 51.8 | 500 | 81 s |

Medium games averaged 42.2 rounds before tuning. No game hit the 200-round limit. How many minutes these take still has to be confirmed by playing.

## What changed

Rent factors multiply a lot's base rent. Lot prices also set base rent and building costs, so cheaper lots charge less and cost less to build on. Prices still vary by up to $20 either way in each game.

| Number | Old | New | Why |
|---|---|---|---|
| Money for passing or landing on GO | $200 | $400 | Everyone gets it equally, so an early lead counts for less. |
| Station rent for 1, 2, 3, 4 owned | $25, $50, $100, $200 | $15, $30, $60, $120 | An attempt to weaken early leaders. Raising it clearly made them win more, in one run; lowering it had no consistent effect. It stayed lower because it was part of the first set to pass with some room, not because it was shown to be needed. |
| Mall lot prices | $200, $260, $320 | $130, $190, $250 | Mall and office lots cost more than they were worth, so a player who simply skipped them won too often. |
| Office lot prices | $220, $280, $340 | $150, $210, $270 | Same reason. |
| First shared road, lot prices | $100, $140 | $80, $120 | Shared-road lots are landed on twice as often and were too decisive. |
| Second shared road, lot prices | $160, $220 | $130, $170 | Same reason. |
| Factory income per level | $12 | $7 | Factories were 30% of all buildings. At $8 they were still 20.7%. |
| Skyscraper level 1 rent factor | 7 | 6 | Skyscrapers passed 20% of buildings once factories were weaker. |
| Condo tower level 1 rent factor | 6 | 5 | Keeps it below the Skyscraper, and gives other homes a chance. |
| Hotel rent factors | 4, 10, 20 | 5, 12, 24 | Makes a well-placed hotel a real alternative to a Skyscraper. |
| Apartments level 1 rent factor | 3 | 4 | They were almost never worth building. They now beat Townhouses at level 1 beside another home. |
| Food court cost, as a share of the lot price | 50% | 40% | Used in under 10% of the games where it was available. |
| Hoarder: gain it wants before buying | -$40 | -$10 | Meant to stop it buying lots that aren't worth the price. It still buys more readily than the other two. |
| Builder: gain it wants before buying | $20 | $40 | Makes it more selective, as its style describes. |

The Trader's numbers, the city events, the targets and the $1,500 starting cash are unchanged.

One building description changed. The Skyscraper now says "Highest basic rent in the game" instead of "Highest rent in the game", because neighbour bonuses can lift other buildings above it. At level 3, a Shopping mall beside three buildings charges about 49 times base rent, a Hotel with two matching neighbours about 46 times, and a Skyscraper 36 times. In 200 replayed games the highest-rent building at the end was a Shopping mall in 95 and a Skyscraper in 69. With the original numbers it was 86 each, so the old wording was already only partly true.

Many of these were tested in combination, so the reasons above are the best reading of the test runs, not a separate proof for each number.

## Every check

"Before" is the original numbers. "Usual set" starts at seed 1 and "second set" at seed 2,000,000. "Building usage" is the share of games using a building when it was available. "Building share" is its share of all buildings placed. Values are fractions, so 0.25 means 25%.

| Check | Limit | Before | Usual set | Second set |
|---|---|---|---|---|
| style share: hoarder | 0.25 to 0.42 | 0.273 | 0.363 | 0.342 |
| style share: builder | 0.25 to 0.42 | 0.378 | 0.327 | 0.347 |
| style share: trader | 0.25 to 0.42 | 0.349 | 0.310 | 0.311 |
| building usage: townhouses | at least 0.10 | 0.868 | 0.574 | 0.548 |
| building usage: apartments | at least 0.10 | 0.104 | 0.799 | 0.783 |
| building usage: condo | at least 0.10 | 0.956 | 0.951 | 0.949 |
| building usage: park | at least 0.10 | 0.596 | 0.637 | 0.625 |
| building usage: cornerShops | at least 0.10 | 0.860 | 0.851 | 0.854 |
| building usage: shoppingMall | at least 0.10 | 0.968 | 0.999 | 0.998 |
| building usage: cinema | at least 0.10 | 0.280 | 0.325 | 0.318 |
| building usage: foodCourt | at least 0.10 | 0.099 (fail) | 0.258 | 0.267 |
| building usage: workshop | at least 0.10 | 0.805 | 0.935 | 0.922 |
| building usage: factory | at least 0.10 | 1.000 | 0.994 | 0.995 |
| building usage: warehouse | at least 0.10 | 0.347 | 0.878 | 0.858 |
| building usage: recycling | at least 0.10 | 0.529 | 0.450 | 0.452 |
| building usage: smallOffice | at least 0.10 | 0.738 | 0.588 | 0.621 |
| building usage: businessPark | at least 0.10 | 0.466 | 0.221 | 0.225 |
| building usage: skyscraper | at least 0.10 | 1.000 | 1.000 | 1.000 |
| building usage: hotel | at least 0.10 | 0.190 | 0.832 | 0.815 |
| building share: townhouses | at most 0.20 | 0.058 | 0.024 | 0.025 |
| building share: apartments | at most 0.20 | 0.003 | 0.051 | 0.051 |
| building share: condo | at most 0.20 | 0.097 | 0.071 | 0.070 |
| building share: park | at most 0.20 | 0.025 | 0.025 | 0.023 |
| building share: cornerShops | at most 0.20 | 0.052 | 0.043 | 0.044 |
| building share: shoppingMall | at most 0.20 | 0.103 | 0.137 | 0.137 |
| building share: cinema | at most 0.20 | 0.021 | 0.031 | 0.029 |
| building share: foodCourt | at most 0.20 | 0.003 | 0.008 | 0.008 |
| building share: workshop | at most 0.20 | 0.064 | 0.070 | 0.070 |
| building share: factory | at most 0.20 | 0.295 (fail) | 0.160 | 0.165 |
| building share: warehouse | at most 0.20 | 0.024 | 0.089 | 0.085 |
| building share: recycling | at most 0.20 | 0.018 | 0.013 | 0.013 |
| building share: smallOffice | at most 0.20 | 0.035 | 0.018 | 0.019 |
| building share: businessPark | at most 0.20 | 0.027 | 0.006 | 0.006 |
| building share: skyscraper | at most 0.20 | 0.167 | 0.179 | 0.187 |
| building share: hotel | at most 0.20 | 0.008 | 0.073 | 0.065 |
| zone focus: res | at most 0.40 | 0.470 (fail) | 0.256 | 0.292 |
| zone focus: mall | at most 0.40 | 0.284 | 0.214 | 0.204 |
| zone focus: ind | at most 0.40 | 0.546 (fail) | 0.328 | 0.308 |
| zone focus: off | at most 0.40 | 0.294 | 0.198 | 0.208 |
| halfway leader wins | at most 0.70 | 0.711 (fail) | 0.671 | 0.671 |
| timeouts | under 0.02 | 0.000 | 0.000 | 0.000 |

Run times: 471 s before tuning, 520 s for the usual set and 519 s for the second set.
