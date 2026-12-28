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
 * Level 12, White City: Habima Interval, the district's gate level. The theatre empties at the
 * interval, so many tickets are COMBOS: two or three dishes for one party, served part by part
 * (decision 0014, `LevelDef.combos`). Nothing new on the menu: every dish was taught on levels 9-11,
 * so the pressure is coordination, which is also why the kitchen splits into three work areas
 * (pita and falafel left and right, burgers and fries on the grills, shakes along the bottom).
 */
export const LEVEL_12: LevelDef = {
  id: '12',
  name: 'White City: Habima Interval',
  cols: 9,
  rows: 10,
  stations: [
    ...hatches([3, 4, 5]),
    { id: 'crate-pita', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'pita' },
    { id: 'toaster-0', kind: 'toaster', pos: { x: 0, y: 3 } },
    { id: 'toaster-1', kind: 'toaster', pos: { x: 0, y: 4 } },
    { id: 'crate-toast', kind: 'crate', pos: { x: 0, y: 5 }, ingredient: 'toastedBun' },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 6 } },
    { id: 'hummus', kind: 'sauce', pos: { x: 0, y: 7 }, ingredient: 'hummus' },
    { id: 'sauce', kind: 'sauce', pos: { x: 0, y: 8 }, ingredient: 'sauce' },
    { id: 'fryer-0', kind: 'fryer', pos: { x: 8, y: 2 } },
    { id: 'fryer-1', kind: 'fryer', pos: { x: 8, y: 3 } },
    { id: 'crate-falafel', kind: 'crate', pos: { x: 8, y: 4 }, ingredient: 'falafel' },
    { id: 'grill-0', kind: 'grill', pos: { x: 8, y: 5 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 8, y: 6 } },
    { id: 'crate-steak', kind: 'crate', pos: { x: 8, y: 7 }, ingredient: 'steak' },
    { id: 'crate-cheese', kind: 'crate', pos: { x: 8, y: 8 }, ingredient: 'cheese' },
    { id: 'trash', kind: 'trash', pos: { x: 8, y: 9 } },
    { id: 'blender-0', kind: 'blender', pos: { x: 2, y: 9 } },
    { id: 'crate-ice', kind: 'crate', pos: { x: 3, y: 9 }, ingredient: 'iceCream' },
    { id: 'crate-choc', kind: 'crate', pos: { x: 4, y: 9 }, ingredient: 'chocolate' },
    { id: 'blender-1', kind: 'blender', pos: { x: 5, y: 9 } },
    { id: 'crate-fries', kind: 'crate', pos: { x: 6, y: 9 }, ingredient: 'fries' },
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
  recipes: ['falafelPita', 'hummusPita', 'steakBurger', 'fries', 'chocolateShake'],
  patienceSec: 81,
  firstTicketSec: 3,
  spawnIntervalSec: 13.5,
  rushSec: 35,
  rushSpawnIntervalSec: 8.1,
  maxOpenTickets: 4,
  plates: { base: 6, perChef: 1 },
  // Every combo part is on the menu (the validator checks); a combo is one shared, longer timer.
  combos: {
    options: [
      { recipes: ['falafelPita', 'fries'], weight: 3 },
      { recipes: ['hummusPita', 'chocolateShake'], weight: 3 },
      { recipes: ['steakBurger', 'fries', 'chocolateShake'], weight: 2 },
      { recipes: ['falafelPita', 'fries', 'chocolateShake'], weight: 2 },
    ],
    chance: 0.45,
    maxOpen: 2,
  },
  twists: ['combos'],
  // TEMPORARY: the one-dish test bot cannot survive this gate level's target (about 130), so it is paced
  // below level 11. Retune with the pipelining bot, then remove this flag.
  breather: true,
  starScores: [1000, 3800, 7700],
};
