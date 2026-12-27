# Level design playbook: adding level N+1

Follow this every time a new level is asked for. Background and the engine model: `docs/decisions/0009-multi-step-recipes-and-level-plan.md`. Rules that never bend (`CLAUDE.md`): systems are switched on by level data, never by level number; one star reachable with no upgrades; no energy, lives, ads or purchases; no other game names in files.

## 1. Measure where we are
1. Run `npm run difficulty`. It prints, per level, the difficulty score, its factors (steps, variety, travel, timers, demand, patience, crowding, twists) and the bot's share of the three-star score. The hardest level so far is marked `<-- HARDEST`.
2. Current table (levels 1-6):

```
lvl  total  steps  variety travel timers demand patience crowding twists bot%
1    49.6   15.0   8.4     3.0    5.5    12.3   4.0      1.4      0.0    106
2    59.1   19.0   10.8    5.7    5.5    12.3   4.4      1.4      0.0    104
3    59.2   19.5   10.8    3.9    5.5    13.1   4.3      2.1      0.0    109
4    59.1   15.0   10.8    2.7    11.3   13.3   4.7      1.4      0.0    109
5    72.8   21.0   15.6    6.1    5.5    18.9   4.4      1.2      0.0    106
6    86.5   20.3   19.2    4.9    15.7   20.7   4.6      1.1      0.0    104   <-- HARDEST
```
3. Note the stop theme the new level lands in (Office Park 1-4, Beach 5-7, Night Market 8-10, Festival 11-12) and whether it opens a new stop.

## 2. Decide ONE new element
Pick exactly one of: a station, a food, a twist system, a customer behaviour, or a pressure change. Everything else in the level is reuse. Teach it with one tutorial card; if you cannot explain it in four steps it is two elements.
- New **station that combines**: a machine in `content/machines.ts` (inputs, output, `workSec`, attended or not) plus a station kind.
- New **food**: an ingredient (steps via `steps`, or `cook`/`chop`), a recipe, a model.
- New **twist**: a level data flag (and the system behind it); add its weight in `content/difficulty.ts`.
- **Customer behaviour / pressure**: spawn gaps, patience, open tickets, rush length.

## 3. Pick the difficulty target
- Within a stop: **+8 % to +12 %** over the hardest level so far.
- First level of a new stop that brings a new machine or twist: up to **+20 %** (levels 5 and 6 did +23 % and +19 %; do not repeat that twice in a row).
- A **breather** (easier level after a hard one, for pacing): set `breather: true` on the level (data only); the ordering test then allows it. Use at most one per stop.
- Dish ceiling: **8 handled steps** (`dishSteps`) except one deliberate showpiece; the chef queue holds 3 taps and chopping or machine work holds the head of it.

## 4. Build it (files to touch)
1. `packages/shared/src/content/levels.ts`: layout (`stations`, `chefSpawns`, recipes, timings), appended to `LEVEL_LIST`. Keep a walkable ring around islands; every station needs a free neighbour tile.
2. Content it needs: `ingredients.ts`, `recipes.ts`, `machines.ts` (and the `StationKind` union in `types.ts` for a new kind).
3. `content/intros.ts`: a lesson for every new station and ingredient. `missingIntros` fails the tests if one is missing; "what's new" is derived from level data.
4. `content/envs.ts`: the level's environment (time of day, scenery, weather). Unknown ids fall back to level 1, which is not acceptable for a shipped level.
5. Rendering: a model per new food (`rendering/models/food.tsx`, colours in `theme.ts`, ids in `ids.ts`), per new station kind (`rendering/models/stations.tsx`), an SVG ticket icon (`components/IngredientIcon.tsx`).
6. Star thresholds: run the bot (`npm run difficulty` shows its share), set the 3-star score just under the bot's worst seed, 2 stars at about 50 %, 1 star at about 12-15 %. Tune after real playtests.
7. Tests: the generic suites cover reachability and the bot three-star check for every level in `LEVEL_LIST`. Add a unit test only for new rules (a new machine behaviour, a new twist). Do not change `golden.test.ts` numbers unless levels 1-4 were changed on purpose.

## 5. Review checks (all before merge)
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` once.
- `npm run difficulty`: the new level is within its target, the HARDEST marker moved to it (unless it is a breather), the ordering test passes.
- Balance suite green: bot earns 3 stars with 0 expired customers on 5 seeds; one star is reachable by a beginner.
- Draw calls: `window.__loco.renderInfo()` in a dev build on a 390 x 844 viewport, one chef; stay **under 100** and note the number. Estimate 4 chefs as +18. Merge or instance anything new before adding more.
- Screenshots on a mobile viewport: the intro cards, the kitchen in play (`?unlock=all&level=N`), and one mid-game frame.
- Read the intro cards on a phone: no text, each card four steps or fewer.

## 6. Backlog: the next ideas, each with one new element
Difficulty targets are against the table above; weights will be retuned as twists land.

| # | Level idea | One new element | Target |
|---|---|---|---|
| 7 | Dish Pit | **Sink**: used plates return dirty and must be washed (`dirtyPlates` flag; attended wash machine) | about 95 (+10 %) |
| 8 | Power Cut | **Generator and fuse box**: power draw per station, a meter, a brown-out (`power` twist) | about 105 |
| 9 | Taco Tuesday | **Tortilla press** machine and **ordered** assembly (recipe flag) | about 115 |
| 10 | Combo Night | **Multi-dish tickets** (burger, fries and a shake on one ticket) plus the first VIP/regular (`regulars` twist) | about 125 |
| 11 | Hot Streak | **Fire and extinguisher** (`fire` twist) | about 137 |
| 12 | On The Move | **The truck drives** (`movingTruck` twist): unsecured items slide on turns | about 150 |
| 13 | Rush Hour waves | **Spawn waves**: a calm gap, then a burst (`waves` on the level; touches `updateTickets`) | about 160 |
| 14 | Pit Stop Oven | **Oven**: a long unattended machine (slow cook, 12-20 s) that ties a station up while you juggle everything else | about 170 |
| 15 | Hand-Off | **Prep fridge**: a shared counter where one chef's prepped item is taken by another (co-op focus; needs a co-op rule and tests) | about 178 |
| 16 | Special Orders | **Order modifiers** ("no onion", "extra sauce") from the modifiers branch (`modifiers` twist) | about 188 |

Rules of thumb for the backlog: never two engine systems in one level; alternate "teach" levels (new element, lower pressure) with "test" levels (same elements, more pressure); a breather every four levels.

## 7. Proposed one-line addition for CLAUDE.md
Under "Key game rules" or "Code rules": `New levels follow docs/level-design-playbook.md: run `npm run difficulty`, add ONE new element, aim +8-12 % over the hardest level, keep draw calls under 100.`
