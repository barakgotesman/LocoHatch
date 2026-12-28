# 0010: Kitchen readability on a phone

Status: in progress. Scope: camera fit, sizes of things, forgiving taps, portrait-first layouts for levels 1-6.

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

(filled in at the end)
