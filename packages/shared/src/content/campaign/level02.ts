import { servingWall } from '../servingWall.js';
import type { LevelDef } from '../types.js';

/**
 * Level 2, Office Park: the cutting board, on a tall 6 x 10 galley. Two serving ends (hatches at
 * x = 0-1 and 4-5) mean orders pull the chef to both sides; the crates stand on the left wall
 * while the grills and the two boards stand by the right wall, so every lettuce burger is a real
 * cross-truck trip and chopping pins the chef far from the grill. A small island in the middle
 * splits the walkway into two lanes, and the trash sits in the far bottom-left corner.
 */
export const LEVEL_2: LevelDef = {
  id: '2',
  name: 'Office Park: Salad Days',
  cols: 6,
  rows: 10,
  stations: [
    ...servingWall([0, 1, 4, 5]),
    { id: 'crate-bun', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'bun' },
    { id: 'crate-patty', kind: 'crate', pos: { x: 0, y: 3 }, ingredient: 'patty' },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 4 } },
    { id: 'crate-lettuce', kind: 'crate', pos: { x: 0, y: 5 }, ingredient: 'lettuce' },
    { id: 'crate-tomato', kind: 'crate', pos: { x: 0, y: 6 }, ingredient: 'tomato' },
    { id: 'counter-0', kind: 'counter', pos: { x: 2, y: 3 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 3, y: 3 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 2, y: 5 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 3, y: 5 } },
    { id: 'grill-0', kind: 'grill', pos: { x: 5, y: 2 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 5, y: 3 } },
    { id: 'counter-4', kind: 'counter', pos: { x: 5, y: 4 } },
    { id: 'board-0', kind: 'board', pos: { x: 5, y: 6 } },
    { id: 'board-1', kind: 'board', pos: { x: 5, y: 7 } },
    { id: 'trash', kind: 'trash', pos: { x: 0, y: 9 } },
  ],
  chefSpawns: [
    { x: 3, y: 8 },
    { x: 2, y: 8 },
    { x: 4, y: 8 },
    { x: 1, y: 8 },
  ],
  durationSec: 150,
  recipes: ['burger', 'lettuceBurger', 'tomatoBurger'],
  patienceSec: 72,
  firstTicketSec: 3,
  spawnIntervalSec: 17,
  rushSec: 30,
  rushSpawnIntervalSec: 10,
  maxOpenTickets: 3,
  // 4 plates solo (3 open orders + 1), +1 per extra chef: generous, only stops plate spam.
  plates: { base: 3, perChef: 1 },
  starScores: [800, 3000, 6000],
};
