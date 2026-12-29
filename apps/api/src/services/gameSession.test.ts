import { describe, expect, it } from 'vitest';
import { LEVEL_1, TICK_MS, createGame, step } from '@loco/shared';
import type { Command, GameEvent } from '@loco/shared';
import { COUNTDOWN_MS, GameSession, SNAPSHOT_EVERY_TICKS } from './gameSession.js';
import { RateLimiter } from './rateLimit.js';

/** A session that records what it reports. */
function recorded(players = 2) {
  const log = { snapshots: [] as number[], events: [] as GameEvent[], ends: 0 };
  const session = new GameSession('1', 7, players, {
    events: (_t, e) => log.events.push(...e),
    snapshot: (t: number) => log.snapshots.push(t),
    end: () => log.ends++,
  });
  // Skip the 3-2-1 so tests start at tick 0.
  session.countdownMs = 0;
  return { session, log };
}

describe('game session (server host)', () => {
  it('steps in fixed ticks from real time and snapshots at half the tick rate', () => {
    const { session, log } = recorded();
    for (let i = 0; i < 10; i++) session.advance(TICK_MS);
    session.advance(20);
    expect(session.state.tick).toBe(10);
    expect(log.snapshots).toEqual([2, 4, 6, 8, 10].filter((t) => t % SNAPSHOT_EVERY_TICKS === 0));
    // The leftover 20 ms carries into the next call.
    session.advance(TICK_MS - 20);
    expect(session.state.tick).toBe(11);
  });

  it('matches a local replay of the same seed and commands (one simulation, two hosts)', () => {
    const { session } = recorded(2);
    const cmd: Command = { type: 'tapStation', chef: 1, stationId: 'crate-bun' };
    session.push(cmd);
    for (let i = 0; i < 100; i++) session.advance(TICK_MS);
    let local = createGame('1', 7, 2);
    local = step(local, [cmd]).state;
    for (let i = 1; i < 100; i++) local = step(local, []).state;
    expect(JSON.stringify(session.state)).toBe(JSON.stringify(local));
    expect(session.state.chefs[1]!.held).not.toBeNull();
  });

  it('caps catch-up after a stall and reports the end once', () => {
    const { session, log } = recorded();
    session.advance(60_000);
    expect(session.state.tick).toBeLessThanOrEqual(250 / TICK_MS);
    for (let i = 0; i < LEVEL_1.durationSec * 20 + 10; i++) session.advance(TICK_MS);
    expect(session.finished).toBe(true);
    expect(log.ends).toBe(1);
  });
});

describe('countdown', () => {
  it('holds the engine for 3 s, then carries leftover time into the first tick', () => {
    const session = new GameSession('1', 7, 1, { events: () => {}, snapshot: () => {}, end: () => {} });
    for (let t = 0; t < COUNTDOWN_MS; t += 200) session.advance(200);
    expect(session.state.tick).toBe(0);
    session.advance(TICK_MS + 10);
    expect(session.state.tick).toBe(1);
  });
});

describe('pause and intro hold', () => {
  it('a pause stops the engine and drops taps; resuming carries on from the same tick', () => {
    const { session } = recorded();
    session.advance(TICK_MS * 4);
    const tick = session.state.tick;
    session.paused = true;
    session.push({ type: 'clearQueue', chef: 0 });
    session.advance(5_000, 5_000);
    expect(session.state.tick).toBe(tick);
    session.paused = false;
    session.advance(TICK_MS);
    expect(session.state.tick).toBe(tick + 1);
  });

  it('a paused game stays identical to an unpaused one with the same commands (no timers drift)', () => {
    const a = recorded();
    const b = recorded();
    a.session.advance(TICK_MS * 5);
    a.session.advance(TICK_MS * 5);
    b.session.advance(TICK_MS * 5);
    b.session.paused = true;
    b.session.advance(10_000, 10_000);
    b.session.paused = false;
    b.session.advance(TICK_MS * 5);
    expect(b.session.state).toEqual(a.session.state);
  });

  it('holds the clock until released, and times out on its own', () => {
    let goes = 0;
    const session = new GameSession('1', 7, 1, { events: () => {}, snapshot: () => {}, end: () => {}, go: () => goes++ });
    session.countdownMs = 0;
    session.holdMs = 1_000;
    session.advance(200);
    expect(session.state.tick).toBe(0);
    expect(session.holding).toBe(true);
    session.release();
    expect(goes).toBe(1);
    session.advance(TICK_MS);
    expect(session.state.tick).toBe(1);

    const timed = new GameSession('1', 7, 1, { events: () => {}, snapshot: () => {}, end: () => {}, go: () => goes++ });
    timed.holdMs = 300;
    timed.advance(250);
    timed.advance(250);
    expect(timed.holding).toBe(false);
    expect(goes).toBe(2);
  });
});

describe('rate limiter', () => {
  it('allows a burst, then refills over time', () => {
    const clock = { t: 0 };
    const rl = new RateLimiter(() => clock.t, 3, 2);
    expect([rl.take(), rl.take(), rl.take(), rl.take()]).toEqual([true, true, true, false]);
    clock.t += 500;
    expect(rl.take()).toBe(true);
    expect(rl.take()).toBe(false);
  });
});
