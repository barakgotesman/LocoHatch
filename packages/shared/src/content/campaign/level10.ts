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
 * Level 10, White City: Cafe Dizengoff. The first level with regulars and a VIP, switched on by
 * the `regulars` block only (decision 0006): Tamar, Avi and Rina each come back for their
 * favourite dish and tip extra when served fast, and now and then a critic with a short fuse
 * orders anything on the menu. The kitchen is a 9 x 10 cafe: pita and falafel along the left and
 * right walls (the toasters are shared by pita and the steak burger's bun), grills and sauce on
 * the right, the shake bar along the bottom.
 */
export const LEVEL_10: LevelDef = {
  id: '10',
  name: 'White City: Cafe Dizengoff',
  cols: 9,
  rows: 10,
  stations: [
    ...hatches([3, 4, 5]),
    { id: 'crate-pita', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'pita' },
    { id: 'toaster-0', kind: 'toaster', pos: { x: 0, y: 3 } },
    { id: 'toaster-1', kind: 'toaster', pos: { x: 0, y: 4 } },
    { id: 'crate-toast', kind: 'crate', pos: { x: 0, y: 5 }, ingredient: 'toastedBun' },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 6 } },
    { id: 'hummus', kind: 'sauce', pos: { x: 0, y: 7 }, ingredient: 'hummus' },
    { id: 'sauce', kind: 'sauce', pos: { x: 0, y: 8 }, ingredient: 'sauce' },
    { id: 'fryer-0', kind: 'fryer', pos: { x: 8, y: 2 } },
    { id: 'fryer-1', kind: 'fryer', pos: { x: 8, y: 3 } },
    { id: 'crate-falafel', kind: 'crate', pos: { x: 8, y: 4 }, ingredient: 'falafel' },
    { id: 'grill-0', kind: 'grill', pos: { x: 8, y: 5 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 8, y: 6 } },
    { id: 'crate-steak', kind: 'crate', pos: { x: 8, y: 7 }, ingredient: 'steak' },
    { id: 'crate-cheese', kind: 'crate', pos: { x: 8, y: 8 }, ingredient: 'cheese' },
    { id: 'trash', kind: 'trash', pos: { x: 8, y: 9 } },
    { id: 'blender-0', kind: 'blender', pos: { x: 2, y: 9 } },
    { id: 'crate-ice', kind: 'crate', pos: { x: 3, y: 9 }, ingredient: 'iceCream' },
    { id: 'crate-choc', kind: 'crate', pos: { x: 4, y: 9 }, ingredient: 'chocolate' },
    { id: 'blender-1', kind: 'blender', pos: { x: 5, y: 9 } },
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
  recipes: ['hummusPita', 'falafelPita', 'steakBurger', 'chocolateShake'],
  patienceSec: 64,
  firstTicketSec: 3,
  spawnIntervalSec: 9,
  rushSec: 30,
  rushSpawnIntervalSec: 5.5,
  maxOpenTickets: 5,
  // 6 plates solo (5 open orders + 1), +1 per extra chef: generous, only stops plate spam.
  plates: { base: 5, perChef: 1 },
  // Regulars and a VIP, on by data (decision 0006). Every favourite is on the menu.
  regulars: {
    regulars: ['tamar', 'avi', 'rina'],
    regularChance: 0.3,
    vip: { personas: ['critic'], chance: 0.06, maxPerLevel: 2, patienceMult: 0.7 },
  },
  twists: ['regulars'],
  // Set from the bot's worst seed (about 8000): 3 stars is just under it. Regular tips lift the score.
  starScores: [1100, 3800, 7600],
};
