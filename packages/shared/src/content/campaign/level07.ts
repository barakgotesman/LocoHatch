import type { LevelDef, StationDef } from '../types.js';

/** A run of hatch tiles along the top wall. */
function hatches(xs: number[]): StationDef[] {
  return xs.map((x, i) => ({ id: `hatch-${i}`, kind: 'hatch', pos: { x, y: 0 } }));
}

/**
 * Level 7, Beach: the dish pit, on a tall 9 x 11 truck. New element: the sink. Plates are a
 * resource here (`dirtyPlates`): every served plate comes back dirty and has to be washed before
 * the rack gives it out again, and there are fewer plates than open orders, so a chef who never
 * washes runs dry. Burger parts and the steak line the left wall, fries, toaster and the lemon
 * board the right, and the drinks, the blender and the sink the bottom row. The sink sits at the
 * far end from the hatch (a long trip, so in co-op one chef can live there), the plate rack in
 * the middle of the left wall. Two counter islands leave a walkable ring around them.
 */
export const LEVEL_7: LevelDef = {
  id: '7',
  name: 'Beach: Dish Pit',
  cols: 9,
  rows: 11,
  stations: [
    ...hatches([3, 4, 5]),
    // Left wall: the grill line, then plates and the cold ingredients.
    { id: 'crate-patty', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'patty' },
    { id: 'crate-steak', kind: 'crate', pos: { x: 0, y: 3 }, ingredient: 'steak' },
    { id: 'grill-0', kind: 'grill', pos: { x: 0, y: 4 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 0, y: 5 } },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 6 } },
    { id: 'crate-bun', kind: 'crate', pos: { x: 0, y: 7 }, ingredient: 'bun' },
    { id: 'crate-cheese', kind: 'crate', pos: { x: 0, y: 8 }, ingredient: 'cheese' },
    { id: 'sauce', kind: 'sauce', pos: { x: 0, y: 9 }, ingredient: 'sauce' },
    // Right wall: fries, the toaster and the lemon board.
    { id: 'crate-fries', kind: 'crate', pos: { x: 8, y: 2 }, ingredient: 'fries' },
    { id: 'fryer-0', kind: 'fryer', pos: { x: 8, y: 3 } },
    { id: 'counter-4', kind: 'counter', pos: { x: 8, y: 4 } },
    { id: 'crate-toast', kind: 'crate', pos: { x: 8, y: 5 }, ingredient: 'toastedBun' },
    { id: 'toaster-0', kind: 'toaster', pos: { x: 8, y: 6 } },
    { id: 'counter-5', kind: 'counter', pos: { x: 8, y: 7 } },
    { id: 'board-0', kind: 'board', pos: { x: 8, y: 8 } },
    { id: 'trash', kind: 'trash', pos: { x: 8, y: 9 } },
    // Bottom row: shake corner, the sink in the middle, then the drinks corner.
    { id: 'crate-ice', kind: 'crate', pos: { x: 1, y: 10 }, ingredient: 'iceCream' },
    { id: 'blender-0', kind: 'blender', pos: { x: 2, y: 10 } },
    { id: 'crate-choc', kind: 'crate', pos: { x: 3, y: 10 }, ingredient: 'chocolate' },
    { id: 'sink-0', kind: 'sink', pos: { x: 4, y: 10 } },
    { id: 'crate-cup', kind: 'crate', pos: { x: 5, y: 10 }, ingredient: 'cup' },
    { id: 'tap-0', kind: 'tap', pos: { x: 6, y: 10 } },
    { id: 'crate-lemon', kind: 'crate', pos: { x: 7, y: 10 }, ingredient: 'lemon' },
    // Two counter islands with a lane around and between them.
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
  recipes: ['specialBurger', 'steakBurger', 'fries', 'lemonade', 'chocolateShake'],
  patienceSec: 72,
  firstTicketSec: 3,
  spawnIntervalSec: 11.5,
  rushSec: 30,
  rushSpawnIntervalSec: 7.5,
  maxOpenTickets: 5,
  dirtyPlates: true,
  twists: ['dirtyPlates'],
  // 4 plates solo (fewer than the 5 open orders), +1 per extra chef: washing is part of the loop.
  plates: { base: 3, perChef: 1 },
  // Set from the bot's worst seed (about 4840): 3 stars just under it, 2 stars about half, 1 star about 14%.
  starScores: [700, 2350, 4700],
};
