import type { LevelDef, StationDef } from '../types.js';

/**
 * Build a run of hatch tiles.
 * @param xs - columns of the hatch tiles on the top row
 * @returns the hatch stations
 */
function hatches(xs: number[]): StationDef[] {
  return xs.map((x, i) => ({ id: `hatch-${i}`, kind: 'hatch', pos: { x, y: 0 } }));
}

/**
 * Level 14, Market: Shuk Slices. Pizza gets its second step (cut a baked pizza into slices on a
 * board) and tickets get their first twists: an extra topping on the plate, or a veggie pizza
 * pulled "well done" in the last seconds before it burns. A 8 x 10 stall: the dough, table and
 * topping wall on the left, two ovens on the right, and three boards in the middle lane so slicing
 * never queues behind the dough. The plate rack is by the hatch, the trash in the far corner.
 * The falafel pita is on the menu too (toaster and fryer in the bottom right corner): it is the
 * dish with a topping that can be held, so the "hold the hummus" twist can fire here.
 */
export const LEVEL_14: LevelDef = {
  id: '14',
  name: 'Market: Shuk Slices',
  cols: 8,
  rows: 10,
  stations: [
    ...hatches([2, 3, 4, 5]),
    { id: 'crate-dough', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'dough' },
    { id: 'board-0', kind: 'board', pos: { x: 0, y: 3 } },
    { id: 'table-0', kind: 'pizzaTable', pos: { x: 0, y: 4 } },
    { id: 'sauce', kind: 'sauce', pos: { x: 0, y: 5 }, ingredient: 'sauce' },
    { id: 'crate-cheese', kind: 'crate', pos: { x: 0, y: 6 }, ingredient: 'cheese' },
    { id: 'crate-basil', kind: 'crate', pos: { x: 0, y: 7 }, ingredient: 'basil' },
    { id: 'crate-pepperoni', kind: 'crate', pos: { x: 0, y: 8 }, ingredient: 'pepperoni' },
    { id: 'crate-mushroom', kind: 'crate', pos: { x: 3, y: 9 }, ingredient: 'mushroom' },
    { id: 'crate-onion', kind: 'crate', pos: { x: 4, y: 9 }, ingredient: 'onion' },
    { id: 'board-1', kind: 'board', pos: { x: 3, y: 3 } },
    { id: 'board-2', kind: 'board', pos: { x: 4, y: 3 } },
    { id: 'plates', kind: 'plateRack', pos: { x: 7, y: 2 } },
    { id: 'oven-0', kind: 'oven', pos: { x: 7, y: 3 } },
    { id: 'oven-1', kind: 'oven', pos: { x: 7, y: 4 } },
    { id: 'counter-0', kind: 'counter', pos: { x: 7, y: 5 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 7, y: 6 } },
    { id: 'trash', kind: 'trash', pos: { x: 7, y: 9 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 3, y: 6 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 4, y: 6 } },
    // The falafel pita corner: toaster and fryer under the ovens, the hummus and the two crates
    // along the bottom wall next to the vegetable crates.
    { id: 'toaster-0', kind: 'toaster', pos: { x: 7, y: 7 } },
    { id: 'fryer-0', kind: 'fryer', pos: { x: 7, y: 8 } },
    { id: 'hummus', kind: 'sauce', pos: { x: 2, y: 9 }, ingredient: 'hummus' },
    { id: 'crate-falafel', kind: 'crate', pos: { x: 5, y: 9 }, ingredient: 'falafel' },
    { id: 'crate-pita', kind: 'crate', pos: { x: 1, y: 9 }, ingredient: 'pita' },
  ],
  chefSpawns: [
    { x: 3, y: 5 },
    { x: 4, y: 5 },
    { x: 2, y: 5 },
    { x: 5, y: 5 },
  ],
  durationSec: 170,
  recipes: ['veggiePizza', 'pepperoniSlices', 'margheritaSlices', 'falafelPita'],
  patienceSec: 98,
  firstTicketSec: 4,
  spawnIntervalSec: 14.7,
  rushSec: 30,
  rushSpawnIntervalSec: 9.8,
  maxOpenTickets: 3,
  plates: { base: 3, perChef: 1 },
  modifiers: {
    allowed: ['extra', 'remove', 'wellDone'],
    chance: 0.3,
    maxOpen: 2,
    // Every crate here is on the truck: a pinch more cheese, a leaf of basil or a pepperoni slice.
    extraIngredients: ['cheese', 'basil', 'pepperoni'],
    // No recipe on this menu has these as separate plate items yet; the falafel pita will.
    // Only the falafel pita has a topping to hold (the pizzas are one item), so "no hummus" is the one that can fire.
    removable: ['hummus'],
  },
  twists: ['modifiers'],
  starScores: [600, 2200, 4400],
};
