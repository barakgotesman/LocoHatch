import { servingWall } from '../servingWall.js';
import type { LevelDef } from '../types.js';

/**
 * Level 5, Beach: the drink tap, on a tall 6 x 11 truck. Burger parts and the sauce line the left
 * wall, the grills and two boards the right, and the drinks corner (cups, lemons, the tap) sits
 * along the bottom, so a burger-and-lemonade plate is a loop around three walls. The lemon board
 * is on the right wall on purpose: a lemon is a long carry down the truck to the tap.
 */
export const LEVEL_5: LevelDef = {
  id: '5',
  name: 'Beach: Lemonade Stand',
  cols: 6,
  rows: 11,
  stations: [
    ...servingWall([1, 2, 3, 4]),
    { id: 'crate-bun', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'bun' },
    { id: 'crate-patty', kind: 'crate', pos: { x: 0, y: 3 }, ingredient: 'patty' },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 4 } },
    { id: 'crate-cheese', kind: 'crate', pos: { x: 0, y: 5 }, ingredient: 'cheese' },
    { id: 'crate-onion', kind: 'crate', pos: { x: 0, y: 6 }, ingredient: 'onion' },
    { id: 'sauce', kind: 'sauce', pos: { x: 0, y: 7 }, ingredient: 'sauce' },
    { id: 'grill-0', kind: 'grill', pos: { x: 5, y: 2 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 5, y: 3 } },
    { id: 'counter-4', kind: 'counter', pos: { x: 5, y: 4 } },
    { id: 'board-0', kind: 'board', pos: { x: 5, y: 5 } },
    { id: 'board-1', kind: 'board', pos: { x: 5, y: 6 } },
    { id: 'trash', kind: 'trash', pos: { x: 5, y: 8 } },
    { id: 'crate-cup', kind: 'crate', pos: { x: 1, y: 10 }, ingredient: 'cup' },
    { id: 'crate-lemon', kind: 'crate', pos: { x: 2, y: 10 }, ingredient: 'lemon' },
    { id: 'tap-0', kind: 'tap', pos: { x: 4, y: 10 } },
    { id: 'counter-0', kind: 'counter', pos: { x: 2, y: 4 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 3, y: 4 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 2, y: 7 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 3, y: 7 } },
  ],
  chefSpawns: [
    { x: 3, y: 5 },
    { x: 2, y: 5 },
    { x: 4, y: 5 },
    { x: 1, y: 5 },
  ],
  durationSec: 150,
  recipes: ['cheeseburger', 'onionBurger', 'specialBurger', 'lemonade', 'burgerAndLemonade'],
  patienceSec: 72,
  firstTicketSec: 3,
  spawnIntervalSec: 12,
  rushSec: 30,
  rushSpawnIntervalSec: 8,
  maxOpenTickets: 4,
  // 5 plates solo (4 open orders + 1), +1 per extra chef: generous, only stops plate spam.
  plates: { base: 4, perChef: 1 },
  // Set from the bot's worst seed (about 4400): 3 stars is just under it, like levels 1-4.
  starScores: [750, 2100, 4100],
};
