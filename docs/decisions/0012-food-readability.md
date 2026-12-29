# 0012: Food readability (stable colours, readable burgers)

Status: accepted. Rendering only; no engine rule or score changes.

## Player feedback

1. "When I grill a hamburger and take it from the grill to the table, the colour of the meat changes
   and it is not clear why."
2. "When I place ingredients in the bread of the hamburger it is not clear in 3D what it contains."

## Point 1: verified cause

Checked in code and on a 390x844 viewport (level 1, state injected through the dev hooks, same
patty cooked, `perfect` false vs true; shots in `design-refs/shots/before-L1/`).

- (a) CONFIRMED, main cause. `foodPerfectMat` (materials.ts) added a gold emissive (`#FFC857`, 0.35)
  to every item with `perfect: true`. The engine sets `perfect` at the moment the food is pulled
  inside its golden window (`engine/stations/heat.ts`, `isPerfect`), so the patty is brown on the grill and turns
  pale gold in the hand, on the counter and on the plate. The brown cooked patty and the gold
  perfect patty are visibly different colours of the same meat, with no explanation.
- (b) Real but minor. `HeatGlow` (effects.tsx) lays an additive orange decal at grill height plus
  the heat arrow and bar sit over the food, so on the grill the patty is a little warmer than
  elsewhere. It does not recolour the item and is left alone (it is the "this is hot" signal).
- (c) Not present in this code: the food material has surface mottling and bump, no outline or rim
  shader, so nothing darkens the item between grill and counter.

## Point 1: decision

One stable colour per cook state wherever the item is (raw pink, cooked brown with grill marks,
burnt black). A perfect pull is a separate, shape-based cue:

- No recolouring: `foodPerfectMat` is removed, every food uses `foodMat`.
- A small gold star floats above the item and is part of the item's own merged geometry (cached
  variant per model), so it stays one draw call per item. On a plate one star floats above the
  stack when any ingredient was perfect (it is baked into the top part, never one per item).
  Shape (a star), not colour, is the signal, and it is static, so reduced motion needs nothing.
- At the moment of the pull a short star burst plays at the station (particle pool, no draw calls;
  the pool already honours reduced motion).

## Point 2: decision

- A plated stack (heel, fillings, crown, side items) is merged into ONE cached geometry per distinct
  contents, instead of one mesh per layer. A burger on a plate goes from 2 + n meshes to 2, which
  pays for the extra detail below.
- Plated fillings are built wider than the bun so they peek out: lettuce as a ruffled scalloped
  layer, tomato as a ring of red slices with pale flesh, cheese as a larger diamond whose corners
  droop over the edge, patty slightly wider and a clear brown band. Each keeps its own colour
  and its own silhouette.
- When a bun has fillings, the crown is lifted and tilted toward the camera, leaving a visible gap
  and showing the layers from the front. An empty bun stays closed.
- No ingredient icon row: it would need a sprite per plate; skipped to protect the draw-call budget.
