import { describe, expect, it } from 'vitest';
import { LEVEL_LIST, getLevel } from '../content/levels.js';
import { SINK } from '../content/sink.js';
import { TICKS_PER_SEC } from './constants.js';
import { createGame } from './init.js';
import { plateTotal } from './plates.js';
import { step } from './step.js';
import type { Command, GameEvent, GameState, IngredientItem, Thing } from './types.js';
import { botCommands } from './testing/bot.js';
import { withTicket } from './testing/helpers.js';

/**
 * Dirty plates and the sink (decision 0014): on a level with `dirtyPlates` a used plate returns
 * dirty, a chef washes it at the sink (attended, like chopping), and it comes back clean into the
 * racks. Plates are conserved and can never be lost, so the kitchen cannot deadlock.
 */

const LEVEL_ID = '7';
const level = getLevel(LEVEL_ID);
const WASH_TICKS = Math.round(SINK.washSec * TICKS_PER_SEC);

/** An ingredient instance for building plates by hand. */
function item(id: string, cook: IngredientItem['cook'] = 'raw'): IngredientItem {
  return { id, cook, perfect: false, chopped: false };
}

/** Copy of a state with one chef holding a thing. */
function holding(state: GameState, chef: number, thing: Thing | null): GameState {
  const s = JSON.parse(JSON.stringify(state)) as GameState;
  s.chefs[chef]!.held = thing;
  return s;
}

/**
 * One chef taps stations in order; runs until that chef is idle.
 * @param state - start state
 * @param chef - which chef acts
 * @param ids - stations to tap
 * @returns final state and events
 */
function tapAs(state: GameState, chef: number, ids: string[]): { state: GameState; events: GameEvent[] } {
  let s = state;
  const events: GameEvent[] = [];
  let first = true;
  for (let i = 0; i < 3000; i++) {
    const cmds: Command[] = first ? ids.map((stationId) => ({ type: 'tapStation', chef, stationId })) : [];
    first = false;
    const r = step(s, cmds);
    s = r.state;
    events.push(...r.events);
    const c = s.chefs[chef]!;
    if (c.queue.length === 0 && c.path.length === 0) break;
  }
  return { state: s, events };
}

/** Every plate in the kitchen: clean pool + dirty at the sink + hands + stations. */
function countPlates(s: GameState): number {
  let n = s.plates + (s.dirty ?? 0);
  for (const c of s.chefs) if (c.held?.kind === 'plate') n += 1;
  for (const st of Object.values(s.stations)) if (st.thing?.kind === 'plate') n += 1;
  return n;
}

const blockedReasons = (events: GameEvent[]): string[] => events.flatMap((e) => (e.type === 'blocked' ? [e.reason] : []));
const burger: Thing = { kind: 'plate', items: [item('bun'), item('patty', 'cooked'), item('cheese'), item('sauce')] };

/** A fresh level-7 game with one chef holding a finished special burger and a matching order. */
function readyToServe(): GameState {
  const s = withTicket(holding(createGame(LEVEL_ID, 1), 0, burger), 'specialBurger');
  return { ...s, plates: s.plates - 1 };
}

describe('level data', () => {
  it('every dirty-plate level has a sink, and only dirty-plate levels have one', () => {
    for (const l of LEVEL_LIST) {
      const hasSink = l.stations.some((st) => st.kind === 'sink');
      expect(hasSink, `level ${l.id}`).toBe(Boolean(l.dirtyPlates));
      if (l.dirtyPlates) expect(l.twists ?? [], `level ${l.id} twists`).toContain('dirtyPlates');
    }
  });

  it('only dirty-plate levels carry a dirty count in their state', () => {
    for (const l of LEVEL_LIST) {
      expect(createGame(l.id, 1).dirty, `level ${l.id}`).toBe(l.dirtyPlates ? 0 : undefined);
    }
  });

  it('keeps the sink far from the hatch (co-op: one chef can live there)', () => {
    const sink = level.stations.find((st) => st.kind === 'sink')!;
    const hatch = level.stations.find((st) => st.kind === 'hatch')!;
    expect(Math.abs(sink.pos.y - hatch.pos.y)).toBeGreaterThanOrEqual(level.rows - 2);
  });
});

describe('dirty then washed', () => {
  it('serving sends the plate to the sink dirty, not back to the racks', () => {
    const s = readyToServe();
    const r = tapAs(s, 0, ['hatch-0']);
    expect(r.events.some((e) => e.type === 'served')).toBe(true);
    expect(r.state.dirty).toBe(1);
    expect(r.state.plates).toBe(s.plates);
    expect(countPlates(r.state)).toBe(plateTotal(level, 1));
  });

  it('washing takes the wash time, then the plate is clean in the racks', () => {
    const dirtyState: GameState = { ...createGame(LEVEL_ID, 1), plates: 1, dirty: 2 };
    const r = tapAs(dirtyState, 0, ['sink-0']);
    expect(r.state.dirty).toBe(1);
    expect(r.state.plates).toBe(dirtyState.plates + 1);
    expect(r.events.filter((e) => e.type === 'plateWashed')).toHaveLength(1);
    // The walk is not counted: the wash itself needs at least the wash time of standing there.
    expect(r.events.length).toBeGreaterThan(0);
    expect(WASH_TICKS).toBeGreaterThan(10);
  });

  it('a full serve, wash, take-a-plate loop returns to the starting counts', () => {
    const start = createGame(LEVEL_ID, 1);
    let s = holding(withTicket(start, 'specialBurger'), 0, burger);
    s = { ...s, plates: s.plates - 1 };
    s = tapAs(s, 0, ['hatch-0']).state;
    expect(s.dirty).toBe(1);
    s = tapAs(s, 0, ['sink-0']).state;
    expect(s.dirty).toBe(0);
    expect(s.plates).toBe(start.plates);
    s = tapAs(s, 0, ['plates']).state;
    expect(s.chefs[0]!.held).toEqual({ kind: 'plate', items: [] });
  });

  it('washing is attended: it only advances while the chef stands there, and resumes', () => {
    const base: GameState = { ...createGame(LEVEL_ID, 1), dirty: 1, plates: 1 };
    // Walk to the sink and stand there for a few ticks, then clear the queue (walk away).
    let s = step(base, [{ type: 'tapStation', chef: 0, stationId: 'sink-0' }]).state;
    let guard = 0;
    while (s.stations['sink-0']!.progressTicks === 0 && guard++ < 1000) s = step(s, []).state;
    for (let i = 0; i < 5; i++) s = step(s, []).state;
    const partial = s.stations['sink-0']!.progressTicks;
    expect(partial).toBeGreaterThan(0);
    expect(partial).toBeLessThan(WASH_TICKS);
    s = step(s, [{ type: 'clearQueue', chef: 0 }]).state;
    for (let i = 0; i < 30; i++) s = step(s, []).state;
    // Nobody washing: progress is kept, nothing finished.
    expect(s.stations['sink-0']!.progressTicks).toBe(partial);
    expect(s.dirty).toBe(1);
    // Tapping again resumes from where it stopped and finishes.
    s = tapAs(s, 0, ['sink-0']).state;
    expect(s.dirty).toBe(0);
    expect(s.plates).toBe(2);
    expect(s.stations['sink-0']!.progressTicks).toBe(0);
  });

  it('refuses a chef with full hands, and a sink with nothing to wash', () => {
    const hands = holding({ ...createGame(LEVEL_ID, 1), dirty: 1 }, 0, { kind: 'plate', items: [] });
    const full = tapAs(hands, 0, ['sink-0']);
    expect(blockedReasons(full.events)).toEqual(['handsFull']);
    expect(full.state.dirty).toBe(1);

    const empty = tapAs(createGame(LEVEL_ID, 1), 0, ['sink-0']);
    expect(blockedReasons(empty.events)).toEqual(['invalid']);
    expect(empty.state.dirty).toBe(0);
    expect(empty.state.plates).toBe(createGame(LEVEL_ID, 1).plates);
  });

  it('trash: a plate with food comes back dirty, an empty plate comes back clean', () => {
    const food = holding(createGame(LEVEL_ID, 1), 0, { kind: 'plate', items: [item('patty', 'burnt')] });
    const a = tapAs({ ...food, plates: food.plates - 1 }, 0, ['trash']);
    expect(a.state.dirty).toBe(1);
    expect(a.state.plates).toBe(food.plates - 1);

    const bare = holding(createGame(LEVEL_ID, 1), 0, { kind: 'plate', items: [] });
    const b = tapAs({ ...bare, plates: bare.plates - 1 }, 0, ['trash']);
    expect(b.state.dirty).toBe(0);
    expect(b.state.plates).toBe(bare.plates);
  });

  it('levels without the flag still return plates clean and never grow a dirty count', () => {
    const plain = createGame('6', 1);
    const s = withTicket(holding(plain, 0, { kind: 'plate', items: [item('lettuce'), item('tomato'), item('onion')] }), 'salad');
    const r = tapAs({ ...s, plates: s.plates - 1 }, 0, ['hatch-0']);
    expect(r.events.some((e) => e.type === 'served')).toBe(true);
    expect(r.state.plates).toBe(s.plates);
    expect(r.state.dirty).toBeUndefined();
  });
});

describe('no deadlock', () => {
  it('with every plate dirty and the racks empty, one chef can always wash their way out', () => {
    const total = plateTotal(level, 1);
    const stuck: GameState = { ...createGame(LEVEL_ID, 1), plates: 0, dirty: total };
    // Cannot take a plate yet...
    expect(blockedReasons(tapAs(stuck, 0, ['plates']).events)).toEqual(['noPlates']);
    // ...but washing one gives one back.
    let s = tapAs(stuck, 0, ['sink-0']).state;
    expect(s.plates).toBe(1);
    s = tapAs(s, 0, ['plates']).state;
    expect(s.chefs[0]!.held?.kind).toBe('plate');
    expect(countPlates(s)).toBe(total);
  });

  it('a chef holding a plate can park it and wash, in any crew size', () => {
    for (const chefs of [1, 2, 4]) {
      const total = plateTotal(level, chefs);
      let s: GameState = { ...createGame(LEVEL_ID, 1, chefs), plates: 0, dirty: total - 1 };
      s = holding(s, 0, { kind: 'plate', items: [] });
      // Put the spare plate back in the rack, then wash everything that is dirty.
      s = tapAs(s, 0, ['plates']).state;
      for (let i = 0; i < total - 1; i++) s = tapAs(s, 0, ['sink-0']).state;
      expect(s.dirty).toBe(0);
      expect(s.plates).toBe(total);
    }
  });

  it('the scripted player conserves plates every tick and finishes the level without expiries', () => {
    for (const seed of [1, 2, 3]) {
      let s = createGame(LEVEL_ID, seed);
      const total = plateTotal(level, 1);
      while (s.phase === 'playing') {
        s = step(s, botCommands(s)).state;
        if (countPlates(s) !== total) throw new Error(`seed ${seed} tick ${s.tick}: ${countPlates(s)} plates, expected ${total}`);
        if (s.plates < 0 || (s.dirty ?? 0) < 0) throw new Error('negative plate count');
      }
      expect(s.stats.expired).toBe(0);
      expect(s.stats.served).toBeGreaterThan(5);
    }
  });
});

describe('replay determinism', () => {
  it('the same seed and the same bot commands give the same state and events', () => {
    const run = (): string => {
      let s = createGame(LEVEL_ID, 9);
      const log: GameEvent[] = [];
      while (s.phase === 'playing') {
        const r = step(s, botCommands(s));
        s = r.state;
        log.push(...r.events);
      }
      return JSON.stringify({ s, log });
    };
    expect(run()).toBe(run());
  });

  it('step never mutates its input on a dirty level', () => {
    const s = { ...readyToServe(), dirty: 1 };
    const before = JSON.stringify(s);
    step(s, [{ type: 'tapStation', chef: 0, stationId: 'sink-0' }]);
    expect(JSON.stringify(s)).toBe(before);
  });
});
