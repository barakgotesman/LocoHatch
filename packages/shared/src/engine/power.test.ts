import { describe, expect, it } from 'vitest';
import type { LevelDef, StationDef } from '../content/types.js';
import { TICKS_PER_SEC } from './constants.js';
import { createGame } from './init.js';
import { powerLoad, powerMeter } from './power.js';
import { step } from './step.js';
import type { GameEvent, GameState, IngredientItem } from './types.js';
import { doTaps, idle, registerTestLevel } from './testing/helpers.js';
import { LEVEL_LIST } from '../content/levels.js';

/**
 * Power: draws, the blown fuse, the fuse-box reset, and the promise that a brown-out never
 * burns or loses food. Runs on a hand-built kitchen so it does not depend on any campaign level.
 */

const stations: StationDef[] = [
  { id: 'hatch-0', kind: 'hatch', pos: { x: 0, y: 0 } },
  { id: 'fryer-0', kind: 'fryer', pos: { x: 1, y: 2 } },
  { id: 'fryer-1', kind: 'fryer', pos: { x: 2, y: 2 } },
  { id: 'oven-0', kind: 'oven', pos: { x: 3, y: 2 } },
  { id: 'blender-0', kind: 'blender', pos: { x: 4, y: 2 } },
  { id: 'grill-0', kind: 'grill', pos: { x: 5, y: 2 } },
  { id: 'crate-fries', kind: 'crate', pos: { x: 1, y: 4 }, ingredient: 'fries' },
  { id: 'crate-ice', kind: 'crate', pos: { x: 2, y: 4 }, ingredient: 'iceCream' },
  { id: 'crate-patty', kind: 'crate', pos: { x: 3, y: 4 }, ingredient: 'patty' },
  { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 4 } },
  { id: 'trash', kind: 'trash', pos: { x: 6, y: 4 } },
  { id: 'generator', kind: 'generator', pos: { x: 7, y: 2 } },
  { id: 'fuse', kind: 'fuseBox', pos: { x: 8, y: 4 } },
];

const BASE = {
  name: 'Test power',
  cols: 9,
  rows: 6,
  stations,
  chefSpawns: [{ x: 4, y: 3 }],
  durationSec: 900,
  recipes: ['fries'],
  patienceSec: 900,
  firstTicketSec: 900,
  spawnIntervalSec: 900,
  rushSec: 0,
  rushSpawnIntervalSec: 900,
  maxOpenTickets: 2,
  starScores: [1, 2, 3],
} satisfies Omit<LevelDef, 'id'>;

const POWER_LEVEL: LevelDef = registerTestLevel({
  ...BASE,
  id: 'test-power',
  power: { capacity: 4, draws: { fryer: 2, oven: 3, blender: 2 }, resetSec: 1.5, warnAt: 0.75 },
});
registerTestLevel({
  ...BASE,
  id: 'test-power-chill',
  power: { capacity: Infinity, draws: { fryer: 2, oven: 3, blender: 2 }, resetSec: 1.5, warnAt: 0.75 },
});

/**
 * A loose raw ingredient.
 * @param id - ingredient id
 * @returns a fresh item
 */
function raw(id: string): IngredientItem {
  return { id, cook: 'raw', perfect: false, chopped: false };
}

/**
 * Copy of a state with raw food put straight onto heat stations.
 * @param s - state
 * @param loads - station id to ingredient id
 * @returns the edited copy
 */
function withFood(s: GameState, loads: Record<string, string>): GameState {
  const c = JSON.parse(JSON.stringify(s)) as GameState;
  for (const [stationId, id] of Object.entries(loads)) c.stations[stationId]!.thing = { kind: 'ingredient', item: raw(id) };
  return c;
}

/**
 * Names of the events of one type.
 * @param events - events
 * @param type - event type
 * @returns the matching events
 */
function ofType<T extends GameEvent['type']>(events: GameEvent[], type: T): Extract<GameEvent, { type: T }>[] {
  return events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);
}

describe('power accounting', () => {
  it('starts with a healthy fuse and an empty load', () => {
    const s = createGame('test-power', 1);
    expect(s.power).toEqual({ blown: false, resetTicks: 0 });
    expect(powerLoad(s, POWER_LEVEL)).toBe(0);
  });

  it('counts only active stations: cooking food, working machines; not burnt food, idle or unlisted kinds', () => {
    let s = createGame('test-power', 1);
    s = withFood(s, { 'fryer-0': 'fries', 'grill-0': 'patty' });
    // A fryer cooking draws 2; the grill has no draw entry.
    expect(powerLoad(s, POWER_LEVEL)).toBe(2);
    s.stations['fryer-0']!.thing = { kind: 'ingredient', item: { ...raw('fries'), cook: 'burnt' } };
    expect(powerLoad(s, POWER_LEVEL)).toBe(0);
    // A blender with a full recipe loaded and nothing out draws; with its output waiting it does not.
    s.stations['blender-0']!.inputs = [raw('iceCream'), raw('strawberry')];
    expect(powerLoad(s, POWER_LEVEL)).toBe(2);
    s.stations['blender-0']!.thing = { kind: 'ingredient', item: raw('strawberryShake') };
    expect(powerLoad(s, POWER_LEVEL)).toBe(0);
  });

  it('the meter warns before the limit and reports a blown fuse', () => {
    let s = createGame('test-power', 1);
    s = withFood(s, { 'fryer-0': 'fries' });
    expect(powerMeter(s, POWER_LEVEL)).toEqual({ load: 2, capacity: 4, blown: false, warning: false });
    s = withFood(s, { 'fryer-1': 'fries' });
    expect(powerMeter(s, POWER_LEVEL)).toMatchObject({ load: 4, warning: true, blown: false });
    expect(powerMeter(createGame('1', 1), POWER_LEVEL)).not.toBeNull();
  });
});

describe('blowing and resetting the fuse', () => {
  it('blows the tick the load goes over capacity, once', () => {
    let s = withFood(createGame('test-power', 1), { 'fryer-0': 'fries', 'fryer-1': 'fries' });
    let r = idle(s, 1);
    expect(r.state.power?.blown).toBe(false);
    s = withFood(r.state, { 'oven-0': 'margheritaPizza' });
    r = idle(s, 5);
    expect(r.state.power?.blown).toBe(true);
    const blown = ofType(r.events, 'powerBlown');
    expect(blown).toHaveLength(1);
    expect(blown[0]).toMatchObject({ load: 7, capacity: 4 });
  });

  it('a brown-out pauses the clock: nothing cooks, burns or disappears, and progress resumes where it stopped', () => {
    let s = withFood(createGame('test-power', 1), { 'fryer-0': 'fries', 'fryer-1': 'fries', 'oven-0': 'margheritaPizza' });
    s = idle(s, 1).state;
    expect(s.power?.blown).toBe(true);
    const frozen = JSON.parse(JSON.stringify(s.stations)) as GameState['stations'];
    // Far longer than any burn window: with power cut the food must stay exactly as it was.
    const r = idle(s, 40 * TICKS_PER_SEC);
    expect(r.state.stations).toEqual(frozen);
    expect(r.events.filter((e) => e.type === 'burnt' || e.type === 'cooked')).toEqual([]);
    expect(r.state.stats.trashed).toBe(0);
  });

  it('machines that do not draw power keep working during a brown-out', () => {
    let s = withFood(createGame('test-power', 1), { 'fryer-0': 'fries', 'fryer-1': 'fries', 'oven-0': 'margheritaPizza', 'grill-0': 'patty' });
    s = idle(s, 1).state;
    expect(s.power?.blown).toBe(true);
    const r = idle(s, 6 * TICKS_PER_SEC);
    expect(ofType(r.events, 'cooked').map((e) => e.stationId)).toEqual(['grill-0']);
  });

  it('a chef resets the fuse by staying at the box for resetSec; walking away pauses it', () => {
    let s = withFood(createGame('test-power', 1), { 'fryer-0': 'fries', 'fryer-1': 'fries', 'oven-0': 'margheritaPizza' });
    s = idle(s, 1).state;
    // Take the pizza off the heat first so the reset sticks (the overload is gone).
    s.stations['oven-0']!.thing = null;
    const need = Math.round(1.5 * TICKS_PER_SEC);
    // Tap the box and let the chef walk there, then stop short of the end.
    s = step(s, [{ type: 'tapStation', chef: 0, stationId: 'fuse' }]).state;
    for (let i = 0; i < 400 && s.power!.resetTicks < 5; i++) s = step(s, []).state;
    expect(s.power?.blown).toBe(true);
    expect(s.power!.resetTicks).toBeGreaterThan(0);
    // Clear the queue (walk away): progress stays put.
    s = step(s, [{ type: 'clearQueue', chef: 0 }]).state;
    const kept = s.power!.resetTicks;
    s = idle(s, 40).state;
    expect(s.power!.resetTicks).toBe(kept);
    expect(s.power!.blown).toBe(true);
    // Go back and finish: reset takes `need` ticks in total.
    const done = doTaps(s, ['fuse']);
    expect(done.state.power?.blown).toBe(false);
    expect(ofType(done.events, 'powerReset')).toHaveLength(1);
    expect(kept).toBeLessThan(need);
    // Stations run again: the fries start cooking once more.
    const after = idle(done.state, 8 * TICKS_PER_SEC);
    expect(ofType(after.events, 'cooked').map((e) => e.stationId).sort()).toEqual(['fryer-0', 'fryer-1']);
  });

  it('resetting while still overloaded blows the fuse again at once', () => {
    let s = withFood(createGame('test-power', 1), { 'fryer-0': 'fries', 'fryer-1': 'fries', 'oven-0': 'margheritaPizza' });
    s = idle(s, 1).state;
    const r = doTaps(s, ['fuse']);
    expect(ofType(r.events, 'powerReset')).toHaveLength(1);
    expect(ofType(r.events, 'powerBlown').length).toBeGreaterThanOrEqual(1);
    expect(r.state.power?.blown).toBe(true);
  });

  it('tapping the fuse box while the fuse is fine does nothing', () => {
    const s = createGame('test-power', 1);
    const r = doTaps(s, ['fuse']);
    expect(r.events.filter((e) => e.type.startsWith('power'))).toEqual([]);
    expect(r.state.power?.blown).toBe(false);
  });

  it('a chef can still pull food off a stopped station to ease the load', () => {
    let s = withFood(createGame('test-power', 1), { 'fryer-0': 'fries', 'fryer-1': 'fries', 'oven-0': 'margheritaPizza' });
    s = idle(s, 1).state;
    const r = doTaps(s, ['oven-0']);
    expect(r.state.chefs[0]!.held?.kind).toBe('ingredient');
    expect(r.state.stations['oven-0']!.thing).toBeNull();
  });

  it('a capacity of Infinity never blows (the hook for a future Chill mode)', () => {
    const s = withFood(createGame('test-power-chill', 1), { 'fryer-0': 'fries', 'fryer-1': 'fries', 'oven-0': 'margheritaPizza' });
    const r = idle(s, 10 * TICKS_PER_SEC);
    expect(r.state.power?.blown).toBe(false);
    expect(ofType(r.events, 'powerBlown')).toEqual([]);
    expect(ofType(r.events, 'cooked').length).toBeGreaterThan(0);
  });
});

describe('determinism and untouched levels', () => {
  it('the same seed and commands replay to the same state and events', () => {
    const play = (): { state: GameState; events: GameEvent[] } => {
      let s = withFood(createGame('test-power', 7), { 'fryer-0': 'fries', 'fryer-1': 'fries', 'oven-0': 'margheritaPizza' });
      const events: GameEvent[] = [];
      for (let i = 0; i < 600; i++) {
        const r = step(s, i === 20 ? [{ type: 'tapStation', chef: 0, stationId: 'fuse' }] : []);
        s = r.state;
        events.push(...r.events);
      }
      return { state: s, events };
    };
    expect(play()).toEqual(play());
  });

  it('levels without a power block carry no power state and emit no power events', () => {
    for (const level of LEVEL_LIST.filter((l) => !l.power)) {
      const s = createGame(level.id, 1);
      expect(Object.hasOwn(s, 'power'), level.id).toBe(false);
      const r = idle(s, 5 * TICKS_PER_SEC);
      expect(r.events.filter((e) => e.type.startsWith('power'))).toEqual([]);
      expect(Object.hasOwn(r.state, 'power'), level.id).toBe(false);
    }
  });
});

describe('level 15 power budget', () => {
  it('lets two ovens run together but not an oven, a fryer and a blender', () => {
    const level = LEVEL_LIST.find((l) => l.id === '15')!;
    const p = level.power!;
    expect(p.capacity).toBeGreaterThanOrEqual(2 * p.draws.oven!);
    expect(p.draws.oven! + p.draws.fryer! + p.draws.blender!).toBeGreaterThan(p.capacity);
    expect(level.twists).toContain('power');
  });
});
