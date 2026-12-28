import { describe, expect, it } from 'vitest';
import { LEVEL_LIST } from '../content/levels.js';
import type { LevelDef } from '../content/types.js';
import { TICKS_PER_SEC } from './constants.js';
import { createGame } from './init.js';
import { nextTruckTurn, truckTurnTicks } from './truck.js';
import { step } from './step.js';
import { idle, registerTestLevel } from './testing/helpers.js';
import type { GameEvent, GameState, IngredientItem, Thing } from './types.js';

/** A small kitchen: a row of four counters, one counter apart from the row, a board and a grill. */
const TEST_TRUCK: LevelDef = registerTestLevel({
  id: 'test-truck',
  name: 'Test truck',
  cols: 8,
  rows: 5,
  stations: [
    { id: 'hatch-0', kind: 'hatch', pos: { x: 3, y: 0 } },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 4 } },
    { id: 'trash', kind: 'trash', pos: { x: 7, y: 4 } },
    { id: 'crate-bun', kind: 'crate', pos: { x: 1, y: 4 }, ingredient: 'bun' },
    { id: 'c0', kind: 'counter', pos: { x: 1, y: 2 } },
    { id: 'c1', kind: 'counter', pos: { x: 2, y: 2 } },
    { id: 'c2', kind: 'counter', pos: { x: 3, y: 2 } },
    { id: 'c3', kind: 'counter', pos: { x: 4, y: 2 } },
    { id: 'lone', kind: 'counter', pos: { x: 6, y: 2 } },
    { id: 'up0', kind: 'counter', pos: { x: 6, y: 1 } },
    { id: 'board-0', kind: 'board', pos: { x: 5, y: 2 } },
    { id: 'grill-0', kind: 'grill', pos: { x: 0, y: 2 } },
  ],
  chefSpawns: [{ x: 3, y: 3 }],
  durationSec: 60,
  recipes: ['burger'],
  patienceSec: 60,
  firstTicketSec: 50,
  spawnIntervalSec: 50,
  rushSec: 5,
  rushSpawnIntervalSec: 50,
  maxOpenTickets: 2,
  truck: { turns: [{ atSec: 10, dir: 'right' }], warnSec: 2 },
  starScores: [1, 2, 3],
});

/**
 * Test level variants with another truck schedule.
 * @param truck - the truck block (or none)
 * @param id - id of the variant
 * @returns the registered level id
 */
function variant(truck: LevelDef['truck'], id: string): string {
  const level: LevelDef = { ...TEST_TRUCK, id };
  if (truck) level.truck = truck;
  else delete level.truck;
  registerTestLevel(level);
  return id;
}

/**
 * An ingredient for the tests.
 * @param id - ingredient id
 * @returns a raw item
 */
function item(id = 'bun'): IngredientItem {
  return { id, cook: 'raw', perfect: false, chopped: false };
}

/**
 * Put things on stations of a fresh game and park the clock one tick before a tick.
 * @param levelId - level
 * @param things - station id to thing
 * @param tick - the tick the next step will run
 * @returns the prepared state
 */
function setup(levelId: string, things: Record<string, Thing>, tick: number): GameState {
  const s = createGame(levelId, 7);
  for (const [id, thing] of Object.entries(things)) s.stations[id]!.thing = thing;
  s.tick = tick;
  return s;
}

/**
 * Every loose ingredient id and plate in the world, sorted, to prove nothing is lost.
 * @param s - state
 * @returns a sorted list of labels
 */
function inventory(s: GameState): string[] {
  const out: string[] = [];
  const add = (t: Thing | null): void => {
    if (t?.kind === 'ingredient') out.push(t.item.id);
    if (t?.kind === 'plate') out.push(`plate:${t.items.map((i) => i.id).join('+')}`);
  };
  for (const st of Object.values(s.stations)) add(st.thing);
  for (const c of s.chefs) add(c.held);
  return out.sort();
}

const TURN_TICK = 10 * TICKS_PER_SEC;
const ing = (id: string): Thing => ({ kind: 'ingredient', item: item(id) });

describe('moving truck: schedule and telegraph', () => {
  it('lists the turns in time order and finds the next one', () => {
    const level = { ...TEST_TRUCK, truck: { warnSec: 2, turns: [{ atSec: 30, dir: 'left' as const }, { atSec: 10, dir: 'right' as const, strength: 2 }] } };
    expect(truckTurnTicks(level)).toEqual([
      { tick: 200, dir: 'right', strength: 2 },
      { tick: 600, dir: 'left', strength: 1 },
    ]);
    expect(nextTruckTurn(level, 0)).toEqual({ turn: 0, dir: 'right', inTicks: 200 });
    expect(nextTruckTurn(level, 201)).toEqual({ turn: 1, dir: 'left', inTicks: 399 });
    expect(nextTruckTurn(level, 601)).toBeNull();
  });

  it('warns exactly warnSec before the turn, then turns', () => {
    const events: { tick: number; e: GameEvent }[] = [];
    let s = createGame('test-truck', 1);
    while (s.tick < TURN_TICK + 5) {
      const at = s.tick;
      const r = step(s, []);
      s = r.state;
      for (const e of r.events) if (e.type === 'turnIncoming' || e.type === 'truckTurned') events.push({ tick: at, e });
    }
    expect(events).toEqual([
      { tick: TURN_TICK - 2 * TICKS_PER_SEC, e: { type: 'turnIncoming', turn: 0, dir: 'right', inSec: 2 } },
      { tick: TURN_TICK, e: { type: 'truckTurned', turn: 0, dir: 'right', slid: 0 } },
    ]);
  });
});

describe('moving truck: sliding', () => {
  it('slides a loose item one counter in the turn direction', () => {
    const r = step(setup('test-truck', { c0: ing('bun') }, TURN_TICK), []);
    expect(r.state.stations['c0']!.thing).toBeNull();
    expect(r.state.stations['c1']!.thing).toEqual(ing('bun'));
    expect(r.events).toContainEqual({ type: 'truckTurned', turn: 0, dir: 'right', slid: 1 });
  });

  it('slides plates too, with their contents', () => {
    const plate: Thing = { kind: 'plate', items: [item('bun'), item('steak')] };
    const r = step(setup('test-truck', { c1: plate }, TURN_TICK), []);
    expect(r.state.stations['c2']!.thing).toEqual(plate);
  });

  it('shifts a free run together but never stacks onto a taken counter', () => {
    const r = step(setup('test-truck', { c0: ing('a'), c1: ing('b'), c3: ing('d') }, TURN_TICK), []);
    // c3 has no counter to its right (the board is not a counter): it stays. Then c1 cannot enter
    // the taken c2? c2 is empty, so b moves; and a follows into the freed c1.
    expect(r.state.stations['c3']!.thing).toEqual(ing('d'));
    expect(r.state.stations['c2']!.thing).toEqual(ing('b'));
    expect(r.state.stations['c1']!.thing).toEqual(ing('a'));
    expect(r.state.stations['c0']!.thing).toBeNull();
  });

  it('keeps an item whose way is blocked by a full row end', () => {
    const r = step(setup('test-truck', { c2: ing('x'), c3: ing('y') }, TURN_TICK), []);
    expect(r.state.stations['c2']!.thing).toEqual(ing('x'));
    expect(r.state.stations['c3']!.thing).toEqual(ing('y'));
    expect(r.events).toContainEqual({ type: 'truckTurned', turn: 0, dir: 'right', slid: 0 });
  });

  it('never moves what is secure: hands, heat, boards', () => {
    const s = setup('test-truck', { 'board-0': ing('lettuce'), 'grill-0': ing('patty') }, TURN_TICK);
    s.chefs[0]!.held = ing('bun');
    const r = step(s, []);
    expect(r.state.stations['board-0']!.thing).toEqual(ing('lettuce'));
    expect(r.state.stations['grill-0']!.thing).toEqual(ing('patty'));
    expect(r.state.chefs[0]!.held).toEqual(ing('bun'));
  });

  it('slides along the other axes and in two steps with strength 2', () => {
    const up = variant({ turns: [{ atSec: 10, dir: 'up' }], warnSec: 2 }, 'test-truck-up');
    const r = step(setup(up, { lone: ing('z') }, TURN_TICK), []);
    expect(r.state.stations['up0']!.thing).toEqual(ing('z'));
    const strong = variant({ turns: [{ atSec: 10, dir: 'right', strength: 2 }], warnSec: 2 }, 'test-truck-strong');
    const r2 = step(setup(strong, { c0: ing('a') }, TURN_TICK), []);
    expect(r2.state.stations['c2']!.thing).toEqual(ing('a'));
  });

  it('plate clips make plates secure but not loose ingredients', () => {
    const clipped = variant({ turns: [{ atSec: 10, dir: 'right' }], warnSec: 2, plateClips: true }, 'test-truck-clips');
    const plate: Thing = { kind: 'plate', items: [item('bun')] };
    const r = step(setup(clipped, { c0: plate, c1: ing('b') }, TURN_TICK), []);
    expect(r.state.stations['c0']!.thing).toEqual(plate);
    expect(r.state.stations['c2']!.thing).toEqual(ing('b'));
  });

  it('carries the placed-by note with the thing, so a teammate pickup still counts as a pass', () => {
    const s = setup('test-truck', { c0: ing('a') }, TURN_TICK);
    s.placedBy['c0'] = 0;
    const r = step(s, []);
    expect(r.state.placedBy).toEqual({ c1: 0 });
  });

  it('loses nothing over a whole level of turns', () => {
    const many = variant({ turns: [2, 6, 11, 15, 20, 24].map((atSec, i) => ({ atSec, dir: (['right', 'left', 'up', 'down', 'right', 'left'] as const)[i]! })), warnSec: 2 }, 'test-truck-many');
    const s = setup(many, { c0: ing('a'), c1: ing('b'), lone: ing('c'), c3: { kind: 'plate', items: [item('d')] } }, 0);
    const before = inventory(s);
    const r = idle(s, 30 * TICKS_PER_SEC);
    expect(inventory(r.state)).toEqual(before);
  });
});

describe('moving truck: determinism and old levels', () => {
  it('replays identically from the same seed', () => {
    const a = idle(setup('test-truck', { c0: ing('a') }, 0), 15 * TICKS_PER_SEC);
    const b = idle(setup('test-truck', { c0: ing('a') }, 0), 15 * TICKS_PER_SEC);
    expect(b).toEqual(a);
  });

  it('uses no random numbers: the RNG stream matches a level without a truck', () => {
    const noTruck = variant(undefined, 'test-truck-none');
    const a = idle(createGame('test-truck', 5), 15 * TICKS_PER_SEC).state;
    const b = idle(createGame(noTruck, 5), 15 * TICKS_PER_SEC).state;
    expect(a.rng).toBe(b.rng);
    expect(a.tickets).toEqual(b.tickets);
  });

  it('is a no-op on levels without a truck: no events, no extra state', () => {
    for (const level of LEVEL_LIST.filter((l) => !l.truck)) {
      const r = step(createGame(level.id, 3), []);
      expect(r.events.some((e) => e.type === 'turnIncoming' || e.type === 'truckTurned')).toBe(false);
      expect(Object.keys(r.state).sort()).toEqual(Object.keys(createGame(level.id, 3)).sort());
    }
  });
});
