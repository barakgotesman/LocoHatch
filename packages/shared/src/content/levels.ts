import type { LevelDef, StationDef } from './types.js';

/** Build a run of hatch tiles; a wide hatch is easier to tap on a phone. */
function hatches(xs: number[]): StationDef[] {
  return xs.map((x, i) => ({ id: `hatch-${i}`, kind: 'hatch', pos: { x, y: 0 } }));
}

/**
 * Level 1, Office Park lunch: the classic burger.
 * Left wall: ingredients and plates. Right wall: grills. Island: counters. Hatch on top.
 */
export const LEVEL_1: LevelDef = {
  id: '1',
  name: 'Office Park: Lunch',
  cols: 7,
  rows: 9,
  stations: [
    ...hatches([2, 3, 4]),
    { id: 'crate-bun', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'bun' },
    { id: 'crate-patty', kind: 'crate', pos: { x: 0, y: 4 }, ingredient: 'patty' },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 6 } },
    { id: 'grill-0', kind: 'grill', pos: { x: 6, y: 2 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 6, y: 4 } },
    { id: 'counter-0', kind: 'counter', pos: { x: 2, y: 4 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 3, y: 4 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 4, y: 4 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 6, y: 6 } },
    { id: 'trash', kind: 'trash', pos: { x: 6, y: 7 } },
  ],
  chefSpawns: [
    { x: 3, y: 7 },
    { x: 2, y: 7 },
    { x: 4, y: 7 },
    { x: 1, y: 7 },
  ],
  durationSec: 120,
  recipes: ['burger'],
  patienceSec: 60,
  firstTicketSec: 3,
  spawnIntervalSec: 14,
  rushSec: 30,
  rushSpawnIntervalSec: 8,
  maxOpenTickets: 3,
  // Streak multiplier dominates: ~3 in-order serves is 1 star, a near-flawless run is 3.
  starScores: [500, 2000, 4500],
};

/**
 * Level 2, Office Park: the cutting board. Lettuce and tomato must be chopped, which pins the
 * chef to a board while the grill keeps cooking, the first taste of juggling.
 * Left wall: four crates and plates. Bottom wall: two boards. Right wall: grills, counter, trash.
 */
export const LEVEL_2: LevelDef = {
  id: '2',
  name: 'Office Park: Salad Days',
  cols: 7,
  rows: 9,
  stations: [
    ...hatches([2, 3, 4]),
    { id: 'crate-bun', kind: 'crate', pos: { x: 0, y: 1 }, ingredient: 'bun' },
    { id: 'crate-patty', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'patty' },
    { id: 'crate-lettuce', kind: 'crate', pos: { x: 0, y: 4 }, ingredient: 'lettuce' },
    { id: 'crate-tomato', kind: 'crate', pos: { x: 0, y: 5 }, ingredient: 'tomato' },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 7 } },
    { id: 'grill-0', kind: 'grill', pos: { x: 6, y: 2 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 6, y: 4 } },
    { id: 'board-0', kind: 'board', pos: { x: 2, y: 8 } },
    { id: 'board-1', kind: 'board', pos: { x: 4, y: 8 } },
    { id: 'counter-0', kind: 'counter', pos: { x: 2, y: 4 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 3, y: 4 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 4, y: 4 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 6, y: 6 } },
    { id: 'trash', kind: 'trash', pos: { x: 6, y: 7 } },
  ],
  chefSpawns: [
    { x: 3, y: 6 },
    { x: 2, y: 6 },
    { x: 4, y: 6 },
    { x: 1, y: 6 },
  ],
  durationSec: 150,
  recipes: ['burger', 'lettuceBurger', 'tomatoBurger'],
  patienceSec: 75,
  firstTicketSec: 3,
  spawnIntervalSec: 18,
  rushSec: 30,
  rushSpawnIntervalSec: 11,
  maxOpenTickets: 3,
  starScores: [600, 2400, 5000],
};

/**
 * Level 3, Office Park: cheeseburger variants. Four dishes that share a base and differ by one
 * topping, so the skill is reading the ticket, not new equipment.
 */
export const LEVEL_3: LevelDef = {
  id: '3',
  name: 'Office Park: Say Cheese',
  cols: 7,
  rows: 9,
  stations: [
    ...hatches([2, 3, 4]),
    { id: 'crate-bun', kind: 'crate', pos: { x: 0, y: 1 }, ingredient: 'bun' },
    { id: 'crate-patty', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'patty' },
    { id: 'crate-cheese', kind: 'crate', pos: { x: 0, y: 3 }, ingredient: 'cheese' },
    { id: 'crate-lettuce', kind: 'crate', pos: { x: 0, y: 5 }, ingredient: 'lettuce' },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 7 } },
    { id: 'grill-0', kind: 'grill', pos: { x: 6, y: 2 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 6, y: 4 } },
    { id: 'board-0', kind: 'board', pos: { x: 2, y: 8 } },
    { id: 'board-1', kind: 'board', pos: { x: 4, y: 8 } },
    { id: 'counter-0', kind: 'counter', pos: { x: 2, y: 4 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 3, y: 4 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 4, y: 4 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 6, y: 6 } },
    { id: 'trash', kind: 'trash', pos: { x: 6, y: 7 } },
  ],
  chefSpawns: [
    { x: 3, y: 6 },
    { x: 2, y: 6 },
    { x: 4, y: 6 },
    { x: 1, y: 6 },
  ],
  durationSec: 150,
  recipes: ['burger', 'cheeseburger', 'lettuceBurger', 'deluxe'],
  patienceSec: 75,
  firstTicketSec: 3,
  spawnIntervalSec: 16,
  rushSec: 30,
  rushSpawnIntervalSec: 10,
  maxOpenTickets: 3,
  starScores: [700, 2600, 5400],
};

/**
 * Level 4, Office Park: the fryer. Fries cook on their own timer next to the grills, so the
 * chef has two clocks running at once. Grills and fryers share the right wall.
 */
export const LEVEL_4: LevelDef = {
  id: '4',
  name: 'Office Park: Fry Day',
  cols: 7,
  rows: 9,
  stations: [
    ...hatches([2, 3, 4]),
    { id: 'crate-bun', kind: 'crate', pos: { x: 0, y: 1 }, ingredient: 'bun' },
    { id: 'crate-patty', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'patty' },
    { id: 'crate-cheese', kind: 'crate', pos: { x: 0, y: 3 }, ingredient: 'cheese' },
    { id: 'crate-fries', kind: 'crate', pos: { x: 0, y: 5 }, ingredient: 'fries' },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 7 } },
    { id: 'grill-0', kind: 'grill', pos: { x: 6, y: 1 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 6, y: 2 } },
    { id: 'fryer-0', kind: 'fryer', pos: { x: 6, y: 4 } },
    { id: 'fryer-1', kind: 'fryer', pos: { x: 6, y: 5 } },
    { id: 'counter-0', kind: 'counter', pos: { x: 2, y: 4 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 3, y: 4 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 4, y: 4 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 6, y: 7 } },
    { id: 'trash', kind: 'trash', pos: { x: 6, y: 8 } },
  ],
  chefSpawns: [
    { x: 3, y: 6 },
    { x: 2, y: 6 },
    { x: 4, y: 6 },
    { x: 1, y: 6 },
  ],
  durationSec: 150,
  recipes: ['burger', 'cheeseburger', 'fries'],
  patienceSec: 70,
  firstTicketSec: 3,
  spawnIntervalSec: 13,
  rushSec: 30,
  rushSpawnIntervalSec: 8,
  maxOpenTickets: 4,
  starScores: [700, 2600, 5400],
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
