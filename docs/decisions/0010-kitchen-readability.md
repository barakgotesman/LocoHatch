# 0010: Kitchen readability on a phone

Status: done except level 6 (follow-up). Scope: camera fit, sizes of things, forgiving taps, portrait-first layouts for levels 1-6.

## Problem

On a 390 px wide phone the kitchen reads small. `CameraRig` fitted the whole grid with generous
margins (`cols/2 + 1.1` wide), and level grids were nearly square (5-9 columns, 8-10 rows) while the
screen is tall, so the truck sat in a band in the middle. A 9-column level gave about 35 px per tile,
under the 44 pt touch-target rule.

Rejected: switching the game to landscape. The short screen side limits tile size either way, so
landscape is as small or smaller, and it breaks the portrait-first design. Landscape and desktop keep
working through the same adaptive camera.

## Plan (cheap and high value first, one commit per step)

1. Measure: 390x844 viewport, levels 1-6, px per tile and draw calls (dev hook `window.__loco`).
2. Tighter camera fit with named tunables (fov, elevation, margins) in one config object.
3. Read at small size: larger chefs, held items, food and station tops via model config; rim light
   or outline for food through shared materials (no new draw calls; stay under 100).
4. Forgiving taps: a bare-floor tap within about 44 pt of a station counts as that station. Pure
   picking function with a unit test; invisible hit boxes stay.
5. Portrait-first layouts for levels 1-6: 5-6 columns, 10-11 rows, hatch on top, stations running
   down, same recipes and balance intent. Fall back to levels 1-3 if risky.
6. Verify: typecheck, test:fast, lint, build once; final screenshots (no e2e).

## Measurements before (390x844, Pixel 7 emulation, one chef)

| Level | Grid | px per tile (x) | Truck width px | Draw calls |
|---|---|---|---|---|
| 1 | 7x9 | 42.7 | 299 | 66 |
| 2 | 9x8 | 35.2 | 317 | 73 |
| 3 | 5x10 | 54.3 | 271 | 68 |
| 4 | 8x9 | 38.5 | 308 | 73 |
| 5 | 9x9 | 35.0 | 315 | 78 |
| 6 | 9x10 | 34.9 | 314 | 82 |

(Screenshots live in the git-ignored `design-refs/`.)

## What was done

1. **Measured** (table above). Screenshots and numbers come from the dev hook `window.__loco`
   (`project`, `renderInfo`) on a 390x844 viewport.
2. **Camera.** `rendering/cameraFit.ts`: pure `fitCamera()` plus the `CAMERA_FIT` config (fov 35,
   elevation 66 -> 69 deg, side margin 1.1 -> 0.62 tiles, queue-side margin 2.7, bottom margin 2.7).
   The bottom margin is on purpose: the HUD pills and the pause button cover the lowest ~130 px of
   a phone, and with a smaller margin the last row (trash, a chef spawn row) was hidden behind
   them. Landscape and desktop still work through the depth term of the same function (unit test).
3. **Reads at small size.** `rendering/sizes.ts` (`READ_SCALE`: chef 1.14, held 1.25, station items
   1.18) applied on wrapping groups. Food material shader (`foodMat`, `foodPerfectMat`) gets a
   warm outline on silhouettes plus a faint rim, computed from the view angle: no new meshes or
   materials. Station tops were not scaled (they already fill their tile).
4. **Forgiving taps.** `rendering/tapPick.ts`: `pickStationNearTap()` (pure, tested) with `TAP_PICK`
   tunables. Each station is treated as at least 44 px on screen plus 10 px of slack, nearest
   centre wins. The reach is deliberately not larger: the centre of the free tile beside a station
   is one tile (40-55 px) away and must stay a walk. Hit boxes unchanged; the Scene sends the usual
   `tapStation` intent.
5. **Layouts.** Levels 1, 2, 4 are 6x10 and level 5 is 6x11. Level 3 (5x10) was already portrait.
   Level 6 (9x10, 33 stations) was not reshaped: it needs a redesign of three walls plus a bottom
   row and is a follow-up. Environment scenery reads the grid size (`envLayout`), so no scenery
   change was needed; it was checked on screenshots.
   - Balance: shorter walks raised the scripted bot's scores on L1, L2 and L5. Star lines were
     retuned from the bot's worst seed (rule from the playbook): L1 500/2000/4400 -> 700/2700/6000,
     L2 550/2200/4300 -> 800/3000/6000, L5 700/1900/3700 -> 750/2100/4100. L4 unchanged. The
     difficulty table still orders (L1 49.5, L2 58.4, L3 59.2, L4 59.2, L5 72.8, L6 86.5).
   - Golden hashes for levels 1, 2, 4 were regenerated deliberately (layouts changed on purpose).
   - Table 0003 sizes are superseded by this file for levels 1, 2, 4.

## Measurements after (390x844, one chef, mid-game with a bun on a counter)

| Level | Grid | px per tile (x) | Truck width px | Draw calls |
|---|---|---|---|---|
| 1 | 6x10 | 53.5 (was 42.7) | 321 | 69 (was 66) |
| 2 | 6x10 | 53.5 (was 35.2) | 321 | 71 (was 73) |
| 3 | 5x10 | 55.0 (was 54.3) | 275 | 72 (was 68) |
| 4 | 6x10 | 53.5 (was 38.5) | 321 | 77 (was 73) |
| 5 | 6x11 | 51.5 (was 35.0) | 309 | 82 (was 78) |
| 6 | 9x10 | 37.9 (was 34.9) | 341 | 86 (was 82) |

Draw-call differences are what is on screen at capture time (held and plated food), not the
changes in this document, which add no meshes. All stay under 100 with one chef; the playbook's
estimate of +18 for four chefs puts level 6 over 100, which is a pre-existing risk (level 6 was
82 + 18 before). Screenshots: `design-refs/final-L1.png` ... `final-L6.png` (git-ignored).

## Follow-ups and risks

- Level 6 reshape (and the matching star retune).
- A real-phone pass for the 44 px tile target (51-55 px now on 6-column levels, 38 px on level 6)
  and for the new tap reach and chef scale in co-op with four chefs.
- Level 6 and 9-column levels remain width limited; only a reshape improves them.
- Not run: Playwright e2e (by instruction). The e2e specs use station ids, not coordinates, but
  were not executed against the new layouts.
