import { servingWall } from '../servingWall.js';
import type { LevelDef } from '../types.js';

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
    ...servingWall([1, 2, 3, 4]),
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
