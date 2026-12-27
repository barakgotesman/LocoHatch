import type { LevelDef, StationDef } from './types.js';

/** Build a run of hatch tiles; a wide hatch is easier to tap on a phone. */
function hatches(xs: number[]): StationDef[] {
  return xs.map((x, i) => ({ id: `hatch-${i}`, kind: 'hatch', pos: { x, y: 0 } }));
}

/**
 * Level 1, Office Park lunch: the classic burger.
 * The whole loop sits in the top half: crates and plates top-left, grills top-right, and the
 * plating island one step below the hatch, so the first level feels snappy (~11 tiles a dish).
 * Layout from docs/art/level-design-proposals.md.
 */
export const LEVEL_1: LevelDef = {
  id: '1',
  name: 'Office Park: Lunch',
  cols: 7,
  rows: 9,
  stations: [
    ...hatches([2, 3, 4]),
    { id: 'crate-bun', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'bun' },
    { id: 'crate-patty', kind: 'crate', pos: { x: 0, y: 3 }, ingredient: 'patty' },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 4 } },
    { id: 'counter-0', kind: 'counter', pos: { x: 2, y: 2 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 3, y: 2 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 4, y: 2 } },
    { id: 'grill-0', kind: 'grill', pos: { x: 6, y: 2 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 6, y: 3 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 6, y: 5 } },
    { id: 'trash', kind: 'trash', pos: { x: 6, y: 6 } },
  ],
  chefSpawns: [
    { x: 3, y: 7 },
    { x: 2, y: 7 },
    { x: 4, y: 7 },
    { x: 1, y: 7 },
  ],
  durationSec: 120,
  recipes: ['burger'],
  patienceSec: 80,
  firstTicketSec: 5,
  spawnIntervalSec: 14,
  rushSec: 30,
  rushSpawnIntervalSec: 8,
  maxOpenTickets: 3,
  // Streak multiplier dominates: ~3 in-order serves is 1 star, a near-flawless run is 3.
  starScores: [500, 2000, 4400],
};

/**
 * Level 2, Office Park: the cutting board, on a wide galley (9 x 8). Two serving ends (hatches
 * at x = 1-2 and 6-7) mean orders pull the chef in both directions; the crates stand on the left
 * wall while the grills and the two boards stand by the right wall, so every lettuce burger is a
 * real cross-truck trip and chopping pins the chef far from the grill. A small island in the
 * middle splits the walkway into two lanes, and the trash sits in the far bottom-left corner.
 */
export const LEVEL_2: LevelDef = {
  id: '2',
  name: 'Office Park: Salad Days',
  cols: 9,
  rows: 8,
  stations: [
    ...hatches([1, 2, 6, 7]),
    { id: 'crate-bun', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'bun' },
    { id: 'crate-patty', kind: 'crate', pos: { x: 0, y: 3 }, ingredient: 'patty' },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 4 } },
    { id: 'crate-lettuce', kind: 'crate', pos: { x: 0, y: 5 }, ingredient: 'lettuce' },
    { id: 'crate-tomato', kind: 'crate', pos: { x: 0, y: 6 }, ingredient: 'tomato' },
    { id: 'counter-0', kind: 'counter', pos: { x: 3, y: 3 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 4, y: 3 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 5, y: 3 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 4, y: 5 } },
    { id: 'grill-0', kind: 'grill', pos: { x: 8, y: 2 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 8, y: 3 } },
    { id: 'counter-4', kind: 'counter', pos: { x: 8, y: 4 } },
    { id: 'board-0', kind: 'board', pos: { x: 7, y: 5 } },
    { id: 'board-1', kind: 'board', pos: { x: 7, y: 6 } },
    { id: 'trash', kind: 'trash', pos: { x: 0, y: 7 } },
  ],
  chefSpawns: [
    { x: 4, y: 6 },
    { x: 3, y: 6 },
    { x: 5, y: 6 },
    { x: 2, y: 6 },
  ],
  durationSec: 150,
  recipes: ['burger', 'lettuceBurger', 'tomatoBurger'],
  patienceSec: 72,
  firstTicketSec: 3,
  spawnIntervalSec: 17,
  rushSec: 30,
  rushSpawnIntervalSec: 10,
  maxOpenTickets: 3,
  starScores: [550, 2200, 4300],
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
  starScores: [800, 3200, 6800],
};

/**
 * Level 4, Office Park: the fryer, on a wide night-market truck (8 x 9). Grills sit on the left
 * wall and fryers on the right, so two clocks tick at opposite ends and a chef cannot watch both
 * at once. Burger parts (patty, bun, cheese, plates) line the left wall and the fries crate with
 * its own plate rack lines the right, two islands in the middle block straight diagonals, and the
 * trash is in the far bottom-right corner, so a burnt item costs a real trip.
 */
export const LEVEL_4: LevelDef = {
  id: '4',
  name: 'Office Park: Fry Day',
  cols: 8,
  rows: 9,
  stations: [
    ...hatches([2, 3, 4, 5]),
    { id: 'grill-0', kind: 'grill', pos: { x: 0, y: 2 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 0, y: 3 } },
    { id: 'crate-patty', kind: 'crate', pos: { x: 0, y: 4 }, ingredient: 'patty' },
    { id: 'crate-bun', kind: 'crate', pos: { x: 0, y: 5 }, ingredient: 'bun' },
    { id: 'crate-cheese', kind: 'crate', pos: { x: 0, y: 6 }, ingredient: 'cheese' },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 7 } },
    { id: 'fryer-0', kind: 'fryer', pos: { x: 7, y: 2 } },
    { id: 'fryer-1', kind: 'fryer', pos: { x: 7, y: 3 } },
    { id: 'crate-fries', kind: 'crate', pos: { x: 7, y: 4 }, ingredient: 'fries' },
    // Fries are plated like every dish, so the right wall gets a rack of its own. (7, 5) is left
    // free so the fries crate can be reached from below as well.
    { id: 'plates-fries', kind: 'plateRack', pos: { x: 7, y: 6 } },
    { id: 'counter-0', kind: 'counter', pos: { x: 3, y: 3 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 4, y: 3 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 3, y: 6 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 4, y: 6 } },
    { id: 'trash', kind: 'trash', pos: { x: 7, y: 8 } },
  ],
  chefSpawns: [
    { x: 3, y: 8 },
    { x: 4, y: 8 },
    { x: 2, y: 8 },
    { x: 5, y: 8 },
  ],
  durationSec: 150,
  recipes: ['burger', 'cheeseburger', 'fries'],
  patienceSec: 68,
  firstTicketSec: 3,
  spawnIntervalSec: 13,
  rushSec: 30,
  rushSpawnIntervalSec: 8,
  maxOpenTickets: 4,
  starScores: [800, 3000, 6000],
};

/** Campaign order. The home screen and "continue" walk this list. */
export const LEVEL_LIST: readonly LevelDef[] = [LEVEL_1, LEVEL_2, LEVEL_3, LEVEL_4];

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
