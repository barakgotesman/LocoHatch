import { describe, expect, it } from 'vitest';
import { LEVEL_1 } from '../content/levels.js';
import { TICKS_PER_SEC } from './constants.js';
import { findPath } from './grid.js';
import { createGame } from './init.js';
import { starsFor } from './results.js';
import { step } from './step.js';
import type { Command, GameEvent, GameState } from './types.js';

/** Run n idle ticks, collecting events. */
function idle(state: GameState, n: number): { state: GameState; events: GameEvent[] } {
  let s = state;
  const events: GameEvent[] = [];
  for (let i = 0; i < n; i++) {
    const r = step(s, []);
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
}

/** Send taps on stations in order and run until the chef has finished all of them. */
function doTaps(state: GameState, stationIds: string[]): { state: GameState; events: GameEvent[] } {
  let s = state;
  const events: GameEvent[] = [];
  const cmds: Command[] = stationIds.map((stationId) => ({ type: 'tapStation', chef: 0, stationId }));
  let first = true;
  for (let i = 0; i < 2000; i++) {
    const r = step(s, first ? cmds : []);
    first = false;
    s = r.state;
    events.push(...r.events);
    const chef = s.chefs[0]!;
    if (chef.queue.length === 0 && chef.path.length === 0) break;
  }
  return { state: s, events };
}

/** Put a ready ticket on the rail without waiting for the spawner. */
function withTicket(state: GameState): GameState {
  const s = JSON.parse(JSON.stringify(state)) as GameState;
  const patienceTicks = LEVEL_1.patienceSec * TICKS_PER_SEC;
  s.tickets.push({ id: s.nextTicketId++, recipeId: 'burger', patienceTicks, remainingTicks: patienceTicks });
  s.nextSpawnTick = 1e9;
  return s;
}

describe('pathfinding', () => {
  it('finds a route around stations and returns null for unreachable goals', () => {
    const path = findPath(LEVEL_1, { x: 3, y: 7 }, [{ x: 3, y: 1 }]);
    expect(path).not.toBeNull();
    expect(path!.at(-1)).toEqual({ x: 3, y: 1 });
    // The island at y=2 forces a detour, so the route is longer than the straight line.
    expect(path!.length).toBeGreaterThan(6);
    expect(findPath(LEVEL_1, { x: 3, y: 7 }, [{ x: 3, y: 2 }])).toBeNull();
  });
});

describe('engine', () => {
  it('never mutates the input state', () => {
    const s0 = createGame('1', 1);
    const frozen = JSON.stringify(s0);
    step(s0, [{ type: 'tapStation', chef: 0, stationId: 'crate-bun' }]);
    expect(JSON.stringify(s0)).toBe(frozen);
  });

  it('replays identically from the same seed and commands', () => {
    const run = (): string => {
      let s = createGame('1', 42);
      for (let i = 0; i < 400; i++) {
        const cmds: Command[] = i === 5 ? [{ type: 'tapStation', chef: 0, stationId: 'crate-patty' }] : [];
        s = step(s, cmds).state;
      }
      return JSON.stringify(s);
    };
    expect(run()).toBe(run());
  });

  it('different seeds give different order timing', () => {
    const a = idle(createGame('1', 1), 600).state.nextSpawnTick;
    const b = idle(createGame('1', 2), 600).state.nextSpawnTick;
    expect(a).not.toBe(b);
  });

  it('walks to a crate and picks up an ingredient', () => {
    const { state, events } = doTaps(createGame('1', 1), ['crate-bun']);
    expect(state.chefs[0]!.held).toEqual({ kind: 'ingredient', item: { id: 'bun', cook: 'raw', perfect: false, chopped: false } });
    expect(events.some((e) => e.type === 'took')).toBe(true);
  });

  it('refuses to take a second item with full hands', () => {
    const { events } = doTaps(createGame('1', 1), ['crate-bun', 'crate-patty']);
    expect(events).toContainEqual({ type: 'blocked', chef: 0, reason: 'handsFull' });
  });

  it('rejects a fourth queued tap', () => {
    const cmds: Command[] = ['crate-bun', 'plates', 'counter-0', 'trash'].map((stationId) => ({
      type: 'tapStation',
      chef: 0,
      stationId,
    }));
    const { events, state } = step(createGame('1', 1), cmds);
    expect(events).toContainEqual({ type: 'blocked', chef: 0, reason: 'queueFull' });
    expect(state.chefs[0]!.queue).toHaveLength(3);
  });

  it('clears the queue but finishes the current step', () => {
    let s = step(createGame('1', 1), [{ type: 'tapStation', chef: 0, stationId: 'crate-bun' }]).state;
    s = idle(s, 2).state;
    s = step(s, [{ type: 'clearQueue', chef: 0 }]).state;
    expect(s.chefs[0]!.queue).toHaveLength(0);
    s = idle(s, 10).state;
    const { x, y } = s.chefs[0]!.pos;
    expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
  });

  it('cooks, bursts into perfect, and burns if left alone', () => {
    let s = doTaps(createGame('1', 1), ['crate-patty', 'grill-0']).state;
    expect(s.stations['grill-0']!.thing).not.toBeNull();
    const done = idle(s, 5 * TICKS_PER_SEC);
    expect(done.events).toContainEqual({ type: 'cooked', stationId: 'grill-0' });
    s = idle(done.state, 7 * TICKS_PER_SEC).state;
    expect(s.stations['grill-0']!.thing).toMatchObject({ item: { cook: 'burnt' } });
  });

  it('builds and serves a burger for points, with a perfect bonus', () => {
    let s = withTicket(doTaps(createGame('1', 1), ['crate-patty', 'grill-0']).state);
    s = doTaps(s, ['plates', 'counter-0', 'crate-bun']).state;
    s = doTaps(s, ['counter-0']).state;
    // Wait until the patty is done, then pull it inside the golden window.
    while (s.stations['grill-0']!.progressTicks < 5 * TICKS_PER_SEC + 1) s = idle(s, 1).state;
    s = doTaps(s, ['grill-0', 'counter-0', 'counter-0']).state;
    const plate = s.chefs[0]!.held;
    expect(plate).toMatchObject({ kind: 'plate' });
    const r = doTaps(s, ['hatch-0']);
    const served = r.events.find((e) => e.type === 'served');
    expect(served).toMatchObject({ type: 'served', inOrder: true, multiplier: 1 });
    expect(r.state.score).toBeGreaterThan(100);
    expect(r.state.streak).toBe(1);
    expect(r.state.chefs[0]!.held).toBeNull();
  });

  it('will not plate a raw or burnt patty, and trashing never breaks the streak', () => {
    const s = doTaps(createGame('1', 1), ['plates', 'counter-0', 'crate-patty']).state;
    s.streak = 3;
    const r = doTaps(s, ['counter-0']);
    expect(r.events).toContainEqual({ type: 'blocked', chef: 0, reason: 'cantPlate' });
    const t = doTaps(r.state, ['trash']);
    expect(t.events.some((e) => e.type === 'trashed')).toBe(true);
    expect(t.state.streak).toBe(3);
  });

  it('rejects a dish nobody ordered', () => {
    const s = doTaps(doTaps(createGame('1', 1), ['plates', 'crate-bun']).state, ['hatch-0']).state;
    expect(s.chefs[0]!.held).not.toBeNull();
  });

  it('ends the streak when a customer walks out', () => {
    const s = withTicket(createGame('1', 1));
    s.streak = 2;
    const r = idle(s, LEVEL_1.patienceSec * TICKS_PER_SEC + 1);
    expect(r.events.some((e) => e.type === 'ticketExpired')).toBe(true);
    expect(r.state.streak).toBe(0);
    expect(r.state.stats.expired).toBeGreaterThan(0);
  });

  it('finishes the level after its duration and reports stars', () => {
    const r = idle(createGame('1', 1), LEVEL_1.durationSec * TICKS_PER_SEC + 5);
    expect(r.state.phase).toBe('finished');
    expect(r.events.filter((e) => e.type === 'levelEnd')).toHaveLength(1);
    expect(starsFor(LEVEL_1, 0)).toBe(0);
    expect(starsFor(LEVEL_1, LEVEL_1.starScores[1])).toBe(2);
  });
});

/** A scripted player: makes burgers one after another, using one grill and one counter. */
function botCommands(s: GameState, phase: { n: number }): Command[] {
  const chef = s.chefs[0]!;
  if (chef.queue.length > 0 || chef.path.length > 0) return [];
  const taps = (...ids: string[]): Command[] => ids.map((stationId) => ({ type: 'tapStation', chef: 0, stationId }));
  const grill = s.stations['grill-0']!;
  switch (phase.n) {
    case 0:
      phase.n = 1;
      return taps('crate-patty', 'grill-0', 'plates');
    case 1:
      phase.n = 2;
      return taps('counter-0', 'crate-bun', 'counter-0');
    case 2:
      // Pull the patty right when it turns golden.
      if (grill.progressTicks < 5 * TICKS_PER_SEC) return [];
      phase.n = 3;
      return taps('grill-0', 'counter-0', 'counter-0');
    default:
      phase.n = 0;
      return taps('hatch-0');
  }
}

describe('level 1 balance', () => {
  it('a flawless scripted run earns three stars, so three is reachable', () => {
    let s = createGame("1", 7);
    const phase = { n: 0 };
    while (s.phase === 'playing') s = step(s, botCommands(s, phase)).state;
    const stars = starsFor(LEVEL_1, s.score);
    
    expect(stars).toBe(3);
    expect(s.stats.served).toBeGreaterThan(3);
  });
});
