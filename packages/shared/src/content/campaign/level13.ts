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
 * Level 13, Market: Carmel Pizza. The oven and the pizza table arrive, on a narrow 7 x 11 market
 * stall. The hatch and the plate rack are at the top; the ovens sit at the very bottom, so a baked
 * pizza is a long haul back up (the co-op hook: one chef lives at the oven end, one at the hatch).
 * Dough is rolled on the boards of the left wall, built at the table next to them, and the sauce,
 * cheese and toppings run down the same wall. Lemonade and fries fill the right wall, so the slow,
 * unattended oven time is spent on the drinks and the fryer.
 */
export const LEVEL_13: LevelDef = {
  id: '13',
  name: 'Market: Carmel Pizza',
  cols: 7,
  rows: 11,
  stations: [
    ...hatches([2, 3, 4]),
    { id: 'crate-dough', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'dough' },
    { id: 'board-0', kind: 'board', pos: { x: 0, y: 3 } },
    { id: 'board-1', kind: 'board', pos: { x: 0, y: 4 } },
    { id: 'table-0', kind: 'pizzaTable', pos: { x: 0, y: 5 } },
    { id: 'sauce', kind: 'sauce', pos: { x: 0, y: 6 }, ingredient: 'sauce' },
    { id: 'crate-cheese', kind: 'crate', pos: { x: 0, y: 7 }, ingredient: 'cheese' },
    { id: 'crate-basil', kind: 'crate', pos: { x: 0, y: 8 }, ingredient: 'basil' },
    { id: 'crate-pepperoni', kind: 'crate', pos: { x: 0, y: 9 }, ingredient: 'pepperoni' },
    { id: 'plates', kind: 'plateRack', pos: { x: 6, y: 2 } },
    { id: 'fryer-0', kind: 'fryer', pos: { x: 6, y: 3 } },
    { id: 'crate-fries', kind: 'crate', pos: { x: 6, y: 4 }, ingredient: 'fries' },
    { id: 'counter-0', kind: 'counter', pos: { x: 6, y: 5 } },
    { id: 'tap-0', kind: 'tap', pos: { x: 6, y: 6 } },
    { id: 'crate-cup', kind: 'crate', pos: { x: 6, y: 7 }, ingredient: 'cup' },
    { id: 'crate-lemon', kind: 'crate', pos: { x: 6, y: 8 }, ingredient: 'lemon' },
    { id: 'board-2', kind: 'board', pos: { x: 6, y: 9 } },
    { id: 'oven-0', kind: 'oven', pos: { x: 2, y: 10 } },
    { id: 'oven-1', kind: 'oven', pos: { x: 4, y: 10 } },
    { id: 'trash', kind: 'trash', pos: { x: 6, y: 10 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 3, y: 4 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 3, y: 7 } },
  ],
  chefSpawns: [
    { x: 3, y: 5 },
    { x: 2, y: 5 },
    { x: 4, y: 5 },
    { x: 3, y: 6 },
  ],
  durationSec: 165,
  recipes: ['margherita', 'pepperoniPizza', 'lemonade', 'fries'],
  patienceSec: 90,
  firstTicketSec: 4,
  spawnIntervalSec: 13.5,
  rushSec: 30,
  rushSpawnIntervalSec: 9,
  maxOpenTickets: 4,
  plates: { base: 4, perChef: 1 },
  // Arrival level for the oven: eased pressure after the shake shack's three clocks.
  breather: true,
  starScores: [650, 2250, 4450],
};
