import type { LevelDef, StationDef } from '../types.js';

/** Build a run of hatch tiles. */
function hatches(xs: number[]): StationDef[] {
  return xs.map((x, i) => ({ id: `hatch-${i}`, kind: 'hatch', pos: { x, y: 0 } }));
}

/**
 * Level 8, Beach: Sunset Rush, the gate of the Beach district. The whole beach menu on the level
 * 6 truck (9 x 10), with the burger parts moved to the top row, the fryer in the top-right
 * corner and the drinks down the right wall. The new element is spawn waves: the orders do not
 * trickle in, they arrive in bursts after a calm gap. The gap is for prepping (chop, toast, fill
 * the fryer); a short tone and a pulse on the order rail warn a few seconds before each burst.
 */
export const LEVEL_8: LevelDef = {
  id: '8',
  name: 'Beach: Sunset Rush',
  cols: 9,
  rows: 10,
  stations: [
    ...hatches([3, 4, 5]),
    { id: 'crate-bun', kind: 'crate', pos: { x: 0, y: 0 }, ingredient: 'bun' },
    { id: 'crate-patty', kind: 'crate', pos: { x: 1, y: 0 }, ingredient: 'patty' },
    { id: 'plates-fries', kind: 'plateRack', pos: { x: 6, y: 0 } },
    { id: 'fryer-0', kind: 'fryer', pos: { x: 7, y: 0 } },
    { id: 'crate-fries', kind: 'crate', pos: { x: 8, y: 0 }, ingredient: 'fries' },
    { id: 'crate-steak', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'steak' },
    { id: 'grill-0', kind: 'grill', pos: { x: 0, y: 3 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 0, y: 4 } },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 5 } },
    { id: 'sauce', kind: 'sauce', pos: { x: 0, y: 6 }, ingredient: 'sauce' },
    { id: 'crate-toast', kind: 'crate', pos: { x: 0, y: 7 }, ingredient: 'toastedBun' },
    { id: 'toaster-0', kind: 'toaster', pos: { x: 0, y: 8 } },
    { id: 'crate-cheese', kind: 'crate', pos: { x: 8, y: 2 }, ingredient: 'cheese' },
    { id: 'crate-onion', kind: 'crate', pos: { x: 8, y: 3 }, ingredient: 'onion' },
    { id: 'board-0', kind: 'board', pos: { x: 8, y: 4 } },
    { id: 'board-1', kind: 'board', pos: { x: 8, y: 5 } },
    { id: 'crate-lemon', kind: 'crate', pos: { x: 8, y: 6 }, ingredient: 'lemon' },
    { id: 'crate-cup', kind: 'crate', pos: { x: 8, y: 7 }, ingredient: 'cup' },
    { id: 'tap-0', kind: 'tap', pos: { x: 8, y: 8 } },
    { id: 'blender-0', kind: 'blender', pos: { x: 2, y: 9 } },
    { id: 'crate-ice', kind: 'crate', pos: { x: 3, y: 9 }, ingredient: 'iceCream' },
    { id: 'crate-straw', kind: 'crate', pos: { x: 4, y: 9 }, ingredient: 'strawberry' },
    { id: 'crate-choc', kind: 'crate', pos: { x: 5, y: 9 }, ingredient: 'chocolate' },
    { id: 'blender-1', kind: 'blender', pos: { x: 6, y: 9 } },
    { id: 'trash', kind: 'trash', pos: { x: 7, y: 9 } },
    { id: 'counter-0', kind: 'counter', pos: { x: 3, y: 4 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 4, y: 4 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 5, y: 4 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 4, y: 7 } },
  ],
  chefSpawns: [
    { x: 4, y: 5 },
    { x: 3, y: 5 },
    { x: 5, y: 5 },
    { x: 2, y: 5 },
  ],
  durationSec: 170,
  recipes: ['onionBurger', 'steakBurger', 'fries', 'lemonade', 'strawberryShake', 'chocolateShake'],
  patienceSec: 55,
  // Unused for timing (waves replace the schedule) but kept equal to the first wave's start.
  firstTicketSec: 8,
  spawnIntervalSec: 12,
  rushSec: 30,
  rushSpawnIntervalSec: 8,
  maxOpenTickets: 5,
  // 6 plates solo (5 open orders + 1), +1 per extra chef.
  plates: { base: 5, perChef: 1 },
  twists: ['waves'],
  // A calm gap to prep in, then a burst: 3, 3, then 3 customers.
  waves: [
    { startSec: 8, intervalSec: 3.5, count: 3 },
    { startSec: 62, intervalSec: 3.5, count: 3 },
    { startSec: 114, intervalSec: 3.5, count: 3 },
  ],
  // Set from the bot's worst seed (about 5060): 3 stars is just under it, 2 about half, 1 about 13 %.
  starScores: [650, 2500, 5000],
};
