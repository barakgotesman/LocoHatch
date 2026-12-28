import { describe, expect, it } from 'vitest';
import { LEVEL_LIST } from '../content/levels.js';
import type { LevelDef, StationDef } from '../content/types.js';
import { createGame } from './init.js';
import { defaultPlateSupply, plateTotal } from './plates.js';
import { step } from './step.js';
import type { Command, GameEvent, GameState, IngredientItem, Thing } from './types.js';
import { registerTestLevel, withTicket } from './testing/helpers.js';

/**
 * The plate limit (decision 0011): a shared pool, plates return on serve/trash, an empty plate
 * can be put back. Rules run on a tiny hand-built kitchen; the conservation fuzz also runs on
 * every campaign level.
 */

const stations: StationDef[] = [
  { id: 'hatch-0', kind: 'hatch', pos: { x: 2, y: 0 } },
  { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 2 } },
  { id: 'plates-2', kind: 'plateRack', pos: { x: 0, y: 3 } },
  { id: 'crate-bun', kind: 'crate', pos: { x: 1, y: 4 }, ingredient: 'bun' },
  { id: 'trash', kind: 'trash', pos: { x: 6, y: 2 } },
  ...[0, 1, 2, 3, 4, 5].map((i): StationDef => ({ id: `counter-${i}`, kind: 'counter', pos: { x: 1 + i, y: 1 } })),
];

const LEVEL: LevelDef = registerTestLevel({
  id: 'test-plates',
  name: 'Test plates',
  cols: 8,
  rows: 6,
  stations,
  chefSpawns: [
    { x: 3, y: 3 },
    { x: 4, y: 3 },
    { x: 5, y: 3 },
    { x: 2, y: 3 },
  ],
  durationSec: 900,
  recipes: ['burger'],
  patienceSec: 900,
  firstTicketSec: 900,
  spawnIntervalSec: 900,
  rushSec: 0,
  rushSpawnIntervalSec: 900,
  maxOpenTickets: 2,
  // 1 chef: 2 plates, 2 chefs: 3, 4 chefs: 5.
  plates: { base: 1, perChef: 1 },
  starScores: [1, 2, 3],
});

/** An ingredient instance for building plates by hand. */
function item(id: string, cook: IngredientItem['cook'] = 'raw'): IngredientItem {
  return { id, cook, perfect: false, chopped: false };
}

/** A fresh game on the test kitchen. */
function fresh(chefs = 1): GameState {
  return createGame(LEVEL.id, 1, chefs);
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
  for (let i = 0; i < 2000; i++) {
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

describe('plateTotal', () => {
  it('scales with the crew and takes an upgrade bonus', () => {
    expect(plateTotal(LEVEL, 1)).toBe(2);
    expect(plateTotal(LEVEL, 2)).toBe(3);
    expect(plateTotal(LEVEL, 4)).toBe(5);
    expect(plateTotal(LEVEL, 1, 2)).toBe(4);
    expect(createGame(LEVEL.id, 1, 2, 3).plates).toBe(6);
  });

  it('defaults to open orders plus one per chef', () => {
    const bare: LevelDef = { ...LEVEL, plates: undefined };
    expect(defaultPlateSupply(bare)).toEqual({ base: 2, perChef: 1 });
    expect(plateTotal(bare, 2)).toBe(4);
  });

  it('is generous on every campaign level: open orders plus one for a solo chef', () => {
    for (const level of LEVEL_LIST) {
      // Dirty-plate levels are tighter on purpose: plates are a resource there (decision 0014).
      if (!level.dirtyPlates) expect(plateTotal(level, 1), `level ${level.id}`).toBeGreaterThanOrEqual(level.maxOpenTickets + 1);
      expect(plateTotal(level, 2), `level ${level.id}`).toBeGreaterThan(plateTotal(level, 1));
    }
  });
});

describe('plate rack', () => {
  it('takes a plate from the pool and takes an empty plate back', () => {
    const start = fresh();
    expect(start.plates).toBe(2);
    const took = tapAs(start, 0, ['plates']);
    expect(took.state.chefs[0]!.held).toEqual({ kind: 'plate', items: [] });
    expect(took.state.plates).toBe(1);
    const back = tapAs(took.state, 0, ['plates-2']);
    expect(back.state.chefs[0]!.held).toBeNull();
    expect(back.state.plates).toBe(2);
    expect(back.events.some((e) => e.type === 'plateReturned' && e.stationId === 'plates-2')).toBe(true);
    // The input state is never touched.
    expect(took.state.plates).toBe(1);
  });

  it('refuses a plate with food on it, and keeps it in hand', () => {
    const food: Thing = { kind: 'plate', items: [item('bun')] };
    const s = holding(fresh(), 0, food);
    const r = tapAs(s, 0, ['plates']);
    expect(blockedReasons(r.events)).toEqual(['plateUsed']);
    expect(r.state.chefs[0]!.held).toEqual(food);
    expect(r.state.plates).toBe(2);
  });

  it('still says hands full for an ingredient', () => {
    const s = holding(fresh(), 0, { kind: 'ingredient', item: item('bun') });
    const r = tapAs(s, 0, ['plates']);
    expect(blockedReasons(r.events)).toEqual(['handsFull']);
    expect(r.state.plates).toBe(2);
  });

  it('is blocked with noPlates when the pool is empty', () => {
    let s = fresh();
    // The queue holds three taps, so park the plates two at a time.
    s = tapAs(s, 0, ['plates', 'counter-0']).state;
    s = tapAs(s, 0, ['plates', 'counter-1']).state;
    expect(s.plates).toBe(0);
    const r = tapAs(s, 0, ['plates']);
    expect(blockedReasons(r.events)).toEqual(['noPlates']);
    expect(r.state.chefs[0]!.held).toBeNull();
    expect(r.state.plates).toBe(0);
    // A spare plate in hand can go back to the other rack, which frees one for the next chef.
    const lift = tapAs(r.state, 0, ['counter-0', 'plates-2', 'plates']);
    expect(lift.state.chefs[0]!.held).toEqual({ kind: 'plate', items: [] });
    expect(countPlates(lift.state)).toBe(2);
  });
});

describe.each([1, 2, 4])('plate cap with %i chefs', (chefs) => {
  it('never lets more plates into play than exist, and every plate can be put back', () => {
    const total = plateTotal(LEVEL, chefs);
    let s = fresh(chefs);
    // Chefs take turns fetching a plate and parking it on their own counter.
    for (let i = 0; i < total; i++) {
      s = tapAs(s, i % chefs, ['plates', `counter-${i}`]).state;
      expect(countPlates(s)).toBe(total);
    }
    expect(s.plates).toBe(0);
    const r = tapAs(s, 0, ['plates']);
    expect(blockedReasons(r.events)).toEqual(['noPlates']);
    expect(countPlates(r.state)).toBe(total);
    // Returning them all restores the pool.
    for (let i = 0; i < total; i++) s = tapAs(s, i % chefs, [`counter-${i}`, 'plates']).state;
    expect(s.plates).toBe(total);
  });
});

describe('plates come back', () => {
  const burger: Thing = { kind: 'plate', items: [item('bun'), item('patty', 'cooked')] };

  it('serving returns the plate', () => {
    const base = withTicket(holding(fresh(), 0, burger), 'burger');
    // Take one from the pool for real, so the count starts below the total.
    const s = { ...base, plates: base.plates - 1 };
    const r = tapAs(s, 0, ['hatch-0']);
    expect(r.events.some((e) => e.type === 'served')).toBe(true);
    expect(r.state.chefs[0]!.held).toBeNull();
    expect(r.state.plates).toBe(s.plates + 1);
  });

  it('a plate refused at the hatch stays in hand and the pool is untouched', () => {
    const s = withTicket(holding(fresh(), 0, { kind: 'plate', items: [item('bun')] }), 'burger');
    const r = tapAs(s, 0, ['hatch-0']);
    expect(r.events.some((e) => e.type === 'rejected')).toBe(true);
    expect(r.state.chefs[0]!.held?.kind).toBe('plate');
    expect(r.state.plates).toBe(s.plates);
  });

  it('trashing a plate with food returns the plate', () => {
    const s = holding(fresh(), 0, { kind: 'plate', items: [item('patty', 'burnt')] });
    const r = tapAs(s, 0, ['trash']);
    expect(r.events.some((e) => e.type === 'trashed' && e.burnt)).toBe(true);
    expect(r.state.plates).toBe(s.plates + 1);
    expect(r.state.stats.trashed).toBe(1);
  });

  it('trashing an empty plate returns it too', () => {
    const s = holding(fresh(), 0, { kind: 'plate', items: [] });
    const r = tapAs(s, 0, ['trash']);
    expect(r.state.plates).toBe(s.plates + 1);
  });

  it('trashing an ingredient does not make a plate appear', () => {
    const s = holding(fresh(), 0, { kind: 'ingredient', item: item('bun') });
    const r = tapAs(s, 0, ['trash']);
    expect(r.state.plates).toBe(s.plates);
  });

  it('passing a plate through a counter between chefs does not change the count', () => {
    let s = fresh(2);
    s = tapAs(s, 0, ['plates', 'counter-2']).state;
    const afterPlace = countPlates(s);
    const poolAfterPlace = s.plates;
    s = tapAs(s, 1, ['counter-2']).state;
    expect(s.chefs[1]!.held?.kind).toBe('plate');
    expect(s.plates).toBe(poolAfterPlace);
    expect(countPlates(s)).toBe(afterPlace);
    expect(s.chefStats[0]!.passed).toBe(1);
  });
});

/** Small seeded generator so the fuzz is reproducible without touching the engine's RNG. */
function lcg(seed: number): () => number {
  let x = seed >>> 0;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 2 ** 32;
  };
}

/**
 * A random but reproducible command for a tick.
 * @param rnd - generator
 * @param level - level
 * @param chefs - chefs in play
 * @returns commands for one tick
 */
function randomCommands(rnd: () => number, level: LevelDef, chefs: number): Command[] {
  if (rnd() < 0.5) return [];
  const chef = Math.floor(rnd() * chefs);
  // Plate-related stations are tapped far more often than chance, to hit the edges of the rule.
  const pool = level.stations.filter((d) => ['plateRack', 'counter', 'trash', 'hatch', 'crate', 'sauce'].includes(d.kind));
  const target = pool[Math.floor(rnd() * pool.length)]!;
  if (rnd() < 0.05) return [{ type: 'clearQueue', chef }];
  return [{ type: 'tapStation', chef, stationId: target.id }];
}

describe('conservation and replay', () => {
  const levels = [LEVEL, ...LEVEL_LIST];

  it('rack + plates held + plates on stations always equals the cap, and step never mutates its input', () => {
    for (const level of levels) {
      for (const chefs of [1, 2, 4]) {
        const rnd = lcg(level.id.length * 7919 + chefs);
        let s = createGame(level.id, 3, chefs);
        const total = plateTotal(level, s.chefs.length);
        for (let tick = 0; tick < 900 && s.phase === 'playing'; tick++) {
          const cmds = randomCommands(rnd, level, s.chefs.length);
          const before = JSON.stringify(s);
          const r = step(s, cmds);
          expect(JSON.stringify(s), 'input state was mutated').toBe(before);
          s = r.state;
          if (countPlates(s) !== total) throw new Error(`level ${level.id}, ${chefs} chefs, tick ${tick}: ${countPlates(s)} plates, expected ${total}`);
          if (s.plates < 0) throw new Error(`level ${level.id}: negative pool`);
        }
      }
    }
  }, 30_000); // replays every campaign level at 1, 2 and 4 chefs, so it grows with LEVEL_LIST

  it('conserves plates through serves and trash too (scripted loop on the test kitchen)', () => {
    let s = fresh(2);
    const total = plateTotal(LEVEL, 2);
    for (let round = 0; round < 6; round++) {
      s = tapAs(s, round % 2, ['plates']).state;
      s = holding(s, round % 2, { kind: 'plate', items: [item('bun'), item('patty', 'cooked')] });
      s = withTicket(s, 'burger');
      s = tapAs(s, round % 2, [round % 3 === 0 ? 'trash' : 'hatch-0']).state;
      expect(countPlates(s)).toBe(total);
    }
  });

  it('replays: same seed and same commands give the same state', () => {
    for (const level of LEVEL_LIST.slice(0, 3)) {
      const run = (): string => {
        const rnd = lcg(42);
        let s = createGame(level.id, 11, 2);
        for (let tick = 0; tick < 600; tick++) s = step(s, randomCommands(rnd, level, 2)).state;
        return JSON.stringify(s);
      };
      expect(run()).toBe(run());
    }
  });
});
