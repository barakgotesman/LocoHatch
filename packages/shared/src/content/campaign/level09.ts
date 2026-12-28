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
 * Level 9, White City: the pita kiosk (an arrival level, so a breather). A small 7 x 9 kiosk. The
 * toaster stands on the left wall and the fryers on the right, so the two clocks tick at opposite
 * ends and a pita-with-falafel is a walk across the kiosk. Hummus is a dispenser beside the
 * plates: it lands straight on the plate. The lemonade corner (cups, lemons, a board, the tap)
 * runs along the bottom wall; the id stays `lemonade`, though in Tel Aviv it is limonana.
 */
export const LEVEL_9: LevelDef = {
  id: '9',
  name: 'White City: Pita Kiosk',
  cols: 7,
  rows: 9,
  stations: [
    ...hatches([2, 3, 4]),
    { id: 'crate-pita', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'pita' },
    { id: 'toaster-0', kind: 'toaster', pos: { x: 0, y: 3 } },
    { id: 'toaster-1', kind: 'toaster', pos: { x: 0, y: 4 } },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 5 } },
    { id: 'hummus', kind: 'sauce', pos: { x: 0, y: 6 }, ingredient: 'hummus' },
    { id: 'counter-0', kind: 'counter', pos: { x: 0, y: 7 } },
    { id: 'fryer-0', kind: 'fryer', pos: { x: 6, y: 2 } },
    { id: 'fryer-1', kind: 'fryer', pos: { x: 6, y: 3 } },
    { id: 'fryer-2', kind: 'fryer', pos: { x: 6, y: 4 } },
    { id: 'crate-falafel', kind: 'crate', pos: { x: 6, y: 5 }, ingredient: 'falafel' },
    { id: 'crate-fries', kind: 'crate', pos: { x: 6, y: 6 }, ingredient: 'fries' },
    { id: 'trash', kind: 'trash', pos: { x: 6, y: 7 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 2, y: 4 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 3, y: 4 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 4, y: 4 } },
    { id: 'crate-cup', kind: 'crate', pos: { x: 1, y: 8 }, ingredient: 'cup' },
    { id: 'crate-lemon', kind: 'crate', pos: { x: 2, y: 8 }, ingredient: 'lemon' },
    { id: 'board-0', kind: 'board', pos: { x: 3, y: 8 } },
    { id: 'counter-4', kind: 'counter', pos: { x: 4, y: 8 } },
    { id: 'tap-0', kind: 'tap', pos: { x: 5, y: 8 } },
  ],
  chefSpawns: [
    { x: 3, y: 6 },
    { x: 2, y: 6 },
    { x: 4, y: 6 },
    { x: 1, y: 6 },
  ],
  durationSec: 150,
  recipes: ['hummusPita', 'falafelPita', 'fries', 'lemonade'],
  patienceSec: 59,
  firstTicketSec: 3,
  spawnIntervalSec: 8.5,
  rushSec: 30,
  rushSpawnIntervalSec: 5.1,
  maxOpenTickets: 5,
  // 5 plates solo (4 open orders + 1), +1 per extra chef: generous, only stops plate spam.
  plates: { base: 5, perChef: 1 },
  // Set from the bot's worst seed (about 5600): 3 stars is just under it, like the other levels.
  starScores: [900, 3500, 6900],
  // The arrival at a new stop: easier than the level before it, so the ordering test allows it.
  breather: true,
};
