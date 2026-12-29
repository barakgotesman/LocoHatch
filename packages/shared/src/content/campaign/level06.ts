import { servingWall } from '../servingWall.js';
import type { LevelDef } from '../types.js';

/**
 * Level 6, Beach: shakes, the toaster and a salad bar, on a tall 9 x 10 truck. Four clocks run
 * at once: the grills and the toaster on the left, the blender on the bottom, and the boards on
 * the right. The steak burger is the long dish (toast, grill, sauce); shakes are fire-and-forget
 * at the blender, so a good chef starts one and goes to the grill while it spins.
 */
export const LEVEL_6: LevelDef = {
  id: '6',
  name: 'Beach: Shake Shack',
  cols: 9,
  rows: 10,
  stations: [
    ...servingWall([3, 4, 5]),
    { id: 'crate-steak', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'steak' },
    { id: 'grill-0', kind: 'grill', pos: { x: 0, y: 3 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 0, y: 4 } },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 5 } },
    { id: 'sauce', kind: 'sauce', pos: { x: 0, y: 6 }, ingredient: 'sauce' },
    { id: 'crate-toast', kind: 'crate', pos: { x: 0, y: 7 }, ingredient: 'toastedBun' },
    { id: 'toaster-0', kind: 'toaster', pos: { x: 0, y: 8 } },
    { id: 'crate-lettuce', kind: 'crate', pos: { x: 8, y: 2 }, ingredient: 'lettuce' },
    { id: 'crate-tomato', kind: 'crate', pos: { x: 8, y: 3 }, ingredient: 'tomato' },
    { id: 'crate-onion', kind: 'crate', pos: { x: 8, y: 4 }, ingredient: 'onion' },
    { id: 'board-0', kind: 'board', pos: { x: 8, y: 5 } },
    { id: 'board-1', kind: 'board', pos: { x: 8, y: 6 } },
    { id: 'crate-cheese', kind: 'crate', pos: { x: 8, y: 7 }, ingredient: 'cheese' },
    { id: 'trash', kind: 'trash', pos: { x: 8, y: 8 } },
    { id: 'blender-0', kind: 'blender', pos: { x: 2, y: 9 } },
    { id: 'crate-ice', kind: 'crate', pos: { x: 3, y: 9 }, ingredient: 'iceCream' },
    { id: 'crate-straw', kind: 'crate', pos: { x: 4, y: 9 }, ingredient: 'strawberry' },
    { id: 'crate-choc', kind: 'crate', pos: { x: 5, y: 9 }, ingredient: 'chocolate' },
    { id: 'blender-1', kind: 'blender', pos: { x: 6, y: 9 } },
    { id: 'board-2', kind: 'board', pos: { x: 7, y: 9 } },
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
  recipes: ['steakBurger', 'salad', 'strawberryShake', 'chocolateShake'],
  patienceSec: 70,
  firstTicketSec: 3,
  spawnIntervalSec: 11,
  rushSec: 30,
  rushSpawnIntervalSec: 7,
  maxOpenTickets: 5,
  // 6 plates solo (5 open orders + 1), +1 per extra chef: generous, only stops plate spam.
  plates: { base: 5, perChef: 1 },
  // Set from the bot's worst seed (about 6000): 3 stars is just under it, like levels 1-4.
  starScores: [900, 2800, 5600],
};
