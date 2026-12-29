# 0007: End-of-level co-op awards

Status: built. Celebratory only: no "worst player" award exists or may be added.

## What was built

- **Engine tallies** (`packages/shared/src/engine/serving.ts`, `tally()`): `GameState.chefStats[chef]` holds small integers per chef: `chops`, `plated`, `served`, `perfect`, `passed`, `burntTrashed`, plus optional `fires`. They are derived from the tick's events after all rules ran, so they never affect gameplay, use no RNG or timers, and allocate nothing per tick beyond the events already produced. `GameState.placedBy` (counter id -> chef who left something there) lets a teammate's pickup count as a pass for the giver. Chops are counted at the board (the `chopped` event carries no chef).
- **Content** (`packages/shared/src/content/awards.ts`): award definitions as data.
- **`computeAwards(stats, defs)`** (`engine/results.ts`): pure and deterministic, unit-tested in `engine/awards.test.ts`.
- **Level end**: `step` attaches `awards` to the `levelEnd` event. In co-op the server runs `step`, so the server is the authority; clients never send stats.
- **UI**: `features/play/AwardStrip.tsx` draws cards on the results screen: award icon, the winner's chef colour and shape badge, short caption. Pop-in entrance after the stars (skipped under reduced motion). Icons are inline SVG (`awardIcons.tsx`).

## Awards

| id | name | stat | min | rule |
| --- | --- | --- | --- | --- |
| fireHero | Fire hero | fires | 1 | never triggers until a level counts fires (L11+) |
| bestPass | Best pass | passed | 2 | team only |
| fastChopper | Fastest chopper | chops | 3 | |
| goldenTouch | Golden touch | perfect (golden-window items on plates the chef served) | 2 | |
| platePro | Plate pro | plated | 4 | team only |
| hatchHero | Hatch hero | served | 3 | team only |
| cleanUp | Clean-up crew | burntTrashed | 1 | team only |

## Rules and tunables

- Winner needs `min` and a lead of at least `lead` (1 = strictly greater) over the runner-up. **Ties are skipped, never shared.**
- A stat absent for every chef never awards (this is how fire stays silent before L11).
- A chef takes at most `MAX_AWARDS_PER_CHEF` (2). Awards are decided in table order; once a chef is capped their later awards are skipped, not passed to the runner-up.
- All numbers live in `content/awards.ts`.

## Solo

Awards with `needsTeam: false` appear as personal highlights when the stat reaches `min` (no comparison), at most `MAX_SOLO_HIGHLIGHTS` (2). Team-only awards never show in solo. Highlights are always shown with the player's own chef colour.

## Protocol

Optional `awards: [{ id, seat }]` on the `levelEnd` event (inside `game:events`). Validated by `LevelEndEventSchema`; an older server's event without it stays valid, and unknown ids are skipped by the UI. See `docs/protocol.md`.

## Dev preview

`?awards=preview` (dev builds only, `import.meta.env.DEV`) opens the results with sample awards.

## Open questions

- Thresholds are first guesses; tune after real co-op sessions (a 2-minute level may yield few chops).
- Perfect pulls are credited to the chef who served the plate, not the one who pulled the food. Could be tracked at the heat station if players care.
- Captions are English text; a localisation pass should resolve `name` by key.
- Sound for the award pop is not added yet.
- A late-joining phone that misses the `levelEnd` event shows no awards (the snapshot carries `chefStats`, so it could recompute with `computeAwards`).
