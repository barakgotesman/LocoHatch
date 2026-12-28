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
 * Level 17, Jaffa Port: the flea market cart (an arrival level, so a breather). The one new element
 * is the RAIL CART, the first moving thing in the game. A wall of counters runs down the middle of
 * the 9 x 11 market stall and splits the kitchen into two halves: the bread, hummus, plates and
 * drinks on the left, the grill, cheese and salad bar on the right. Walkways along the top (by the
 * hatch) and the bottom connect the halves, but the short way across is a rail through a gap in the
 * wall. The cart rides it between the two stops and carries one thing at a time (a plate, a
 * chopped lemon): drop it on the cart on one side, a teammate lifts it off on the other. A solo
 * chef can use it too, or just walk round.
 *
 * Moving-obstacle rules (decision 0014): the cart stands still for five seconds at each stop and
 * is only usable then; it takes 1.5 s to cross; a half-second warning (a tick sound and a ghost
 * of the cart at its next stop) comes before it leaves; both walkways stay open, so it never
 * closes the only route. A chef standing on the rail when the cart arrives is moved to the
 * nearest free tile, no penalty.
 */
export const LEVEL_17: LevelDef = {
  id: '17',
  name: 'Jaffa Port: Flea Market Cart',
  cols: 9,
  rows: 11,
  stations: [
    ...hatches([3, 4, 5]),
    // Left wall, top to bottom: pita and toaster, hummus, the plates, then the drinks corner.
    { id: 'crate-pita', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'pita' },
    { id: 'toaster-0', kind: 'toaster', pos: { x: 0, y: 3 } },
    { id: 'hummus', kind: 'sauce', pos: { x: 0, y: 4 }, ingredient: 'hummus' },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 5 } },
    { id: 'crate-cup', kind: 'crate', pos: { x: 0, y: 6 }, ingredient: 'cup' },
    { id: 'crate-lemon', kind: 'crate', pos: { x: 0, y: 7 }, ingredient: 'lemon' },
    { id: 'board-0', kind: 'board', pos: { x: 0, y: 8 } },
    { id: 'tap-0', kind: 'tap', pos: { x: 1, y: 10 } },
    { id: 'counter-0', kind: 'counter', pos: { x: 2, y: 10 } },
    { id: 'trash', kind: 'trash', pos: { x: 3, y: 10 } },
    // Right wall: burger parts and the grills, then the salad bar along the bottom.
    { id: 'crate-bun', kind: 'crate', pos: { x: 8, y: 2 }, ingredient: 'bun' },
    { id: 'crate-patty', kind: 'crate', pos: { x: 8, y: 3 }, ingredient: 'patty' },
    { id: 'grill-0', kind: 'grill', pos: { x: 8, y: 4 } },
    { id: 'grill-1', kind: 'grill', pos: { x: 8, y: 5 } },
    { id: 'crate-cheese', kind: 'crate', pos: { x: 8, y: 6 }, ingredient: 'cheese' },
    { id: 'board-1', kind: 'board', pos: { x: 8, y: 7 } },
    { id: 'crate-lettuce', kind: 'crate', pos: { x: 8, y: 8 }, ingredient: 'lettuce' },
    { id: 'crate-tomato', kind: 'crate', pos: { x: 7, y: 10 }, ingredient: 'tomato' },
    { id: 'crate-onion', kind: 'crate', pos: { x: 6, y: 10 }, ingredient: 'onion' },
    { id: 'board-2', kind: 'board', pos: { x: 5, y: 10 } },
    // The wall down the middle (counters you can also stage food on), with the rail gap at y = 5.
    { id: 'wall-0', kind: 'counter', pos: { x: 4, y: 2 } },
    { id: 'wall-1', kind: 'counter', pos: { x: 4, y: 3 } },
    { id: 'wall-2', kind: 'counter', pos: { x: 4, y: 4 } },
    { id: 'wall-3', kind: 'counter', pos: { x: 4, y: 6 } },
    { id: 'wall-4', kind: 'counter', pos: { x: 4, y: 7 } },
    { id: 'wall-5', kind: 'counter', pos: { x: 4, y: 8 } },
    // A counter in each half to build a plate on.
    { id: 'counter-2', kind: 'counter', pos: { x: 2, y: 7 } },
    { id: 'counter-3', kind: 'counter', pos: { x: 6, y: 3 } },
    // The rail cart. Its `pos` is its first stop (the left one); the mover below moves it.
    { id: 'cart-0', kind: 'cart', pos: { x: 3, y: 5 } },
  ],
  movers: [
    {
      id: 'rail-0',
      kind: 'cart',
      path: [
        { x: 3, y: 5 },
        { x: 5, y: 5 },
      ],
      pingPong: true,
      // 5 s at each stop, 1.5 s across: the longest it ever closes the gap is 1.5 s (< 2 s).
      dwellTicks: 100,
      travelTicks: 30,
      phase: 0,
      rider: 'cart-0',
    },
  ],
  chefSpawns: [
    { x: 2, y: 9 },
    { x: 6, y: 9 },
    { x: 3, y: 9 },
    { x: 5, y: 9 },
  ],
  durationSec: 150,
  recipes: ['hummusPita', 'salad', 'cheeseburger', 'lemonade'],
  patienceSec: 61,
  firstTicketSec: 3,
  spawnIntervalSec: 10.2,
  rushSec: 30,
  rushSpawnIntervalSec: 6.8,
  maxOpenTickets: 5,
  // 6 plates solo (5 open orders + 1), +1 per extra chef: generous, only stops plate spam.
  plates: { base: 5, perChef: 1 },
  twists: ['movers'],
  starScores: [600, 2250, 4500],
  // The arrival at a new stop: easier than the gate before it, so the ordering test allows it.
  breather: true,
};
