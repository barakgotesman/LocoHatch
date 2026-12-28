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
 * Level 20, Jaffa Port: Drive to the Festival. The finale, and a remix: the truck is on its way
 * to the festival, so it drives. The one new element is the MOVING TRUCK (decision 0014): on a
 * fixed schedule of turns, loose dishes and ingredients lying on the plain counters slide one
 * counter along, so a plate left on the plating island is not where it was left. A rumble and a
 * leaning truck icon warn two seconds before each turn; nothing is ever lost, and anything in a
 * chef's hands or on a grill, fryer, toaster or blender stays put. Everything else is the
 * campaign's greatest hits at once: orders arrive in bursts (waves), some tickets carry twists
 * (modifiers), and burnt food left alone ignites (fire).
 *
 * Layout: the heat stations stand in one column down the right wall (two fryers then two grills,
 * so a fire walks down the row) with the extinguisher at the top end. The toasters, plates and
 * the three dispensers (hummus, tahini, sauce) line the left wall; the crates and the blender sit
 * along the bottom. The middle is a clear plating island of two counter rows, the part the truck
 * slides along. The menu uses only dishes the player already knows.
 */
export const LEVEL_20: LevelDef = {
  id: '20',
  name: 'Jaffa Port: Drive to the Festival',
  cols: 9,
  rows: 11,
  stations: [
    ...hatches([3, 4, 5]),
    // Left wall, top to bottom: cheese, pita and its toaster, plates, the dispensers, the bun
    // crate and its toaster, then sauce.
    { id: 'crate-cheese', kind: 'crate', pos: { x: 0, y: 1 }, ingredient: 'cheese' },
    { id: 'crate-pita', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'pita' },
    { id: 'toaster-0', kind: 'toaster', pos: { x: 0, y: 3 } },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 4 } },
    { id: 'hummus', kind: 'sauce', pos: { x: 0, y: 5 }, ingredient: 'hummus' },
    { id: 'tahini', kind: 'sauce', pos: { x: 0, y: 6 }, ingredient: 'tahini' },
    { id: 'crate-toast', kind: 'crate', pos: { x: 0, y: 7 }, ingredient: 'toastedBun' },
    { id: 'toaster-1', kind: 'toaster', pos: { x: 0, y: 8 } },
    { id: 'sauce', kind: 'sauce', pos: { x: 0, y: 9 }, ingredient: 'sauce' },
    // Right wall: the extinguisher, then the heat column (fryer, fryer, grill, grill) with the
    // crates of what cooks there beside it, so a fire that is ignored walks down the row.
    { id: 'extinguisher-0', kind: 'extinguisher', pos: { x: 8, y: 1 } },
    { id: 'crate-falafel', kind: 'crate', pos: { x: 8, y: 2 }, ingredient: 'falafel' },
    { id: 'fryer-0', kind: 'fryer', pos: { x: 8, y: 3 } },
    { id: 'fryer-1', kind: 'fryer', pos: { x: 8, y: 4 } },
    { id: 'crate-eggplant', kind: 'crate', pos: { x: 8, y: 5 }, ingredient: 'eggplant' },
    { id: 'trash', kind: 'trash', pos: { x: 8, y: 6 } },
    { id: 'grill-0', kind: 'grill', pos: { x: 8, y: 7 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 8, y: 8 } },
    { id: 'crate-steak', kind: 'crate', pos: { x: 8, y: 9 }, ingredient: 'steak' },
    // Fries crate by the top of the heat column; bottom wall: the shake corner and the egg.
    { id: 'crate-fries', kind: 'crate', pos: { x: 7, y: 0 }, ingredient: 'fries' },
    { id: 'crate-ice', kind: 'crate', pos: { x: 1, y: 10 }, ingredient: 'iceCream' },
    { id: 'crate-choc', kind: 'crate', pos: { x: 2, y: 10 }, ingredient: 'chocolate' },
    { id: 'blender-0', kind: 'blender', pos: { x: 3, y: 10 } },
    { id: 'crate-egg', kind: 'crate', pos: { x: 7, y: 10 }, ingredient: 'egg' },
    // The plating island: two rows of counters the truck slides things along.
    { id: 'counter-0', kind: 'counter', pos: { x: 3, y: 4 } },
    { id: 'counter-1', kind: 'counter', pos: { x: 4, y: 4 } },
    { id: 'counter-2', kind: 'counter', pos: { x: 5, y: 4 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 6, y: 4 } },
    { id: 'counter-4', kind: 'counter', pos: { x: 3, y: 7 } },
    { id: 'counter-5', kind: 'counter', pos: { x: 4, y: 7 } },
    { id: 'counter-6', kind: 'counter', pos: { x: 5, y: 7 } },
    { id: 'counter-7', kind: 'counter', pos: { x: 6, y: 7 } },
  ],
  chefSpawns: [
    { x: 4, y: 5 },
    { x: 3, y: 5 },
    { x: 5, y: 5 },
    { x: 2, y: 5 },
  ],
  durationSec: 180,
  // Menu weights by repetition (a recipe is drawn uniformly from this list): the shake and the
  // fries come twice as often as the three long dishes, so the sabich is the occasional showpiece.
  recipes: ['steakBurger', 'falafelPita', 'sabich', 'chocolateShake', 'fries', 'chocolateShake', 'fries'],
  patienceSec: 80,
  // Wave levels take their first customer from the first wave; this is its start.
  firstTicketSec: 8,
  spawnIntervalSec: 12,
  rushSec: 30,
  rushSpawnIntervalSec: 8,
  maxOpenTickets: 5,
  plates: { base: 5, perChef: 1 },
  // Bursts of orders with a calm gap between them (the prep window), as in the beach rush.
  waves: [
    { startSec: 8, intervalSec: 5, count: 3 },
    { startSec: 58, intervalSec: 5, count: 3 },
    { startSec: 108, intervalSec: 5, count: 3 },
    { startSec: 150, intervalSec: 5, count: 3 },
  ],
  // Twists on some tickets. An ordered dish (the sabich) is never twisted, so "extra" and
  // "hold the" never contradict its fixed layers; "hold the" only fits the steak burger here.
  modifiers: {
    allowed: ['remove', 'wellDone', 'special'],
    chance: 0.25,
    maxOpen: 2,
    removable: ['cheese', 'sauce'],
  },
  fire: { igniteAfterSec: 10, warnSec: 4, spreadAfterSec: 6, extinguisherCooldownSec: 3 },
  // The festival road: six turns, a rumble two seconds before each. Alternating sides, so a dish
  // that slid right one turn slides back the next if the counters allow.
  truck: {
    warnSec: 2,
    turns: [
      { atSec: 25, dir: 'right' },
      { atSec: 50, dir: 'left' },
      { atSec: 78, dir: 'right' },
      { atSec: 104, dir: 'left' },
      { atSec: 130, dir: 'right' },
      { atSec: 158, dir: 'left' },
    ],
  },
  twists: ['modifiers', 'fire', 'movingTruck', 'waves'],
  // Set from the bot's worst seed (about 4000): 3 stars is just under it, 2 about half, 1 about 13 %.
  starScores: [520, 2000, 3900],
};
