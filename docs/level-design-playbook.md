# Level design playbook: adding level N+1

Follow this every time a new level is asked for. Background and the engine model: `docs/decisions/0009-multi-step-recipes-and-level-plan.md`. Rules that never bend (`CLAUDE.md`): systems are switched on by level data, never by level number; one star reachable with no upgrades; no energy, lives, ads or purchases; no other game names in files.

## 1. Measure where we are
1. Run `npm run difficulty`. It prints, per level, the difficulty score, its factors (steps, variety, travel, timers, demand, patience, crowding, twists) and the bot's share of the three-star score. The hardest level so far is marked `<-- HARDEST`.
2. Totals when this was last written (2026-12-28; rerun the command for the real, current numbers). Levels 9-20 sit below their targets in `docs/decisions/0014-twenty-level-campaign.md` because they were paced for the one-dish test bot:

```
lvl  1    2    3    4    5    6    7     8      9    10   11   12   13   14   15    16   17   18   19   20
diff 49.5 58.4 59.2 59.2 71.9 86.5 94.7  103.4  74.9 96.1 94.4 86.2 77.9 89.2 99.8  98.2 81.1 74.5 88.5 116.6
```
3. Note the district the new level lands in (Office Park 1-4, Gordon Beach 5-8, White City 9-12, Carmel Market 13-16, Jaffa Port 17-20; data in `content/districts.ts`) and whether it opens a new district (an arrival level, easier than the previous gate).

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
1. A new file `packages/shared/src/content/campaign/levelNN.ts`: layout (`stations`, `chefSpawns`, recipes, timings), registered with one import and one entry in `LEVEL_LIST` (`content/levels.ts`). Levels 1-20 all live in `campaign/`; recipe families are in `content/recipes/`. Keep a walkable ring around islands; every station needs a free neighbour tile.
2. Content it needs: `ingredients.ts`, `recipes.ts`, `machines.ts` (and the `StationKind` union in `types.ts` for a new kind).
3. `content/introLessons.ts`: a lesson for every new station and ingredient, and for a mechanic with neither (waves, combos, ordered dishes and the truck are `twist` elements derived in `content/introLogic.ts`). `missingIntros` fails the tests if one is missing; "what's new" is derived from level data.
4. `content/envs.ts`: the level's environment (time of day, scenery, weather). Unknown ids fall back to level 1, which is not acceptable for a shipped level.
5. Rendering: a model per new food (`rendering/models/food/`, colours in `theme.ts`, ids in `ids.ts`), per new station kind (`rendering/models/stationBuilders.ts`), an SVG ticket icon (`components/IngredientIcon.tsx`).
6. Star thresholds: run the bot (`npm run difficulty` shows its share), set the 3-star score just under the bot's worst seed, 2 stars at about 50 %, 1 star at about 12-15 %. Tune after real playtests.
7. Tests: the generic suites cover reachability and the bot three-star check for every level in `LEVEL_LIST`. Add a unit test only for new rules (a new machine behaviour, a new twist). Do not change `golden.test.ts` numbers unless levels 1-4 were changed on purpose.

## 5. Review checks (all before merge)
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` once.
- `npm run difficulty`: the new level is within its target, the HARDEST marker moved to it (unless it is a breather), the ordering test passes.
- Balance suite green: bot earns 3 stars with 0 expired customers on 5 seeds; one star is reachable by a beginner.
- Draw calls: `window.__loco.renderInfo()` in a dev build on a 390 x 844 viewport, one chef; stay **under 100** and note the number. Estimate 4 chefs as +18. Merge or instance anything new before adding more.
- Screenshots on a mobile viewport: the intro cards, the kitchen in play (`?unlock=all&level=N`), and one mid-game frame.
- Read the intro cards on a phone: no text, each card four steps or fewer.

## 6. What to build next
The plan for levels 7-20 (one new element, cost, menu, difficulty target, co-op hook and release for each level; moving-obstacle rules; the content bank and replay modes) is `docs/decisions/0014-twenty-level-campaign.md`. It replaces the old backlog here. Rules of thumb that still hold: never two engine systems in one level; alternate "teach" levels (new element, lower pressure) with "test" levels (same elements, more pressure); an arrival level opens each district and is easier than the previous gate.
