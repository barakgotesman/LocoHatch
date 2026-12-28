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
 * Level 11, White City: the sabich stand. The one new element is ORDERED assembly: a sabich is
 * built layer by layer (pita, hummus, fried eggplant, egg, tahini) and a wrong layer is refused,
 * so the chef must have the next layer ready before reaching for it. Pita, hummus and tahini line
 * the left wall; the eggplant fryers and the egg grill face them across the truck; the salad bar
 * and the lemonade corner sit along the bottom. The sabich is the one deliberate long dish (10
 * handled steps); everything else on the menu is 8 or fewer.
 */
export const LEVEL_11: LevelDef = {
  id: '11',
  name: 'White City: Sabich Stand',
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
    { id: 'board-2', kind: 'board', pos: { x: 2, y: 9 } },
    { id: 'crate-lettuce', kind: 'crate', pos: { x: 3, y: 9 }, ingredient: 'lettuce' },
    { id: 'crate-tomato', kind: 'crate', pos: { x: 4, y: 9 }, ingredient: 'tomato' },
    { id: 'crate-onion', kind: 'crate', pos: { x: 5, y: 9 }, ingredient: 'onion' },
    { id: 'board-0', kind: 'board', pos: { x: 6, y: 9 } },
    { id: 'board-1', kind: 'board', pos: { x: 7, y: 9 } },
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
  durationSec: 160,
  recipes: ['sabich', 'falafelPita', 'salad', 'lemonade'],
  patienceSec: 72,
  firstTicketSec: 3,
  spawnIntervalSec: 11,
  rushSec: 30,
  rushSpawnIntervalSec: 7,
  maxOpenTickets: 5,
  // 5 plates solo (4 open orders + 1), +1 per extra chef: generous, only stops plate spam.
  plates: { base: 5, perChef: 1 },
  // Set from the bot's worst seed (about 6600): 3 stars is just under it.
  starScores: [1000, 3400, 6700],
};
