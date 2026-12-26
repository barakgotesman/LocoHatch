# 0002: M2 engine rules and first scoring numbers

**Date:** 2026-12-26
**Status:** accepted (numbers to be tuned in playtests)

## Context
M2 completes the engine for levels 1-4: cutting board, cheeseburger variants, fryer and dash. Several behaviours the spec leaves open had to be pinned down, and spec open question 3 (scoring numbers) is due in M2.

## Decisions
1. **Chopping blocks the queue.** Tapping a board with a raw choppable ingredient puts it down and keeps the chef chopping until it is done; later taps wait. Long-press clear pauses the cut (progress is kept); tapping the board again resumes it. This fits tap-to-queue: "board, board, plate" chops, picks up, plates.
2. **Chopped food can be plated straight from the board** with a plate in hand, like a grill.
3. **Each cooked ingredient names its heat station** (`CookDef.station`): patty on the grill, fries in the fryer. The wrong station refuses it.
4. **Dash** is a double-tap on the same floor tile within 320 ms. It upgrades the walk the first tap queued, runs 2.2x for that path and has a 1.5 s cooldown; during cooldown it is a plain walk (never an error).
5. **Movement is exact.** Leftover distance carries past tile centres. Walking speed is 4 tiles/s, the speed the M1 phone feel test used.
6. **Scoring (first numbers).** Dish base value grows with prep: burger 100, cheeseburger 120, lettuce/tomato burger 140, deluxe 170, fries 80. Tip up to 50 scaled by patience left (doubled in the rush), perfect-timing bonus 25 per item, streak multiplier `min(4, 1 + streak)`.
7. **Star thresholds** are set so a scripted one-dish-at-a-time bot earns three stars on every seed tested; a balance test enforces it per level. One star is roughly a few in-order serves, so it needs no upgrades.

## Consequences
- New levels must pass the balance suite (`engine/balance.test.ts`): ingredients available, every station reachable, three stars reachable.
- The bot does not pipeline stations, so a skilled player beats it; thresholds may rise after playtests.
