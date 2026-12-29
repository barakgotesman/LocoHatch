import { servingWall } from '../servingWall.js';
import type { LevelDef } from '../types.js';

/**
 * Level 3, Office Park: cheeseburger variants on a long, thin truck (5 x 10). The island runs
 * down the middle, so there are only two one-tile lanes: chefs must queue and pass, which is the
 * lesson for co-op. The no-prep crates and the grills crowd the hatch end, while the plate rack
 * is a long walk away at the bottom, so every dish starts far from where it is served. Lettuce
 * and its single board are a detour on the lower half.
 */
export const LEVEL_3: LevelDef = {
  id: '3',
  name: 'Office Park: Say Cheese',
  cols: 5,
  rows: 10,
  stations: [
    ...servingWall([1, 2, 3]),
    { id: 'crate-bun', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'bun' },
    { id: 'crate-patty', kind: 'crate', pos: { x: 0, y: 3 }, ingredient: 'patty' },
    { id: 'crate-cheese', kind: 'crate', pos: { x: 0, y: 4 }, ingredient: 'cheese' },
    { id: 'crate-lettuce', kind: 'crate', pos: { x: 0, y: 6 }, ingredient: 'lettuce' },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 7 } },
    { id: 'counter-0', kind: 'counter', pos: { x: 2, y: 3 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 2, y: 4 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 2, y: 5 } },
    { id: 'grill-0', kind: 'grill', pos: { x: 4, y: 2 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 4, y: 3 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 4, y: 5 } },
    { id: 'board-0', kind: 'board', pos: { x: 4, y: 6 } },
    { id: 'trash', kind: 'trash', pos: { x: 4, y: 9 } },
  ],
  chefSpawns: [
    { x: 2, y: 8 },
    { x: 1, y: 8 },
    { x: 3, y: 8 },
    { x: 1, y: 9 },
  ],
  durationSec: 150,
  recipes: ['burger', 'cheeseburger', 'lettuceBurger', 'deluxe'],
  patienceSec: 75,
  firstTicketSec: 3,
  spawnIntervalSec: 16,
  rushSec: 30,
  rushSpawnIntervalSec: 10,
  maxOpenTickets: 3,
  // 4 plates solo (3 open orders + 1), +1 per extra chef: generous, only stops plate spam.
  plates: { base: 3, perChef: 1 },
  starScores: [800, 3200, 6800],
};
