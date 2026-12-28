import type { LevelDef, StationDef } from '../types.js';

/** Build a run of hatch tiles; a wide hatch is easier to tap on a phone. */
function hatches(xs: number[]): StationDef[] {
  return xs.map((x, i) => ({ id: `hatch-${i}`, kind: 'hatch', pos: { x, y: 0 } }));
}

/**
 * Level 16, Market: Florentin Flames. The district's gate level and the first with fire. A
 * Florentin alley kitchen on a 9 x 10 truck: four heat stations stand in one column down the
 * left wall (grill, toaster, fryer, oven), so a fire that is ignored walks down the row. The
 * extinguisher hangs at the top end of that wall; the oven end is the far end.
 *
 * Fire is generous on purpose: food has to sit burnt for ten seconds before it ignites, smoke and
 * a warning tone start four seconds ahead, a fire spreads only after six seconds, and one use of
 * the extinguisher puts out one fire (three-second recharge). A chef who trashes burnt food
 * promptly never sees a flame; the fire is the cost of forgetting, never a surprise.
 *
 * The menu is the steak burger, fries, pepperoni pizza and chocolate shake plus two Tel Aviv
 * dishes that keep every heat station busy at once: the falafel pita (toaster and fryer) and the
 * shakshuka (an egg on the grill, a chopped tomato and a toasted pita on one plate).
 */
export const LEVEL_16: LevelDef = {
  id: '16',
  name: 'Market: Florentin Flames',
  cols: 9,
  rows: 10,
  stations: [
    ...hatches([3, 4, 5]),
    // Left wall, top to bottom: the extinguisher, the steak crate, the four heat stations in one
    // row (grill, toaster, fryer, oven), then the toast crate, the plates and the fries crate.
    { id: 'extinguisher-0', kind: 'extinguisher', pos: { x: 0, y: 1 } },
    { id: 'crate-steak', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'steak' },
    { id: 'grill-0', kind: 'grill', pos: { x: 0, y: 3 } },
    { id: 'toaster-0', kind: 'toaster', pos: { x: 0, y: 4 } },
    { id: 'fryer-0', kind: 'fryer', pos: { x: 0, y: 5 } },
    { id: 'oven-0', kind: 'oven', pos: { x: 0, y: 6 } },
    { id: 'crate-toast', kind: 'crate', pos: { x: 0, y: 7 }, ingredient: 'toastedBun' },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 8 } },
    { id: 'crate-fries', kind: 'crate', pos: { x: 0, y: 9 }, ingredient: 'fries' },
    // Right wall: dough, the two boards, pepperoni and the bin.
    { id: 'crate-dough', kind: 'crate', pos: { x: 8, y: 2 }, ingredient: 'dough' },
    { id: 'board-0', kind: 'board', pos: { x: 8, y: 3 } },
    { id: 'board-1', kind: 'board', pos: { x: 8, y: 4 } },
    { id: 'crate-pepperoni', kind: 'crate', pos: { x: 8, y: 5 }, ingredient: 'pepperoni' },
    { id: 'trash', kind: 'trash', pos: { x: 8, y: 6 } },
    // Bottom wall: cheese and sauce next to the plates, the pizza table, then the shake corner.
    { id: 'crate-cheese', kind: 'crate', pos: { x: 2, y: 9 }, ingredient: 'cheese' },
    { id: 'sauce', kind: 'sauce', pos: { x: 3, y: 9 }, ingredient: 'sauce' },
    { id: 'pizzaTable-0', kind: 'pizzaTable', pos: { x: 4, y: 9 } },
    { id: 'crate-ice', kind: 'crate', pos: { x: 5, y: 9 }, ingredient: 'iceCream' },
    { id: 'crate-choc', kind: 'crate', pos: { x: 6, y: 9 }, ingredient: 'chocolate' },
    { id: 'blender-0', kind: 'blender', pos: { x: 7, y: 9 } },
    { id: 'counter-0', kind: 'counter', pos: { x: 3, y: 4 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 4, y: 4 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 5, y: 4 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 4, y: 7 } },
    // The pita and shakshuka corners: eggs beside the extinguisher end of the heat row, pita and
    // tomatoes on the right wall by the boards, falafel and hummus on the lower right wall.
    { id: 'crate-egg', kind: 'crate', pos: { x: 0, y: 0 }, ingredient: 'egg' },
    { id: 'crate-tomato', kind: 'crate', pos: { x: 8, y: 1 }, ingredient: 'tomato' },
    { id: 'crate-pita', kind: 'crate', pos: { x: 7, y: 0 }, ingredient: 'pita' },
    { id: 'hummus', kind: 'sauce', pos: { x: 8, y: 7 }, ingredient: 'hummus' },
    { id: 'crate-falafel', kind: 'crate', pos: { x: 8, y: 8 }, ingredient: 'falafel' },
  ],
  chefSpawns: [
    { x: 4, y: 5 },
    { x: 3, y: 5 },
    { x: 5, y: 5 },
    { x: 2, y: 5 },
  ],
  durationSec: 180,
  recipes: ['steakBurger', 'fries', 'pepperoniPizza', 'chocolateShake', 'falafelPita', 'shakshuka'],
  patienceSec: 74,
  firstTicketSec: 3,
  spawnIntervalSec: 14.3,
  rushSec: 30,
  rushSpawnIntervalSec: 9.9,
  maxOpenTickets: 5,
  plates: { base: 5, perChef: 1 },
  fire: { igniteAfterSec: 10, warnSec: 4, spreadAfterSec: 6, extinguisherCooldownSec: 3 },
  twists: ['fire'],
  starScores: [800, 3100, 6150],
};
