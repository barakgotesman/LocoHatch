import { describe, expect, it } from 'vitest';
import { slicedFrom } from '../content/ingredients.js';
import { MACHINES, producerOf } from '../content/machines.js';
import { getRecipe } from '../content/recipes.js';
import type { LevelDef, StationDef } from '../content/types.js';
import { TICKS_PER_SEC } from './constants.js';
import { dishSteps } from './difficulty.js';
import { createGame } from './init.js';
import { step } from './step.js';
import type { GameState } from './types.js';
import { doTaps, idle, registerTestLevel, withTicket } from './testing/helpers.js';

/**
 * Pizza: dough rolled on a board, built at the pizza table, baked in the oven, optionally cut into
 * slices on a board. Runs on a hand-built kitchen, so no campaign level has to use pizza yet.
 */

const stations: StationDef[] = [
  { id: 'hatch-0', kind: 'hatch', pos: { x: 3, y: 0 } },
  { id: 'crate-dough', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'dough' },
  { id: 'board-0', kind: 'board', pos: { x: 1, y: 2 } },
  { id: 'table', kind: 'pizzaTable', pos: { x: 2, y: 2 } },
  { id: 'oven-0', kind: 'oven', pos: { x: 3, y: 2 } },
  { id: 'oven-1', kind: 'oven', pos: { x: 4, y: 2 } },
  { id: 'plates', kind: 'plateRack', pos: { x: 5, y: 2 } },
  { id: 'trash', kind: 'trash', pos: { x: 6, y: 2 } },
  { id: 'counter-0', kind: 'counter', pos: { x: 7, y: 2 } },
  { id: 'sauce', kind: 'sauce', pos: { x: 0, y: 4 }, ingredient: 'sauce' },
  { id: 'crate-cheese', kind: 'crate', pos: { x: 1, y: 4 }, ingredient: 'cheese' },
  { id: 'crate-pepperoni', kind: 'crate', pos: { x: 2, y: 4 }, ingredient: 'pepperoni' },
  { id: 'crate-basil', kind: 'crate', pos: { x: 3, y: 4 }, ingredient: 'basil' },
  { id: 'crate-mushroom', kind: 'crate', pos: { x: 4, y: 4 }, ingredient: 'mushroom' },
  { id: 'crate-onion', kind: 'crate', pos: { x: 5, y: 4 }, ingredient: 'onion' },
  { id: 'crate-ham', kind: 'crate', pos: { x: 6, y: 4 }, ingredient: 'ham' },
  { id: 'crate-pineapple', kind: 'crate', pos: { x: 7, y: 4 }, ingredient: 'pineapple' },
  { id: 'board-1', kind: 'board', pos: { x: 8, y: 4 } },
];

const LEVEL: LevelDef = registerTestLevel({
  id: 'test-pizza',
  name: 'Test pizzeria',
  cols: 9,
  rows: 6,
  stations,
  chefSpawns: [{ x: 4, y: 3 }],
  durationSec: 900,
  recipes: ['margherita', 'margheritaSlices'],
  patienceSec: 900,
  firstTicketSec: 900,
  spawnIntervalSec: 900,
  rushSec: 0,
  rushSpawnIntervalSec: 900,
  maxOpenTickets: 2,
  starScores: [1, 2, 3],
});

/** The crates of the toppings that every pizza here chops, and the board they are cut on. */
type Topping = string;

/** A fresh game on the test pizzeria. */
function fresh(): GameState {
  return createGame(LEVEL.id, 1);
}

/**
 * Fetch an ingredient, cut it on a board and take it back into the hands.
 * @param s - state
 * @param crate - the crate to fetch it from
 * @param board - the board to cut it on
 * @returns the state with the chef holding the chopped ingredient
 */
function chopped(s: GameState, crate: string, board: string): GameState {
  return doTaps(doTaps(s, [crate, board]).state, [board]).state;
}

/**
 * Build a pizza at the table: rolled dough, sauce, cheese, then the toppings. The last topping
 * starts the work, and the chef stays at the table until the raw pizza is made.
 * @param toppings - crates of the toppings, each chopped on board-1
 * @param start - state to build from
 * @returns the state with the raw pizza waiting in the table and the chef's hands empty
 */
function built(toppings: Topping[], start: GameState = fresh()): GameState {
  let s = doTaps(chopped(start, 'crate-dough', 'board-0'), ['table']).state;
  s = doTaps(s, ['sauce', 'table']).state;
  s = doTaps(s, ['crate-cheese', 'table']).state;
  for (const crate of toppings) s = doTaps(chopped(s, crate, 'board-1'), ['table']).state;
  return s;
}

/**
 * Take the pizza from the table, bake it in an oven and take it out ready.
 * @param s - state with a raw pizza in the table
 * @param oven - which oven to use
 * @returns the state with the chef holding the baked pizza
 */
function baked(s: GameState, oven = 'oven-0'): GameState {
  let r = doTaps(doTaps(s, ['table']).state, [oven]).state;
  r = idle(r, 9 * TICKS_PER_SEC).state;
  return doTaps(r, [oven]).state;
}

describe('pizza content', () => {
  it('every pizza has one machine recipe and a sliced twin', () => {
    for (const out of ['margheritaPizza', 'pepperoniPizza', 'veggiePizza', 'hawaiianPizza']) {
      expect(producerOf(out)?.machine.kind, out).toBe('pizzaTable');
      expect(slicedFrom(`${out.replace('Pizza', '')}Slices`)?.source.id, out).toBe(out);
    }
    expect(MACHINES.pizzaTable.attended).toBe(true);
  });

  it('every pizza is orderable whole and sliced, and the sliced one is worth more and takes more steps', () => {
    const pairs: [string, string][] = [
      ['margherita', 'margheritaSlices'],
      ['pepperoniPizza', 'pepperoniSlices'],
      ['veggiePizza', 'veggieSlices'],
      ['hawaiianPizza', 'hawaiianSlices'],
    ];
    for (const [whole, sliced] of pairs) {
      expect(getRecipe(sliced).value, sliced).toBeGreaterThan(getRecipe(whole).value);
      expect(dishSteps(sliced), sliced).toBeGreaterThan(dishSteps(whole));
    }
  });
});

describe('oven', () => {
  it('bakes a raw pizza on its own clock, leaves it alone, then burns it', () => {
    let s = doTaps(built(['crate-basil']), ['table']).state;
    expect(s.chefs[0]!.held).toMatchObject({ item: { id: 'margheritaPizza', cook: 'raw' } });
    s = doTaps(s, ['oven-0']).state;
    expect(s.stations['oven-0']!.thing).toMatchObject({ item: { id: 'margheritaPizza' } });
    s = idle(s, 9 * TICKS_PER_SEC).state;
    expect(s.stations['oven-0']!.thing).toMatchObject({ item: { cook: 'cooked' } });
    s = idle(s, 8 * TICKS_PER_SEC).state;
    expect(s.stations['oven-0']!.thing).toMatchObject({ item: { cook: 'burnt' } });
  });

  it('refuses things that do not bake', () => {
    expect(doTaps(fresh(), ['crate-dough', 'oven-0']).events).toContainEqual({ type: 'blocked', chef: 0, reason: 'invalid' });
  });

  it('bakes two pizzas at once in two ovens', () => {
    let s = doTaps(doTaps(built(['crate-basil']), ['table']).state, ['oven-0']).state;
    s = doTaps(doTaps(built(['crate-pepperoni'], s), ['table']).state, ['oven-1']).state;
    expect(s.stations['oven-0']!.thing).toMatchObject({ item: { id: 'margheritaPizza' } });
    expect(s.stations['oven-1']!.thing).toMatchObject({ item: { id: 'pepperoniPizza' } });
  });
});

describe('pizza table', () => {
  it('will not take unrolled dough, and gives a wrong input back to empty hands', () => {
    expect(doTaps(fresh(), ['crate-dough', 'table']).events).toContainEqual({ type: 'blocked', chef: 0, reason: 'invalid' });
    let s = doTaps(chopped(fresh(), 'crate-dough', 'board-0'), ['table']).state;
    s = doTaps(s, ['sauce', 'table']).state;
    expect(s.stations['table']!.inputs).toHaveLength(2);
    s = doTaps(s, ['table']).state;
    expect(s.chefs[0]!.held).toMatchObject({ item: { id: 'sauce' } });
  });

  it('makes the pizza its toppings name', () => {
    const cases: [Topping[], string][] = [
      [['crate-basil'], 'margheritaPizza'],
      [['crate-pepperoni'], 'pepperoniPizza'],
      [['crate-mushroom', 'crate-onion'], 'veggiePizza'],
      [['crate-pineapple', 'crate-ham'], 'hawaiianPizza'],
    ];
    for (const [toppings, expected] of cases) {
      expect(built(toppings).stations['table']!.thing, expected).toMatchObject({ item: { id: expected } });
    }
  });
});

describe('slicing', () => {
  it('serves a whole pizza straight from the oven', () => {
    let s = withTicket(baked(built(['crate-basil'])), 'margherita');
    expect(s.chefs[0]!.held).toMatchObject({ item: { id: 'margheritaPizza', cook: 'cooked' } });
    s = doTaps(s, ['counter-0', 'plates']).state;
    s = doTaps(s, ['counter-0', 'hatch-0']).state;
    expect(s.stats.served).toBe(1);
  });

  it('cuts a baked pizza into slices on a board and serves them to a sliced order only', () => {
    const cut = doTaps(baked(built(['crate-basil'])), ['board-0']);
    // Putting the pizza down starts the cut, like chopping; the chef stays until it is done.
    expect(cut.events).toContainEqual({ type: 'chopStarted', chef: 0, stationId: 'board-0' });
    expect(cut.events).toContainEqual({ type: 'chopped', stationId: 'board-0' });
    expect(cut.state.stations['board-0']!.thing).toMatchObject({ item: { id: 'margheritaSlices', cook: 'cooked' } });

    let t = doTaps(cut.state, ['board-0', 'counter-0']).state;
    t = doTaps(t, ['plates', 'counter-0']).state;
    // A whole-pizza order does not accept slices.
    // (The menu now lists both dishes, so a random opening order could be the sliced one: clear it first.)
    t = { ...t, tickets: [] };
    t = doTaps(withTicket(t, 'margherita'), ['hatch-0']).state;
    expect(t.stats.served).toBe(0);
    // A sliced order does.
    t = doTaps(withTicket(t, 'margheritaSlices'), ['hatch-0']).state;
    expect(t.stats.served).toBe(1);
  });

  it('cutting is optional: walk away mid-cut and the pizza can still be plated whole', () => {
    let s = baked(built(['crate-basil']));
    s = step(s, [{ type: 'tapStation', chef: 0, stationId: 'board-0' }]).state;
    // Walk to the board and start cutting, then walk away before it is done.
    for (let i = 0; i < 400 && s.stations['board-0']!.progressTicks < 5; i++) s = step(s, []).state;
    expect(s.stations['board-0']!.progressTicks).toBeGreaterThan(0);
    s = step(s, [{ type: 'clearQueue', chef: 0 }]).state;
    expect(s.stations['board-0']!.thing).toMatchObject({ item: { id: 'margheritaPizza' } });
    // Come back with a plate: it goes on whole.
    s = doTaps(s, ['plates', 'board-0']).state;
    expect(s.chefs[0]!.held).toMatchObject({ kind: 'plate', items: [{ id: 'margheritaPizza' }] });
  });

  it('will not plate a raw pizza straight from the table: it has to be baked first', () => {
    const s = doTaps(built(['crate-basil']), ['plates', 'table']);
    expect(s.events).toContainEqual({ type: 'blocked', chef: 0, reason: 'cantPlate' });
    expect(s.state.chefs[0]!.held).toMatchObject({ kind: 'plate', items: [] });
    expect(s.state.stations['table']!.thing).toMatchObject({ item: { id: 'margheritaPizza', cook: 'raw' } });
  });

  it('refuses an unbaked pizza and ordinary ingredients on a board', () => {
    const s = doTaps(built(['crate-basil']), ['table']).state;
    expect(doTaps(s, ['board-0']).events).toContainEqual({ type: 'blocked', chef: 0, reason: 'invalid' });
    expect(doTaps(fresh(), ['crate-cheese', 'board-0']).events).toContainEqual({ type: 'blocked', chef: 0, reason: 'invalid' });
  });
});
