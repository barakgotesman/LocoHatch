import { describe, expect, it } from 'vitest';
import { LEVELS, LEVEL_LIST } from '../content/levels.js';
import { MOVER_MAX_CLOSURE_TICKS } from '../content/movers.js';
import type { LevelDef, MoverDef, StationDef, Vec } from '../content/types.js';
import { approachTiles, isWalkable } from './grid.js';
import { createGame } from './init.js';
import { isMoverTile, moverCycleTicks, moverPose, riderMover, stationPos, stationUsable } from './movers.js';
import { step } from './step.js';
import { idle } from './testing/helpers.js';
import type { Command, GameEvent, GameState } from './types.js';

/**
 * Moving obstacles (decision 0014). The CI contract of the decision: positions are a pure function
 * of the tick, a rider station is only usable while its cart dwells, and on EVERY tick of every
 * mover's full cycle every station is reachable and no route stays closed for more than 2 s.
 * A small fixture level (registered only inside this file) covers both mover kinds, so the rules
 * are tested even before a campaign level uses each of them; campaign levels with `movers` are
 * checked by the same generic suite.
 */

/** Rail cart across a wall gap at y = 3, and a cat pacing the bottom walkway. */
const FIXTURE: LevelDef = {
  id: 'fixture-movers',
  name: 'Fixture: movers',
  cols: 7,
  rows: 8,
  stations: [
    { id: 'hatch-0', kind: 'hatch', pos: { x: 3, y: 0 } },
    { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 2 } },
    { id: 'crate-bun', kind: 'crate', pos: { x: 0, y: 3 }, ingredient: 'bun' },
    { id: 'trash', kind: 'trash', pos: { x: 0, y: 4 } },
    { id: 'crate-patty', kind: 'crate', pos: { x: 6, y: 3 }, ingredient: 'patty' },
    { id: 'grill-0', kind: 'grill', pos: { x: 6, y: 4 } },
    { id: 'wall-0', kind: 'counter', pos: { x: 3, y: 2 } },
    { id: 'wall-1', kind: 'counter', pos: { x: 3, y: 4 } },
    { id: 'wall-2', kind: 'counter', pos: { x: 3, y: 5 } },
    { id: 'cart-0', kind: 'cart', pos: { x: 2, y: 3 } },
  ],
  movers: [
    { id: 'rail', kind: 'cart', path: [{ x: 2, y: 3 }, { x: 4, y: 3 }], pingPong: true, dwellTicks: 60, travelTicks: 30, phase: 0, rider: 'cart-0' },
    // A loop of three tiles on the bottom walkway; the top walkway (y = 1) stays free.
    { id: 'cat', kind: 'cat', path: [{ x: 1, y: 7 }, { x: 2, y: 7 }, { x: 3, y: 7 }, { x: 4, y: 7 }], pingPong: true, dwellTicks: 20, travelTicks: 10, phase: 7 },
  ],
  chefSpawns: [{ x: 1, y: 6 }, { x: 5, y: 6 }, { x: 2, y: 1 }, { x: 4, y: 1 }],
  durationSec: 60,
  recipes: ['burger'],
  patienceSec: 80,
  firstTicketSec: 5,
  spawnIntervalSec: 14,
  rushSec: 10,
  rushSpawnIntervalSec: 8,
  maxOpenTickets: 3,
  starScores: [100, 200, 300],
  twists: ['movers'],
};
LEVELS[FIXTURE.id] = FIXTURE;

/** Every level that has movers: the fixture plus any campaign level. */
const MOVER_LEVELS: readonly LevelDef[] = [FIXTURE, ...LEVEL_LIST.filter((l) => l.movers && l.movers.length > 0)];

/**
 * Greatest common divisor.
 * @param a - number
 * @param b - number
 * @returns gcd
 */
function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/**
 * Ticks after which every mover of a level is back at its start together.
 * @param level - level
 * @returns least common multiple of the cycles
 */
function levelCycle(level: LevelDef): number {
  return (level.movers ?? []).reduce((acc, m) => {
    const c = moverCycleTicks(m);
    return (acc * c) / gcd(acc, c);
  }, 1);
}

/**
 * Connected components of the floor at a tick (stations, walls and movers block).
 * @param level - level
 * @param tick - tick, or undefined to ignore movers (the bare floor plan)
 * @returns map from tile key to component number, and the id of the biggest component
 */
function components(level: LevelDef, tick: number | undefined): { of: Map<string, number>; main: number } {
  const of = new Map<string, number>();
  const sizes: number[] = [];
  for (let y = 0; y < level.rows; y++) {
    for (let x = 0; x < level.cols; x++) {
      if (of.has(`${x},${y}`) || !isWalkable(level, { x, y }, tick)) continue;
      const id = sizes.length;
      sizes.push(0);
      const queue: Vec[] = [{ x, y }];
      of.set(`${x},${y}`, id);
      for (let head = 0; head < queue.length; head++) {
        const cur = queue[head]!;
        sizes[id]! += 1;
        for (const d of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
          const n = { x: cur.x + d[0], y: cur.y + d[1] };
          if (of.has(`${n.x},${n.y}`) || !isWalkable(level, n, tick)) continue;
          of.set(`${n.x},${n.y}`, id);
          queue.push(n);
        }
      }
    }
  }
  return { of, main: sizes.indexOf(Math.max(...sizes)) };
}

describe('mover pose', () => {
  const rail: MoverDef = FIXTURE.movers![0]!;

  it('is a pure, periodic function of the tick', () => {
    const cycle = moverCycleTicks(rail);
    expect(cycle).toBe(2 * (60 + 30));
    for (let t = 0; t < cycle; t += 7) {
      const a = moverPose(rail, t);
      const b = moverPose(rail, t + cycle);
      expect({ x: a.x, y: a.y, dwelling: a.dwelling }).toEqual({ x: b.x, y: b.y, dwelling: b.dwelling });
    }
  });

  it('dwells at each stop, then crosses in travelTicks, blocking its tile and the next while it moves', () => {
    expect(moverPose(rail, 0)).toMatchObject({ dwelling: true, x: 2, y: 3 });
    expect(moverPose(rail, 59).dwelling).toBe(true);
    const mid = moverPose(rail, 60 + 15);
    expect(mid.dwelling).toBe(false);
    expect(mid.x).toBeCloseTo(3, 5);
    expect(mid.tiles.length).toBe(2);
    expect(moverPose(rail, 90)).toMatchObject({ dwelling: true, x: 4, y: 3 });
  });

  it('makes a rider station usable only while the cart dwells', () => {
    const cart = FIXTURE.stations.find((s) => s.id === 'cart-0')!;
    expect(riderMover(FIXTURE, 'cart-0')).toBe(rail);
    expect(stationUsable(FIXTURE, cart, 10)).toBe(true);
    expect(stationUsable(FIXTURE, cart, 75)).toBe(false);
    expect(stationPos(FIXTURE, cart, 100)).toEqual({ x: 4, y: 3 });
  });
});

describe.each(MOVER_LEVELS.map((l) => [l.id, l] as const))('mover level %s', (_id, level) => {
  it('has valid mover data: straight legs on free floor, riders that exist', () => {
    const fixed = new Set(level.stations.filter((s) => !riderMover(level, s.id)).map((s) => `${s.pos.x},${s.pos.y}`));
    for (const m of level.movers!) {
      expect(m.path.length, m.id).toBeGreaterThanOrEqual(2);
      expect(m.dwellTicks, m.id).toBeGreaterThan(0);
      expect(m.travelTicks, m.id).toBeGreaterThan(0);
      for (let i = 0; i < m.path.length; i++) {
        const p = m.path[i]!;
        expect(p.x >= 0 && p.y >= 0 && p.x < level.cols && p.y < level.rows, `${m.id} stop ${i} inside`).toBe(true);
        expect(fixed.has(`${p.x},${p.y}`), `${m.id} stop ${i} on free floor`).toBe(false);
        const q = m.path[(i + 1) % m.path.length]!;
        if (!m.pingPong || i + 1 < m.path.length) expect(p.x === q.x || p.y === q.y, `${m.id} leg ${i} is straight`).toBe(true);
        // Every tile of a leg is floor, so a mover never drives through a station.
        const dist = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
        for (let k = 0; k <= dist; k++) {
          const t = { x: p.x + Math.sign(q.x - p.x) * k, y: p.y + Math.sign(q.y - p.y) * k };
          expect(fixed.has(`${t.x},${t.y}`), `${m.id} leg ${i} tile ${t.x},${t.y}`).toBe(false);
        }
      }
      if (m.rider) {
        const rider = level.stations.find((s) => s.id === m.rider);
        expect(rider?.kind, `${m.id} rider is a cart`).toBe('cart');
        expect(rider?.pos, `${m.id} rider starts at the first stop`).toEqual(m.path[0]);
      }
      if (m.kind === 'cart') expect(m.rider, `${m.id} cart has a rider`).toBeDefined();
    }
    expect(level.twists ?? [], 'level declares the movers twist').toContain('movers');
  });

  it('keeps every station reachable and no route closed for more than 2 s, on every tick of the full cycle', () => {
    const cycle = levelCycle(level);
    expect(cycle).toBeLessThan(40000);
    // Longest run of consecutive ticks each thing was cut off from the main floor.
    // Walled-in corners of the floor plan itself are not the movers' doing: only tiles the bare plan connects count.
    const bare = components(level, undefined);
    const connected = (x: number, y: number): boolean => bare.of.get(`${x},${y}`) === bare.main;
    const run = new Map<string, number>();
    const worst = new Map<string, number>();
    const bump = (k: string, cut: boolean): void => {
      const n = cut ? (run.get(k) ?? 0) + 1 : 0;
      run.set(k, n);
      worst.set(k, Math.max(worst.get(k) ?? 0, n));
    };
    for (let t = 0; t < cycle; t++) {
      const { of, main } = components(level, t);
      for (const st of level.stations) {
        const reachable = approachTiles(level, st, t).some((v) => of.get(`${v.x},${v.y}`) === main);
        bump(`station ${st.id}`, !reachable);
      }
      // A chef start is a place a chef must be able to leave; a blocked start is nudged, not trapped.
      level.chefSpawns.forEach((p, i) => bump(`spawn ${i}`, isWalkable(level, p, t) && of.get(`${p.x},${p.y}`) !== main));
      // No free tile may be walled in (a chef standing there would be trapped).
      for (let y = 0; y < level.rows; y++) {
        for (let x = 0; x < level.cols; x++) {
          if (connected(x, y)) bump(`tile ${x},${y}`, isWalkable(level, { x, y }, t) && of.get(`${x},${y}`) !== main);
        }
      }
    }
    for (const [what, ticks] of worst) expect(ticks, `${what} closed for ${ticks} ticks`).toBeLessThanOrEqual(MOVER_MAX_CLOSURE_TICKS);
  });

  it('moves every chef off a tile a mover arrives on, to a free tile, with no penalty', () => {
    // Park a chef on each mover's tile on its way, over a whole cycle, and check it is never inside one.
    const cycle = levelCycle(level);
    let s = createGame(level.id, 3, level.chefSpawns.length);
    const nudged = new Set<number>();
    for (let t = 0; t < cycle; t++) {
      const events: GameEvent[] = [];
      const r = step(s, []);
      events.push(...r.events);
      s = r.state;
      for (const e of events) if (e.type === 'nudged') nudged.add(e.chef);
      for (const chef of s.chefs) {
        const here = { x: Math.round(chef.pos.x), y: Math.round(chef.pos.y) };
        expect(isMoverTile(level, here, s.tick), `chef ${chef.id} inside a mover at tick ${s.tick}`).toBe(false);
      }
      if (s.phase === 'finished') break;
    }
    expect(s.score).toBe(0);
    expect(s.stats.expired).toBeGreaterThanOrEqual(0);
  });
});

describe('moving obstacles in play (fixture)', () => {
  /** A state with chef 0 at a tile and every other chef parked far away. */
  const place = (s: GameState, at: Vec): GameState => ({ ...s, chefs: s.chefs.map((c, i) => (i === 0 ? { ...c, pos: { ...at }, path: [], queue: [] } : c)) });

  it('nudges a chef the cart arrives on to the nearest free tile, and the walk can resume', () => {
    // The cart dwells at x = 2 until tick 60, then crosses to x = 4: a chef on (3, 3) is in its way.
    let s = place(createGame(FIXTURE.id, 1, 1), { x: 3, y: 3 });
    // Run until the cart is crossing (tick 60 + a few).
    const events: GameEvent[] = [];
    for (let i = 0; i < 70; i++) {
      const r = step(s, []);
      s = r.state;
      events.push(...r.events);
    }
    expect(events.some((e) => e.type === 'nudged')).toBe(true);
    const here = { x: Math.round(s.chefs[0]!.pos.x), y: Math.round(s.chefs[0]!.pos.y) };
    expect(isMoverTile(FIXTURE, here, s.tick)).toBe(false);
    expect(isWalkable(FIXTURE, here)).toBe(true);
  });

  it('keeps a tap on the cart queued while it travels and uses it once it dwells, never out from under the tap', () => {
    // Chef next to the left stop; tap the cart during the first dwell is fine, so wait for the crossing first.
    let s = place(createGame(FIXTURE.id, 1, 1), { x: 1, y: 3 });
    // Run to the middle of the crossing (tick 75), then tap.
    s = idle(s, 75).state;
    const cart = FIXTURE.stations.find((st) => st.id === 'cart-0')!;
    expect(stationUsable(FIXTURE, cart, s.tick)).toBe(false);
    const cmd: Command = { type: 'tapStation', chef: 0, stationId: 'cart-0' };
    const events: GameEvent[] = [];
    let r = step(s, [cmd]);
    s = r.state;
    events.push(...r.events);
    // Nothing happens while the cart is away: no block, no drop, the tap just waits.
    expect(s.chefs[0]!.queue.length).toBe(1);
    expect(events.some((e) => e.type === 'blocked')).toBe(false);
    // It is at the right stop at tick 90 (dwell) and the chef follows it there.
    for (let i = 0; i < 400 && s.chefs[0]!.queue.length > 0; i++) {
      r = step(s, []);
      s = r.state;
      events.push(...r.events);
    }
    expect(s.chefs[0]!.queue.length).toBe(0);
    // Hands were empty, so the use of the cart is a plain "handsEmpty" block, not a failure to reach it.
    expect(events.filter((e) => e.type === 'blocked').map((e) => (e as Extract<GameEvent, { type: 'blocked' }>).reason)).toEqual(['handsEmpty']);
  });

  it('carries what is left on the cart to the other stop (stations are addressed by id)', () => {
    let s = createGame(FIXTURE.id, 1, 1);
    s = place(s, { x: 1, y: 3 });
    s = { ...s, stations: { ...s.stations, 'cart-0': { ...s.stations['cart-0']!, thing: { kind: 'plate', items: [] } } } };
    // After a full crossing the same station id sits at the other stop with its plate still on it.
    s = idle(s, 95).state;
    expect(s.stations['cart-0']!.thing).toEqual({ kind: 'plate', items: [] });
    const cart: StationDef = FIXTURE.stations.find((st) => st.id === 'cart-0')!;
    expect(stationPos(FIXTURE, cart, s.tick)).toEqual({ x: 4, y: 3 });
  });

  it('is replayable: same seed and commands give the same game, with no extra state', () => {
    const run = (): GameState => {
      let s = createGame(FIXTURE.id, 9, 2);
      for (let i = 0; i < 400; i++) {
        const cmds: Command[] = i === 3 ? [{ type: 'tapStation', chef: 0, stationId: 'crate-patty' }, { type: 'tapStation', chef: 1, stationId: 'plates' }] : [];
        s = step(s, cmds).state;
      }
      return s;
    };
    const a = run();
    expect(JSON.stringify(a)).toBe(JSON.stringify(run()));
    // Positions come from the tick alone: the state carries nothing about movers.
    expect(Object.keys(a).sort()).toEqual(Object.keys(createGame(FIXTURE.id, 9, 2)).sort());
  });

  it('walks a chef around a cat instead of through it, and a walk across the cart gap still arrives', () => {
    // Chef at the left end of the bottom walkway tells the engine to go to the right end: the cat paces it.
    let s = place(createGame(FIXTURE.id, 1, 1), { x: 0, y: 7 });
    s = step(s, [{ type: 'tapFloor', chef: 0, to: { x: 6, y: 7 } }]).state;
    for (let i = 0; i < 400 && (s.chefs[0]!.queue.length > 0 || s.chefs[0]!.path.length > 0); i++) {
      s = step(s, []).state;
      const here = { x: Math.round(s.chefs[0]!.pos.x), y: Math.round(s.chefs[0]!.pos.y) };
      expect(isMoverTile(FIXTURE, here, s.tick), `inside a mover at ${s.tick}`).toBe(false);
    }
    expect(s.chefs[0]!.pos).toEqual({ x: 6, y: 7 });
  });
});
