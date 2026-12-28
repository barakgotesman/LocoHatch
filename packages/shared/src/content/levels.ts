import { LEVEL_16 } from './campaign/level16.js';
import { LEVEL_20 } from './campaign/level20.js';
import { LEVEL_9 } from './campaign/level09.js';
import { LEVEL_10 } from './campaign/level10.js';
import { LEVEL_11 } from './campaign/level11.js';
import { LEVEL_12 } from './campaign/level12.js';
import { LEVEL_13 } from './campaign/level13.js';
import { LEVEL_14 } from './campaign/level14.js';
import type { LevelDef, StationDef } from './types.js';
import { LEVEL_7 } from './campaign/level07.js';
import { LEVEL_8 } from './campaign/level08.js';
import { LEVEL_15 } from './campaign/level15.js';
import { LEVEL_18 } from './campaign/level18.js';
import { LEVEL_17 } from './campaign/level17.js';
import { LEVEL_19 } from './campaign/level19.js';

/** Build a run of hatch tiles; a wide hatch is easier to tap on a phone. */
function hatches(xs: number[]): StationDef[] {
  return xs.map((x, i) => ({ id: `hatch-${i}`, kind: 'hatch', pos: { x, y: 0 } }));
}

/**
 * Level 1, Office Park lunch: the classic burger, on a tall 6 x 10 truck (portrait-first: the
 * whole loop reads big on a phone). The loop sits in the top half: crates and plates down the left
 * wall, grills down the right, and a two-tile plating island one step below the hatch, so the first
 * level stays snappy (~11 tiles a dish). Reshaped in docs/decisions/0010-kitchen-readability.md.
 */
export const LEVEL_1: LevelDef = {
  id: '1',
  name: 'Office Park: Lunch',
  cols: 6,
  rows: 10,
  stations: [
    ...hatches([1, 2, 3, 4]),
    { id: 'crate-bun', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'bun' },
    { id: 'crate-patty', kind: 'crate', pos: { x: 0, y: 3 }, ingredient: 'patty' },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 4 } },
    { id: 'counter-0', kind: 'counter', pos: { x: 2, y: 2 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 3, y: 2 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 0, y: 5 } },
    { id: 'grill-0', kind: 'grill', pos: { x: 5, y: 2 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 5, y: 3 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 5, y: 4 } },
    { id: 'trash', kind: 'trash', pos: { x: 5, y: 6 } },
  ],
  chefSpawns: [
    { x: 3, y: 8 },
    { x: 2, y: 8 },
    { x: 4, y: 8 },
    { x: 1, y: 8 },
  ],
  durationSec: 120,
  recipes: ['burger'],
  patienceSec: 80,
  firstTicketSec: 5,
  spawnIntervalSec: 14,
  rushSec: 30,
  rushSpawnIntervalSec: 8,
  maxOpenTickets: 3,
  // 4 plates solo (3 open orders + 1), +1 per extra chef: generous, only stops plate spam (decision 0011).
  plates: { base: 3, perChef: 1 },
  // Streak multiplier dominates: ~3 in-order serves is 1 star, a near-flawless run is 3.
  starScores: [700, 2700, 6000],
};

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
    ...hatches([0, 1, 4, 5]),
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
    ...hatches([1, 2, 3]),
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
    ...hatches([1, 2, 3, 4]),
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
    ...hatches([1, 2, 3, 4]),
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
    ...hatches([3, 4, 5]),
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

/** Campaign order. The home screen and "continue" walk this list. */
export const LEVEL_LIST: readonly LevelDef[] = [
  LEVEL_1,
  LEVEL_2,
  LEVEL_3,
  LEVEL_4,
  LEVEL_5,
  LEVEL_6,
  LEVEL_7,
  LEVEL_8,
  LEVEL_9,
  LEVEL_10,
  LEVEL_11,
  LEVEL_12,
  LEVEL_13,
  LEVEL_14,
  LEVEL_15,
  LEVEL_16,
  LEVEL_17,
  LEVEL_18,
  LEVEL_19,
  LEVEL_20,
];

export const LEVELS: Record<string, LevelDef> = Object.fromEntries(LEVEL_LIST.map((l) => [l.id, l]));

/** Level ids in campaign order. */
export const LEVEL_ORDER: readonly string[] = LEVEL_LIST.map((l) => l.id);

/**
 * Look up a level.
 * @param id - level id
 * @returns the definition
 * @throws if the id is unknown
 */
export function getLevel(id: string): LevelDef {
  const def = LEVELS[id];
  if (!def) throw new Error(`Unknown level: ${id}`);
  return def;
}
