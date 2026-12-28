import type { LevelDef, StationDef } from '../types.js';

/**
 * Build a run of hatch tiles along the top wall.
 * @param xs - hatch columns
 * @returns the hatch stations
 */
function hatches(xs: number[]): StationDef[] {
  return xs.map((x, i) => ({ id: `hatch-${i}`, kind: 'hatch', pos: { x, y: 0 } }));
}

/**
 * Level 18, Jaffa Port: Old Port Fish (a teach level for fish). The one new element is fish, fried
 * on the fryer the player already knows, on a clock a touch tighter than fries. The two fryers
 * stand on opposite walls, so in co-op one chef owns each clock and a fish-and-chips plate is a
 * walk across the kitchen. The crate of fish sits in the middle island, one step from either side.
 * Pita, hummus and the toaster line the left wall; fries and a plate rack line the right;
 * the lemonade corner runs along the bottom. Each dish is 8 handled steps or fewer.
 */
export const LEVEL_18: LevelDef = {
  id: '18',
  name: 'Jaffa Port: Old Port Fish',
  cols: 9,
  rows: 10,
  stations: [
    ...hatches([3, 4, 5]),
    { id: 'crate-pita', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'pita' },
    { id: 'toaster-0', kind: 'toaster', pos: { x: 0, y: 3 } },
    { id: 'plates-0', kind: 'plateRack', pos: { x: 0, y: 4 } },
    { id: 'hummus', kind: 'sauce', pos: { x: 0, y: 5 }, ingredient: 'hummus' },
    { id: 'fryer-0', kind: 'fryer', pos: { x: 0, y: 6 } },
    { id: 'counter-0', kind: 'counter', pos: { x: 0, y: 7 } },
    { id: 'trash', kind: 'trash', pos: { x: 0, y: 8 } },
    { id: 'fryer-1', kind: 'fryer', pos: { x: 8, y: 2 } },
    { id: 'crate-fries', kind: 'crate', pos: { x: 8, y: 3 }, ingredient: 'fries' },
    { id: 'counter-1', kind: 'counter', pos: { x: 8, y: 4 } },
    { id: 'plates-1', kind: 'plateRack', pos: { x: 8, y: 5 } },
    { id: 'counter-6', kind: 'counter', pos: { x: 8, y: 6 } },
    { id: 'counter-7', kind: 'counter', pos: { x: 8, y: 7 } },
    { id: 'crate-fish', kind: 'crate', pos: { x: 4, y: 4 }, ingredient: 'fish' },
    { id: 'counter-2', kind: 'counter', pos: { x: 3, y: 4 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 5, y: 4 } },
    { id: 'counter-4', kind: 'counter', pos: { x: 4, y: 7 } },
    { id: 'crate-cup', kind: 'crate', pos: { x: 2, y: 9 }, ingredient: 'cup' },
    { id: 'crate-lemon', kind: 'crate', pos: { x: 3, y: 9 }, ingredient: 'lemon' },
    { id: 'board-1', kind: 'board', pos: { x: 4, y: 9 } },
    { id: 'counter-5', kind: 'counter', pos: { x: 5, y: 9 } },
    { id: 'tap-0', kind: 'tap', pos: { x: 6, y: 9 } },
  ],
  chefSpawns: [
    { x: 4, y: 5 },
    { x: 3, y: 5 },
    { x: 5, y: 5 },
    { x: 2, y: 5 },
  ],
  durationSec: 160,
  recipes: ['fishAndChips', 'fishPita', 'hummusPita', 'fries', 'lemonade'],
  patienceSec: 62,
  firstTicketSec: 3,
  spawnIntervalSec: 9,
  rushSec: 30,
  rushSpawnIntervalSec: 6,
  maxOpenTickets: 5,
  // 5 plates solo (4 open orders + 1), +1 per extra chef: generous, only stops plate spam.
  plates: { base: 5, perChef: 1 },
  // Set from the bot's worst seed (6767 of seeds 1-5): 3 stars just under it, 2 at about half, 1 at about an eighth.
  starScores: [850, 3300, 6500],
  // Paced to the hardest rate the one-dish test bot survives with 0 expired customers (spawn 9 s, patience 62 s;
  // tighter and it loses orders), which scores 74.5 against a 148 target. Raise the pace and drop this flag
  // once a smarter bot can clear it.
  breather: true,
};
