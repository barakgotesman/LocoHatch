import { servingWall } from '../servingWall.js';
import type { LevelDef } from '../types.js';

/**
 * Level 4, Office Park: the fryer, on a tall 6 x 10 night-market truck. Grills sit down the left
 * wall and fryers down the right, so two clocks tick at opposite ends and a chef cannot watch both
 * at once. Burger parts (patty, bun, cheese, plates) line the left wall and the fries crate with
 * its own plate rack lines the right, two islands in the middle block straight diagonals, and the
 * trash is in the far bottom-right corner, so a burnt item costs a real trip.
 */
export const LEVEL_4: LevelDef = {
  id: '4',
  name: 'Office Park: Fry Day',
  cols: 6,
  rows: 10,
  stations: [
    ...servingWall([1, 2, 3, 4]),
    { id: 'grill-0', kind: 'grill', pos: { x: 0, y: 2 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 0, y: 3 } },
    { id: 'crate-patty', kind: 'crate', pos: { x: 0, y: 4 }, ingredient: 'patty' },
    { id: 'crate-bun', kind: 'crate', pos: { x: 0, y: 5 }, ingredient: 'bun' },
    { id: 'crate-cheese', kind: 'crate', pos: { x: 0, y: 6 }, ingredient: 'cheese' },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 7 } },
    { id: 'fryer-0', kind: 'fryer', pos: { x: 5, y: 2 } },
    { id: 'fryer-1', kind: 'fryer', pos: { x: 5, y: 3 } },
    { id: 'crate-fries', kind: 'crate', pos: { x: 5, y: 4 }, ingredient: 'fries' },
    // Fries are plated like every dish, so the right wall gets a rack of its own. (5, 5) is left
    // free so the fries crate can be reached from below as well.
    { id: 'plates-fries', kind: 'plateRack', pos: { x: 5, y: 6 } },
    { id: 'counter-0', kind: 'counter', pos: { x: 2, y: 3 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 3, y: 3 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 2, y: 6 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 3, y: 6 } },
    { id: 'trash', kind: 'trash', pos: { x: 5, y: 9 } },
  ],
  chefSpawns: [
    { x: 3, y: 8 },
    { x: 2, y: 8 },
    { x: 4, y: 8 },
    { x: 1, y: 8 },
  ],
  durationSec: 150,
  recipes: ['burger', 'cheeseburger', 'fries'],
  patienceSec: 68,
  firstTicketSec: 3,
  spawnIntervalSec: 13,
  rushSec: 30,
  rushSpawnIntervalSec: 8,
  maxOpenTickets: 4,
  // 5 plates solo (4 open orders + 1) shared by both racks, +1 per extra chef.
  plates: { base: 4, perChef: 1 },
  starScores: [800, 3000, 6000],
};
