import type { LevelDef, StationDef } from '../types.js';

/**
 * Build a run of hatch tiles along the top wall.
 * @param xs - hatch columns
 * @returns the hatch stations
 */
function hatches(xs: number[]): StationDef[] {
  return xs.map((x, i) => ({ id: `hatch-${i}`, kind: 'hatch', pos: { x, y: 0 } }));
}

/**
 * Level 19, Jaffa Port: Clock Tower Cats (a build-up). The one new element is the WANDERING CAT: a
 * ginger cat that patrols the middle of the 9 x 10 kitchen on a fixed loop (it pads across the
 * floor, sits for a moment, and pads on). The cat is purely an obstacle: it blocks the tile it
 * stands on and the one it is walking into, never hurts anything, and a chef it walks onto is
 * moved to the nearest free tile with no penalty. Because its loop is data and a function of the
 * tick alone, every phone sees the cat in the same place and a replay repeats it exactly.
 *
 * The cat only ever uses the open band across the middle (rows 5 and 6); the two lanes along
 * the walls and the hatch walkway stay clear, so it never closes the only route (the reachability
 * test checks every tick of its loop; the longest closure is well under two seconds).
 *
 * Menu: the pita stand's dishes (existing recipes only; fish dishes are added after the merge).
 * Pita, hummus, tahini and the plates line the left wall, the fryers, eggplant, falafel, grill
 * and eggs the right, so most dishes cross the middle, and so does the cat.
 */
export const LEVEL_19: LevelDef = {
  id: '19',
  name: 'Jaffa Port: Clock Tower Cats',
  cols: 9,
  rows: 10,
  stations: [
    ...hatches([3, 4, 5]),
    { id: 'crate-pita', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'pita' },
    { id: 'toaster-0', kind: 'toaster', pos: { x: 0, y: 3 } },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 4 } },
    { id: 'hummus', kind: 'sauce', pos: { x: 0, y: 5 }, ingredient: 'hummus' },
    { id: 'tahini', kind: 'sauce', pos: { x: 0, y: 6 }, ingredient: 'tahini' },
    { id: 'crate-cup', kind: 'crate', pos: { x: 0, y: 7 }, ingredient: 'cup' },
    { id: 'crate-lemon', kind: 'crate', pos: { x: 0, y: 8 }, ingredient: 'lemon' },
    { id: 'fryer-0', kind: 'fryer', pos: { x: 8, y: 2 } },
    { id: 'fryer-1', kind: 'fryer', pos: { x: 8, y: 3 } },
    { id: 'crate-eggplant', kind: 'crate', pos: { x: 8, y: 4 }, ingredient: 'eggplant' },
    { id: 'crate-falafel', kind: 'crate', pos: { x: 8, y: 5 }, ingredient: 'falafel' },
    { id: 'grill-0', kind: 'grill', pos: { x: 8, y: 6 } },
    { id: 'crate-egg', kind: 'crate', pos: { x: 8, y: 7 }, ingredient: 'egg' },
    { id: 'trash', kind: 'trash', pos: { x: 8, y: 8 } },
    { id: 'tap-0', kind: 'tap', pos: { x: 1, y: 9 } },
    { id: 'board-0', kind: 'board', pos: { x: 2, y: 9 } },
    { id: 'counter-0', kind: 'counter', pos: { x: 3, y: 9 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 5, y: 9 } },
    { id: 'crate-fries', kind: 'crate', pos: { x: 7, y: 9 }, ingredient: 'fries' },
    { id: 'counter-2', kind: 'counter', pos: { x: 3, y: 3 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 4, y: 3 } },
    { id: 'counter-4', kind: 'counter', pos: { x: 5, y: 3 } },
    { id: 'counter-5', kind: 'counter', pos: { x: 4, y: 8 } },
  ],
  movers: [
    {
      id: 'cat-0',
      kind: 'cat',
      // A rectangle through the middle band: across the top row, down, back along the bottom row, up.
      path: [
        { x: 2, y: 5 },
        { x: 6, y: 5 },
        { x: 6, y: 6 },
        { x: 2, y: 6 },
      ],
      pingPong: false,
      // Sits for 1.5 s at each corner, then pads four tiles in 3 s (a lazy cat, never a sprint).
      dwellTicks: 30,
      travelTicks: 60,
      phase: 0,
    },
  ],
  chefSpawns: [
    { x: 3, y: 7 },
    { x: 2, y: 7 },
    { x: 5, y: 7 },
    { x: 6, y: 7 },
  ],
  durationSec: 160,
  recipes: ['hummusPita', 'falafelPita', 'sabich', 'fries', 'lemonade'],
  patienceSec: 70,
  firstTicketSec: 3,
  spawnIntervalSec: 11,
  rushSec: 30,
  rushSpawnIntervalSec: 7,
  maxOpenTickets: 5,
  // 6 plates solo (5 open orders + 1), +1 per extra chef: generous, only stops plate spam.
  plates: { base: 5, perChef: 1 },
  twists: ['movers'],
  starScores: [950, 3500, 7100],
};
