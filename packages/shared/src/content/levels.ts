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

/** Campaign order. The home screen and "continue" walk this list. */
export const LEVEL_LIST: readonly LevelDef[] = [LEVEL_1];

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
