# 0009: Multi-step recipes, new stations and the level 5-12 plan

**Date:** 2026-12-27
**Status:** accepted for the engine and levels 5-6 (built); levels 7-12 are a plan, numbers to be tuned.

## Context
Levels 1-4 use flat recipes: a set of ingredients on one plate in any order, and an ingredient has at most one step (cook or chop). The owner wants a bigger campaign: more steps per dish, more ingredients, more stations, more customers and harder, more intense levels. The lead's draft plan was critiqued against the real code first; the critique and what changed are below.

## Critique of the draft plan
| Draft idea | Finding in the code | Decision |
|---|---|---|
| "Ordered steps replace cook/chop" | `IngredientItem` has `cook` + `chopped`, and states are serialised (co-op snapshots, replays). Replacing them would change every old state. | Add **optional** `steps` on the definition and an optional `stage` on the item. Old ingredients derive their progress from the old flags, so old states are byte-identical (proved by golden tests). |
| "Station kinds declared as data" for everything | Heat stations share one code path already; the rest (crate, counter, board, rack, hatch, trash) are 1-line rules. Data-driving all of them is a rewrite with no gameplay payoff yet. | Data-drive only what new content needs: **machines** (`content/machines.ts`). Sauce is a dispenser (a crate that also plates). The toaster is a third heat kind. |
| "Sub-recipes" as a new ticket concept | Tickets match a plate's ingredient ids against `recipe.items`. | No ticket change. An intermediate (lemonade, shake) is just an **ingredient made by a machine**; a recipe lists it like any item. Zero merge surface with the Ticket work in other branches. |
| "Rest / season / batter steps" | Needs a timer that holds an item with nobody working. | A 1-input unattended machine does exactly that (a batter station, a proving drawer). Not built yet; the machine model already allows it. |
| Prep fridge, oven | Fridge needs a per-chef hand-off rule and co-op tests; oven is a slow heat station. | Not in this run (see "Not done"). |
| Balance bot "extended to pipelined cooking" | The bot is one chef doing one dish at a time. | Extended to machines and dispensers, still one dish at a time. It is a floor, not a ceiling: a human who pipelines beats it. Pipelined bot stays a later item. |
| Waves, modifiers, VIPs from level 5 | Live in other unmerged branches. | Not enabled; levels carry an optional `twists` list (data) so the difficulty measure and a future level can switch them on (see "Twists"). |
| 4-5 handled steps per dish because the queue holds 3 | `MAX_QUEUE = 3`, but chopping/machine work holds the head of the queue, and a plate fetch plus serve is two taps. | Cap a dish at **8 handled steps** (`dishSteps`): measured as taps, counting fetch + each prep step + plate + hatch. Level 5 tops out at 9 (burger and lemonade, a deliberate one-off), level 6 at 8. |
| 4-chef kitchen is at 97 of 100 draw calls on level 2 | Each crate drew its own heap mesh (about 2 calls with shadows each). | **Crate heaps are now merged into one mesh per level** (`AllCrateContents`): saves about 2 calls per crate on every level. New stations/foods reuse the merged-geometry kit (one call per food, instanced per station kind). |

## Decisions

### 1. Ingredient preparation chains (engine)
- `IngredientDef.steps?: ProcessStep[]`, each `{kind:'chop', chopSec}` or `{kind:'cook', station, cookSec, burnSec, perfectSec}`. Without `steps`, `stepsOf(def)` returns the legacy `chop` then `cook` fields.
- At most one cook step per ingredient (an item has a single cook state, so "burnt" stays unambiguous). Chop-then-cook and cook-then-chop both work.
- `engine/prep.ts`: `stageOf`, `nextStep`, `isReady`, `completeStep`. An item is plateable when every step is done and it is not burnt. Chains record `item.stage`; legacy items never get the field.
- A board or heat station only accepts an item whose **next** step is its job (wrong station: `blocked: invalid`, as before). A chopped chain item that still needs heat cannot be plated from the board.

### 2. Combine machines (engine + data)
```ts
MACHINES[kind] = { kind, attended: boolean, recipes: { inputs: string[], output: string, workSec: number }[] }
```
- Station kinds `tap` and `blender` are machines. `StationState.inputs` (machines only) holds what is loaded.
- One tap per input; an input must be fully prepared and fit some recipe (otherwise `invalid`). When the inputs equal a recipe exactly, work starts (`workStarted`).
- **Attended** (tap): progress only advances while the chef stands there, exactly like chopping (queue head holds; clearing the queue pauses; tapping again resumes). **Unattended** (blender): runs on its own in `updateMachines`, like a heat station but with no burn window; the product waits.
- Output sits in `StationState.thing` as an ordinary ingredient; take it, or plate it with a plate in hand (`workDone`). An empty-handed tap on a half-loaded machine takes the last input back, so nothing is stuck.
- Validation rules for data (tested): no recipe's inputs may be a sub-multiset of another recipe's in the same machine; outputs are known ingredients; one recipe per output.

### 3. Toaster and sauce
- `toaster`: third `HeatStationKind`; `toastedBun` is a bun with its own cook step (3.5 s done, burns at 7 s). It reuses cook/burn/perfect logic untouched.
- `sauce`: a dispenser like a crate (endless, plates itself), kind `sauce`, ingredient `sauce`. It adds a step and no timer.

### 4. Difficulty measure and level ordering
`engine/difficulty.ts` (`levelDifficulty`), weights in `content/difficulty.ts`. Factors: steps per dish, variety (station kinds + ingredients), travel (greedy route through the layout), timers (unattended stations, clock kinds, burn tightness), demand (orders/min x steps, open tickets), patience, crowding, twists. `npm run difficulty` prints the table and the bot's share of the three-star score. A test fails if a level is easier than the previous by more than 3 % unless it sets `breather: true`. Current table is in the playbook.

### 5. Balance approach
- Every level keeps the existing suite: ingredients reachable (now recursive through machines), every station reachable, a steady bot run earns 3 stars with 0 expired customers. Thresholds are set just under the bot's worst of 5 seeds (bot share 104-109 %), then tuned by playtests.
- The bot never pipelines, so a human beats it; the real difficulty (rush pressure, burn windows) shows in the difficulty table, not in the bot score.
- Levels 1-4 are pinned by **golden tests** (`engine/golden.test.ts`): a frozen copy of the M2 bot plays each level on 2 seeds and the hash of every event plus the final state (RNG included) must not change.

### 6. Twists (optional, data only)
`LevelDef.twists?: ('modifiers'|'regulars'|'power'|'fire'|'movingTruck')[]` has no engine effect here. Its only use today is the difficulty weight, so a branch that adds a system sets the flag and the level's score rises with no code change in the measure. Rule stays: systems are switched on by level data, never by level number.
How a level would enable the unmerged systems: modifiers and regulars would be optional fields on `LevelDef` read by `updateTickets`/`serve` (the ticket code those branches own); until they merge, levels 5-6 have none.

### 7. Rendering (cheap, consistent)
One model per food (single merged geometry, one call), one instanced model per station kind. New foods are plated like old ones (toasted bun splits into heel and crown, drinks stand beside the stack). Machines show loaded inputs small on top and a work bar. Sound reuses existing effects (`workStarted` = chop start, `workDone` = ready chime). Tutorial lessons were added for onion, sauce, tap, toaster, steak, blender; the "what's new" cards come from level data and `missingIntros` fails the tests if one is missing.

## Level table, 5-12
Steps per dish = handled taps (`dishSteps`). Difficulty is `levelDifficulty` (levels 1-6 measured, 7+ target).

| Lvl | Stop | New element | Menu | Steps per dish | Customers | Pressure | Difficulty |
|---|---|---|---|---|---|---|---|
| 5 | Beach | **Drink tap**, lemonade, sauce, onion (built) | cheeseburger, onion burger, special burger, lemonade, burger and lemonade | 6-9 (avg 7) | 4 open, 12 s gaps, 72 s patience | one attended machine, two plates in one order | 72.8 |
| 6 | Beach | **Blender** (unattended), toaster, steak, salad (built) | steak burger, salad, strawberry shake, chocolate shake | 5-8 (avg 6.8) | 5 open, 11 s gaps, 70 s patience | three clock kinds at once (grill, toaster, blender) | 86.5 |
| 7 | Beach | **Sink**: used plates come back dirty and must be washed (new engine system, a level flag `dirtyPlates`) | level 6 menu minus salad, plus fries | 7-9 | 5 open, 10 s gaps | plate supply is a resource; wash is an attended 2-station loop | ~95 |
| 8 | Night Market | **Generator and fuse box**: power draw per station, power meter (level flag `power`) | burger family, loaded fries (chop, fry, sauce, cheese), tap | 7-9 | 5 open, 10 s gaps, rush burst | twist `power`; a brown-out stops machines | ~105 |
| 9 | Night Market | **Tortilla press** (machine) and tacos: assembly order matters (a recipe flag `ordered`) | tacos (press, grill steak, onion, sauce), steak burger | 8-10 | 5 open, 9 s gaps | order-sensitive plating; 4-step prep | ~115 |
| 10 | Night Market | **Combo meals**: a ticket asks for 2-3 dishes (multi-dish tickets) | combos of burger, fries, shake | 12+ per ticket | 4 open (each is big), VIP | twist `regulars` | ~125 |
| 11 | Festival | **Fire and extinguisher** (level flag `fire`) | full menu | 7-10 | 6 open, 8 s gaps | twist `fire`; unattended burn windows tighter | ~137 |
| 12 | Festival | **The truck drives** (level flag `movingTruck`): unsecured items slide on turns | full menu | 7-10 | 6 open, 8 s gaps | twists `movingTruck` + `modifiers` | ~150 |

Notes on the drafts: levels 5-6 jump more than the playbook's normal step (+23 %, +19 %) because they open a new stop and introduce machines; from level 7 on the target is +8-12 % over the hardest level. The roadmap's old level 5 ("two-item tickets") is delivered as the `burgerAndLemonade` recipe (two things on one plate) rather than a new ticket type; true multi-dish tickets stay at level 10.

## Performance notes
Measured in headless Chromium at 390 x 844, one chef, dev build: level 5 = 83 draw calls (92 before merging crate heaps), level 6 = 85-86 (101 before). Each extra chef adds about 6 calls, so a 4-chef kitchen on level 6 is estimated at about 104: **over budget**, to be trimmed before co-op on these levels (candidates: merge counters/boards into fewer materials, drop shadow casting on small food, share the chef head mesh). Triangles 155k-176k, same range as levels 2-4.

## Deliberately not done
- Prep fridge (chef hand-off) and oven (slow cook): need a co-op rule and tests; the machine model can host the oven as a long-attended or unattended machine later.
- Waves (calm gap then burst) in spawning: touches `updateTickets`, which the ticket branches own. The data shape would be `waves: {startSec, intervalSec, count}[]` on `LevelDef`.
- Order modifiers, regulars/VIPs, power, fire, moving truck, dirty plates: other branches or future levels.
- A pipelined balance bot (the single-dish bot is the floor).
- Real beach scenery (levels 5-6 reuse the boulevard props with a seaside palette) and per-stop music.
- Protocol changes: none. `GameState` gained only optional fields (`stage`, `inputs`) and two events (`workStarted`, `workDone`); consumers that switch on events must ignore unknown ones.
- Onion rings / chop-then-fry chain content: the chain engine is tested on a test-only ingredient; no shipped dish uses a two-step chain yet.

## Consequences
- Levels 5 and 6 are in `LEVEL_LIST`, so they appear after level 4 in the normal unlock flow. If the owner wants them hidden until the real-phone pass is done, drop them from `LEVEL_LIST` (everything else stays).
- Any new machine is: data in `machines.ts`, a station kind, a model, a lesson. Any new level is the playbook (`docs/level-design-playbook.md`).
