# Balance report, 22 December 2026

**All 41 balance checks pass, on the usual set of games and on a second set the numbers were never tuned on.** Each set is 2,000 four-player games with mixed rivals, plus 500 games for each zone in which one player focuses on that zone.

This was the second full attempt. The first passed on the usual games but failed on its own second set: an industrial-only player won 44.4%, over the 40% limit. Making the Hoarder and Builder choosier fixed that, and both sets were then run again, the second one with new games.

## What to know

- **The closest results** are Skyscrapers, at 17.9% and 18.7% of all buildings (limit 20%), and the halfway leader, who wins 67.1% in both sets (limit 70%). Next is the industrial-focused player, at 32.8% and 30.8% (limit 40%).
- **Long games fall outside the halfway-leader limit.** The checks apply only to medium games, but in long games the halfway leader won 74.0%. That is worth revisiting when the game lengths are settled.
- **Two rules in the design document now have different amounts:** GO pays $400, not $200, and station rent is $15 to $120, not $25 to $200. The document calls its amounts starting values, but its text hasn't been updated.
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
| Money for passing or landing on GO | $200 | $400 | Everyone gets it equally, so an early lead counts for less. It also leaves rivals less short of cash. |
| Station rent for 1, 2, 3, 4 owned | $25, $50, $100, $200 | $15, $30, $60, $120 | Raising station rent made early leaders win more; lowering it did the opposite. |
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
| Hoarder: gain it wants before buying | -$40 | -$10 | It overspent on poor lots. It still buys more readily than the other two. |
| Builder: gain it wants before buying | $20 | $40 | Makes it more selective, as its style describes. |

The Trader's numbers, the city events, the targets and the $1,500 starting cash are unchanged. No building description needed to change.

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
