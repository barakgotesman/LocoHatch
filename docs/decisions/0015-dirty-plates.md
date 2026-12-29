# 0015: Dirty plates and the sink (level 7)

**Date:** 2026-12-28
**Status:** accepted (numbers to be tuned in playtests)

## Decision
- Level flag `dirtyPlates: true` (plus `twists: ['dirtyPlates']` for the difficulty weight). `recyclePlate(s, used)` in `engine/stations/rack.ts` sends a used plate (served, or thrown out with food) to `GameState.dirty` instead of the clean pool. An empty plate in the trash still returns clean. `dirty` exists only on flagged levels, so levels 1-6 states are byte-identical.
- New station kind `sink`: attended, like chopping. An empty-handed chef taps it and stays; `SINK.washSec` (content/sink.ts) of standing there washes one plate, which goes into the clean pool (the racks). Walking away pauses; tapping resumes. Full hands: `handsFull`; nothing dirty: `invalid`. New event `plateWashed`.
- No deadlock: every plate is clean in the pool, dirty at the sink, in a hand or on a station, and the total is conserved (tested). A chef with empty hands can always wash a dirty plate, and a held spare plate can always go back into a rack.
- Level 7 has fewer plates than open orders (`base 3, perChef 1`), so washing is part of the loop. The sink is at the far end from the hatch.
- Rendering: the sink model shows the dirty count as a leaning, stained pile (shape, not colour); a wash bar shows progress. Tutorial lesson `sink` teaches it.
