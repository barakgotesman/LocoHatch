import { describe, expect, it } from 'vitest';
import { DASH_COOLDOWN_SEC, TICKS_PER_SEC } from './constants.js';
import { createGame } from './init.js';
import { step } from './step.js';
import type { Command, GameEvent, GameState } from './types.js';

const FAR = { x: 1, y: 1 };

/**
 * Run until chef 0 is idle, sending `cmds` on the first tick.
 * @param state - start state
 * @param cmds - commands for the first tick
 * @returns final state, events and ticks taken
 */
function runIdle(state: GameState, cmds: Command[]): { state: GameState; events: GameEvent[]; ticks: number } {
  let s = state;
  const events: GameEvent[] = [];
  let ticks = 0;
  for (let first = true; ticks < 1000; first = false) {
    const r = step(s, first ? cmds : []);
    s = r.state;
    events.push(...r.events);
    ticks++;
    const c = s.chefs[0]!;
    if (c.queue.length === 0 && c.path.length === 0) break;
  }
  return { state: s, events, ticks };
}

describe('dash', () => {
  it('a double-tap upgrades the walk and gets there much faster', () => {
    const walk = runIdle(createGame('1', 1), [{ type: 'tapFloor', chef: 0, to: FAR }]);
    const dash = runIdle(createGame('1', 1), [
      { type: 'tapFloor', chef: 0, to: FAR },
      { type: 'dash', chef: 0, to: FAR },
    ]);
    expect(dash.state.chefs[0]!.pos).toEqual(FAR);
    expect(dash.events).toContainEqual({ type: 'dashed', chef: 0 });
    expect(dash.ticks).toBeLessThan(walk.ticks * 0.6);
  });

  it('upgrades a walk already in progress instead of queueing a second trip', () => {
    let s = step(createGame('1', 1), [{ type: 'tapFloor', chef: 0, to: FAR }]).state;
    s = step(s, []).state;
    const r = step(s, [{ type: 'dash', chef: 0, to: FAR }]);
    expect(r.state.chefs[0]!.queue).toHaveLength(1);
    expect(r.state.chefs[0]!.dashing).toBe(true);
    expect(r.events).toContainEqual({ type: 'dashed', chef: 0 });
  });

  it('stops dashing on arrival and has a cooldown', () => {
    const first = runIdle(createGame('1', 1), [{ type: 'dash', chef: 0, to: FAR }]);
    expect(first.state.chefs[0]!.dashing).toBe(false);
    // Right away, a dash back is only a walk.
    const back = step(first.state, [{ type: 'dash', chef: 0, to: { x: 3, y: 7 } }]);
    const again = runIdle(back.state, []);
    expect([...back.events, ...again.events].some((e) => e.type === 'dashed')).toBe(
      first.ticks >= DASH_COOLDOWN_SEC * TICKS_PER_SEC,
    );
  });

  it('rejects a dash onto a station tile', () => {
    const r = step(createGame('1', 1), [{ type: 'dash', chef: 0, to: { x: 3, y: 2 } }]);
    expect(r.events).toContainEqual({ type: 'blocked', chef: 0, reason: 'invalid' });
  });
});
