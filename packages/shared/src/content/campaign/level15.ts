import type { LevelDef, StationDef } from '../types.js';

/** A run of hatch tiles along the top wall; a wide hatch is easier to tap on a phone. */
function hatches(xs: number[]): StationDef[] {
  return xs.map((x, i) => ({ id: `hatch-${i}`, kind: 'hatch', pos: { x, y: 0 } }));
}

/**
 * Level 15, Market: Allenby Wiring. The generator arrives: a pizza, fries and shake menu on a
 * tall 9 x 11 market stall, run off a small generator. The ovens, fryers and blenders all draw
 * power while they work; the generator carries 6 units, so two ovens, or an oven and a blender,
 * run happily but an oven, a fryer and a blender together blow the fuse. A brown-out only stops
 * the clocks (nothing burns, nothing is lost) until a chef runs to the fuse box at the far
 * bottom corner and holds the switch for a moment, which is the cost: a long trip from the hatch.
 * The player's puzzle is which machines to keep busy at once.
 */
export const LEVEL_15: LevelDef = {
  id: '15',
  name: 'Market: Allenby Wiring',
  cols: 9,
  rows: 11,
  stations: [
    ...hatches([3, 4, 5]),
    // Left wall: dough and its board, plates, sauce and the toppings that need no knife first.
    { id: 'crate-dough', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'dough' },
    { id: 'board-0', kind: 'board', pos: { x: 0, y: 3 } },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 4 } },
    { id: 'sauce', kind: 'sauce', pos: { x: 0, y: 5 }, ingredient: 'sauce' },
    { id: 'crate-cheese', kind: 'crate', pos: { x: 0, y: 6 }, ingredient: 'cheese' },
    { id: 'crate-basil', kind: 'crate', pos: { x: 0, y: 7 }, ingredient: 'basil' },
    // Right wall: the other toppings, their board and the bin.
    { id: 'crate-pepperoni', kind: 'crate', pos: { x: 8, y: 2 }, ingredient: 'pepperoni' },
    { id: 'crate-mushroom', kind: 'crate', pos: { x: 8, y: 3 }, ingredient: 'mushroom' },
    { id: 'crate-onion', kind: 'crate', pos: { x: 8, y: 4 }, ingredient: 'onion' },
    { id: 'board-1', kind: 'board', pos: { x: 8, y: 5 } },
    { id: 'board-2', kind: 'board', pos: { x: 8, y: 6 } },
    { id: 'trash', kind: 'trash', pos: { x: 8, y: 7 } },
    // The pizza line across the middle: the table, then the two ovens.
    { id: 'table-0', kind: 'pizzaTable', pos: { x: 3, y: 3 } },
    { id: 'oven-0', kind: 'oven', pos: { x: 4, y: 3 } },
    { id: 'oven-1', kind: 'oven', pos: { x: 5, y: 3 } },
    { id: 'counter-0', kind: 'counter', pos: { x: 3, y: 2 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 4, y: 2 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 5, y: 2 } },
    // Fries: a crate and two fryers on the lower left.
    { id: 'crate-fries', kind: 'crate', pos: { x: 2, y: 7 }, ingredient: 'fries' },
    { id: 'fryer-0', kind: 'fryer', pos: { x: 3, y: 7 } },
    { id: 'fryer-1', kind: 'fryer', pos: { x: 4, y: 7 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 5, y: 7 } },
    // Shakes along the bottom, with the power gear at the far corner.
    { id: 'crate-ice', kind: 'crate', pos: { x: 1, y: 10 }, ingredient: 'iceCream' },
    { id: 'crate-straw', kind: 'crate', pos: { x: 2, y: 10 }, ingredient: 'strawberry' },
    { id: 'blender-0', kind: 'blender', pos: { x: 3, y: 10 } },
    { id: 'blender-1', kind: 'blender', pos: { x: 4, y: 10 } },
    { id: 'board-3', kind: 'board', pos: { x: 5, y: 10 } },
    { id: 'generator', kind: 'generator', pos: { x: 7, y: 10 } },
    { id: 'fuse-box', kind: 'fuseBox', pos: { x: 8, y: 10 } },
  ],
  chefSpawns: [
    { x: 4, y: 5 },
    { x: 3, y: 5 },
    { x: 5, y: 5 },
    { x: 2, y: 5 },
  ],
  durationSec: 170,
  recipes: ['margherita', 'pepperoniPizza', 'veggiePizza', 'fries', 'strawberryShake'],
  patienceSec: 109,
  firstTicketSec: 3,
  spawnIntervalSec: 12.6,
  rushSec: 30,
  rushSpawnIntervalSec: 8.1,
  maxOpenTickets: 5,
  // 6 plates solo (5 open orders + 1), +1 per extra chef: generous, only stops plate spam.
  plates: { base: 5, perChef: 1 },
  // Six units: two ovens, or an oven and a blender; three heavy machines at once blow the fuse.
  power: { capacity: 6, draws: { oven: 3, fryer: 2, blender: 2 }, resetSec: 1.5, warnAt: 0.8 },
  twists: ['power'],
  starScores: [600, 2150, 4250],
};
