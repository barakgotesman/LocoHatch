# 0003: Level environments and layouts (levels 1-4)

Status: accepted. Scope: levels 1-4 only; no mid-campaign systems.

## Decisions

- **Environment is data.** `packages/shared/src/content/envs.ts` holds one `LevelEnvDef` per level:
  time of day, sky and fog, ground colours, light, weather kind and count, scenery set and ambient
  life counts. The engine never reads it. The renderer reads it in `rendering/env/`
  (`LevelEnvironment`, mounted once from `Scene.tsx`), so a new level adds data, not rules.
- **Kitchen stays shared.** Only the sky, street, light and surroundings change per level; floor,
  stations and truck keep one look so the HUD and stations read the same everywhere.
- **Cheap by construction.** Scenery is baked into two merged geometries (lit and unlit), weather
  is one InstancedMesh, pedestrians/vehicles are single-mesh models. Counts scale down on weak
  devices (`QUALITY.weather`, `QUALITY.ambient`). Decoration uses `decoRandom` with a per-level
  seed, never the game RNG.
- **Reduced motion.** Pedestrians and traffic stand still, weather is laid out once and held, birds
  stay put, and lightning is off.
- **Hatch stays on the top row.** The renderer fixes the hatch wall and the queue to row 0, so
  layout variety comes from hatch x positions and count (L2 two serving ends, L4 four hatches).
- **Camera.** The rig already fits any cols x rows (5x10, 8x9 and 9x8 checked at 412x915 and
  1440x900). Only a few tiles of pavement show behind the queue, so frontage sits at z = -4.

## Table

| Level | Environment | Layout (cols x rows) | Added challenge | Star scores |
|---|---|---|---|---|
| 1 Office Park: Lunch | Bright noon, glass towers, parked cars, dust motes | 7x9, unchanged | None; the friendly level | 500 / 2000 / 4400 |
| 2 Salad Days | Golden afternoon, tree-lined boulevard, bike lanes, drifting leaves, dog walker | 9x8 wide galley: hatches at x 1-2 and 6-7, crates on the left wall, grills and boards on the right, small island | Two serving ends; every lettuce or tomato burger crosses the truck; trash far corner | 550 / 2200 / 4300 |
| 3 Say Cheese | Rainy overcast, shop fronts, wet road, puddles, traffic, gentle lightning | 5x10 long thin: central island of three counters leaves two one-tile lanes | Passing in single file (co-op); plate rack far from the hatch; lettuce detour | 800 / 3200 / 6800 |
| 4 Fry Day | Neon night market, string lights, lanterns, fireflies | 8x9 wide: grills left wall, fryers right wall, two islands | Two clocks at opposite ends; fries rack on the far side; trash in the far corner | 800 / 3000 / 6000 |

## Star scores

Scores are set from the scripted bot in `balance.test.ts` (5 seeds): the lowest bot score must
still reach three stars. Bot results with the new layouts: L1 4575-4747, L2 4472-5579, L3
7441-8270, L4 6529-8677. L2 was first drafted with boards on the far wall and the bot dropped to
2364-4590, which made level 2 punishing; the boards moved to x = 7 and the 3-star line is 4300.
L3 and L4 thresholds rose because their new dishes score more per ticket.
`chopping.test.ts` now chops before starting the patty: on a wide truck a patty put down first
burns during the walk, and that test is about mechanics, not walking time.
