# 0011: Plate limit and returning plates

**Date:** 2026-12-28
**Status:** accepted (numbers to be tuned in playtests)

## Context
The plate rack handed out a fresh plate on every tap, so plates were unlimited. A chef holds one thing and a counter holds one thing, so a spare empty plate in hand had nowhere legal to go when the counters were full, and spare plates piled up on counters (worse in co-op). The spec said levels 1-6 have unlimited plates; the owner decided to change that.

## Decision
1. **Return to rack.** Tapping a plate rack while holding an **empty** plate puts it back (the shared plate count goes up). A plate with food on it cannot go back (`blocked: plateUsed`; trash or serve it). Holding an ingredient is still `handsFull`.
2. **Plate cap.** Each level has a fixed number of plates in total. One **shared pool** (`GameState.plates`) holds the plates not in play; every rack of a level draws from it (level 4 has two racks). Tapping a rack with empty hands when the pool is empty is `blocked: noPlates`; the chef shakes and the usual blocked sound plays.
3. **Plates come back after use.** Serving a plate, or trashing a plate (with or without food), returns it to the pool at once. A plate refused at the hatch stays in hand. The pool can never drain for good: every plate is either in the pool, in a chef's hands or on a station, and leaves play only by serve or trash, which return it.
4. **Numbers.** Data lives in `LevelDef.plates` as `{ base, perChef }`; the total is `base + perChef x chefs`. Rule of thumb for levels 1-6: `base` is the most orders open at once and `perChef` is 1, so a solo chef has "open orders + 1" plates and each extra chef adds one for their hands. This only stops spam: with this many plates a chef is never forced to stall, and one star stays reachable with no upgrades.

| Level | Open orders | `plates` | Total for 1 / 2 / 3 / 4 chefs |
|---|---|---|---|
| 1 | 3 | base 3, perChef 1 | 4 / 5 / 6 / 7 |
| 2 | 3 | base 3, perChef 1 | 4 / 5 / 6 / 7 |
| 3 | 3 | base 3, perChef 1 | 4 / 5 / 6 / 7 |
| 4 | 4 | base 4, perChef 1 | 5 / 6 / 7 / 8 |
| 5 | 4 | base 4, perChef 1 | 5 / 6 / 7 / 8 |
| 6 | 5 | base 5, perChef 1 | 6 / 7 / 8 / 9 |

A level that leaves `plates` out gets the same rule (`base = maxOpenTickets, perChef = 1`). Levels 7+ will set a tighter `base` (the dirty-plate loop makes plates a resource).

5. **Upgrades.** The spec's "bigger plate rack" upgrade adds plates: `plateTotal(level, chefs, extraPlates)` takes the bonus and `createGame` passes it through. The upgrades themselves are not built.
6. **Rendering.** The rack model shows the pool by the height of its stacks (shape, never colour alone). The geometry is swapped when the count changes, so the instanced rack costs the same number of draw calls as before.

## Dirty plates (level 7+): the extension point
Decision 0009 plans a level flag `dirtyPlates` (a sink; used plates return dirty to a slot and are washed). It is **not built** and the flag does not exist yet. All plate recycling goes through one function, `recyclePlate` in `engine/step.ts`, called by serve and trash. Today it adds one plate to the pool. When the sink arrives, `recyclePlate` is the single place that checks the level flag and puts a served plate into the dirty slot instead; washing then calls the same "add to pool" step. Nothing else needs to change, and the conservation test (pool + hands + stations + dirty slot = total) gains the slot.

## Engine and protocol
- `GameState.plates: number` (the pool). New event `plateReturned { chef, stationId }`; new block reasons `noPlates` and `plateUsed`. Award tallies are unaffected (a return is not a "pass").
- Old content is unchanged: the golden tests for levels 1-4 keep their hashes once the new additive field is left out of the hash, like the award tallies (the cap never binds for the frozen bot).
- Snapshots carry `state: unknown`, so `plates` rides along with no schema change; `docs/protocol.md` notes it. Nothing persisted on the device changes (progress stores stars and unlocks only), so no migration.

## Spec changes
Spec section 2 "Carrying and plates" and the rules table now say: levels 1-6 have a limited, generous plate pool that returns on serve or trash and can be put back empty; level 7+ adds washing.
