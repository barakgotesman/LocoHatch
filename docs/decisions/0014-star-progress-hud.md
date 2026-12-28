# 0014 Star progress in the HUD

Status: accepted

## Context
The bottom-left HUD plate showed a star icon next to a bare score. It looked like a rating but
carried only points, so a player could not tell how close they were to the next star. Player
feedback: "the stars UI in the left corner is useless".

## Decision
Replace it with a star meter (`features/play/StarMeter.tsx`):
- The score is a plain number with no star icon.
- Under it a slim bar fills from 0 to the level's third star score. Three star marks sit on the bar
  at their own thresholds (`LevelDef.starScores`), so the distance to the next mark is visible.
- Earned stars are solid gold with a dark edge; unearned are hollow with a dashed outline. Shape
  carries the state, not colour alone. An earned star pops once (scale from 2.2); under reduced
  motion the star just changes from hollow to solid. No new sound: the earn is already marked by
  the score pop, and no existing cue fits.
- Which stars are earned comes from the engine's `starsFor`, computed in `hudStore.sync` and stored
  with the thresholds. The component never recomputes a rule. Co-op uses the same shared score.
- The combo pill stays above it unchanged. The plate keeps the HUD tag look (solid navy, no
  translucency) and the layer keeps `pointer-events: none`.
- Accessible name: "Score 1200, 2 of 3 stars" (`role="status"` plus `aria-label`).
- Layout numbers (width, star size, bar thickness, pop) live in `STAR_METER` in `starProgress.ts`;
  the pure helpers `markFractions`, `fillFraction`, `meterLabel` are unit tested, including a score
  past the third star and equal or zero thresholds.

## Consequences
- The plate is about 176 px wide and about 62 px tall, wider than the old score pill (about 100 px
  wide, 56 px tall). It stays left of the pause button and clear of the timer and the bottom of the
  truck at 390x844 (checked on level 1).
- `HudState` gained `stars` and `starScores`; both reset with the store.
- The "gap to next star" is shown as distance on the bar, not as a number, to keep text minimal.
