import { describe, expect, it } from 'vitest';
import { getLevel } from '../content/levels.js';
import { TICKS_PER_SEC } from './constants.js';
import { smokeLevel } from './fire.js';
import { createGame } from './init.js';
import { step } from './step.js';
import type { GameEvent, GameState } from './types.js';
import { doTaps, idle } from './testing/helpers.js';

const FIRE = getLevel('16').fire!;
const STEAK_BURN_SEC = 15;

/**
 * Level 16 with a steak put on the grill, then idle until it has just burnt.
 * @returns state at the tick the steak burns
 */
function burntSteak(): GameState {
  let s = doTaps(createGame('16', 1), ['crate-steak', 'grill-0']).state;
  while (s.stations['grill-0']!.progressTicks < STEAK_BURN_SEC * TICKS_PER_SEC) s = idle(s, 1).state;
  return s;
}

/**
 * Idle until a station is on fire (or give up).
 * @param s - start state
 * @param stationId - the station to wait for
 * @returns state and every event on the way
 */
function untilFire(s: GameState, stationId: string): { state: GameState; events: GameEvent[] } {
  const events: GameEvent[] = [];
  for (let i = 0; i < 40 * TICKS_PER_SEC && s.stations[stationId]!.fire === undefined; i++) {
    const r = step(s, []);
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
}

describe('fire (level 16)', () => {
  it('is only on for levels with a fire block', () => {
    expect(getLevel('16').twists).toContain('fire');
    for (const id of ['1', '4', '6']) expect(getLevel(id).fire).toBeUndefined();
  });

  it('smokes with a warning, then ignites burnt food left alone', () => {
    const s = burntSteak();
    expect(smokeLevel(FIRE, s.stations['grill-0'])).toBe(0);
    const r = untilFire(s, 'grill-0');
    const smoking = r.events.findIndex((e) => e.type === 'smoking');
    const ignited = r.events.findIndex((e) => e.type === 'ignited');
    expect(smoking).toBeGreaterThanOrEqual(0);
    expect(ignited).toBeGreaterThan(smoking);
    expect(r.events[ignited]).toEqual({ type: 'ignited', stationId: 'grill-0' });
    expect(r.state.stations['grill-0']!.fire).toBe(0);
    // The telegraph lasts warnSec, the ignition comes igniteAfterSec after the food burnt.
    const waited = (r.state.tick - s.tick) / TICKS_PER_SEC;
    expect(waited).toBeCloseTo(FIRE.igniteAfterSec, 0);
  });

  it('shows rising smoke before ignition, only for the warning window', () => {
    let s = burntSteak();
    s = idle(s, (FIRE.igniteAfterSec - FIRE.warnSec - 1) * TICKS_PER_SEC).state;
    expect(smokeLevel(FIRE, s.stations['grill-0'])).toBe(0);
    s = idle(s, 2 * TICKS_PER_SEC).state;
    const early = smokeLevel(FIRE, s.stations['grill-0']);
    expect(early).toBeGreaterThan(0);
    s = idle(s, 2 * TICKS_PER_SEC).state;
    expect(smokeLevel(FIRE, s.stations['grill-0'])).toBeGreaterThan(early);
  });

  it('never ignites when the burnt food is trashed in time', () => {
    let s = burntSteak();
    s = idle(s, (FIRE.igniteAfterSec - FIRE.warnSec - 1) * TICKS_PER_SEC).state;
    s = doTaps(s, ['grill-0', 'trash']).state;
    const r = idle(s, 40 * TICKS_PER_SEC);
    expect(r.events.some((e) => e.type === 'ignited' || e.type === 'smoking')).toBe(false);
    expect(r.state.stations['grill-0']!.fire).toBeUndefined();
  });

  it('blocks a burning station until it is put out', () => {
    const s = untilFire(burntSteak(), 'grill-0').state;
    const r = doTaps(s, ['grill-0']);
    expect(r.events).toContainEqual({ type: 'blocked', chef: 0, reason: 'onFire' });
    expect(r.state.stations['grill-0']!.thing).toMatchObject({ item: { cook: 'burnt' } });
  });

  it('spreads to the next adjacent heat station after the spread delay, then onward', () => {
    let s = untilFire(burntSteak(), 'grill-0').state;
    s = idle(s, (FIRE.spreadAfterSec - 1) * TICKS_PER_SEC).state;
    expect(s.stations['toaster-0']!.fire).toBeUndefined();
    const r = idle(s, 2 * TICKS_PER_SEC);
    expect(r.events).toContainEqual({ type: 'ignited', stationId: 'toaster-0', from: 'grill-0' });
    // The fryer is not adjacent to the grill, so it is still safe; one more delay and it burns.
    expect(r.state.stations['fryer-0']!.fire).toBeUndefined();
    const later = idle(r.state, FIRE.spreadAfterSec * TICKS_PER_SEC);
    expect(later.state.stations['fryer-0']!.fire).toBeDefined();
  });

  it('puts out one fire per use, longest-burning first, then recharges', () => {
    let s = untilFire(burntSteak(), 'grill-0').state;
    s = idle(s, (FIRE.spreadAfterSec + 1) * TICKS_PER_SEC).state;
    expect(s.stations['toaster-0']!.fire).toBeDefined();
    let r = doTaps(s, ['extinguisher-0']);
    expect(r.events).toContainEqual({ type: 'extinguished', chef: 0, stationId: 'grill-0', extinguisherId: 'extinguisher-0' });
    expect(r.state.stations['grill-0']!.fire).toBeUndefined();
    expect(r.state.stations['toaster-0']!.fire).toBeDefined();
    expect(r.state.chefStats[0]!.fires).toBe(1);
    // Straight away again: still recharging.
    r = doTaps(r.state, ['extinguisher-0']);
    expect(r.events).toContainEqual({ type: 'blocked', chef: 0, reason: 'recharging' });
    expect(r.state.stations['toaster-0']!.fire).toBeDefined();
    // After the cooldown the second fire goes out too.
    const rested = idle(r.state, FIRE.extinguisherCooldownSec * TICKS_PER_SEC).state;
    r = doTaps(rested, ['extinguisher-0']);
    expect(r.state.stations['toaster-0']!.fire).toBeUndefined();
    expect(r.state.chefStats[0]!.fires).toBe(2);
  });

  it('leaves the burnt food to trash, never re-ignites it, and the station works again', () => {
    let s = untilFire(burntSteak(), 'grill-0').state;
    s = doTaps(s, ['extinguisher-0']).state;
    const rested = idle(s, 30 * TICKS_PER_SEC);
    expect(rested.events.some((e) => e.type === 'ignited')).toBe(false);
    const r = doTaps(rested.state, ['grill-0', 'trash']);
    expect(r.events).toContainEqual({ type: 'trashed', chef: 0, burnt: true });
    expect(r.state.stations['grill-0']!.thing).toBeNull();
    const cook = doTaps(r.state, ['crate-steak', 'grill-0']);
    expect(cook.events).toContainEqual({ type: 'cookStarted', stationId: 'grill-0' });
  });

  it('does nothing when there is no fire to put out', () => {
    const r = doTaps(createGame('16', 1), ['extinguisher-0']);
    expect(r.events).toContainEqual({ type: 'blocked', chef: 0, reason: 'invalid' });
  });

  it('never takes a plate: a chef holding one keeps it through a fire', () => {
    let s = doTaps(createGame('16', 1), ['plates']).state;
    const held = s.chefs[0]!.held;
    s = idle(untilFire(s, 'grill-0').state, 0).state;
    expect(held).toMatchObject({ kind: 'plate' });
    expect(s.chefs[0]!.held).toEqual(held);
  });

  it('replays identically from the same seed and commands', () => {
    const run = (): string => {
      const s = untilFire(burntSteak(), 'grill-0').state;
      return JSON.stringify(idle(doTaps(s, ['extinguisher-0']).state, 400).state);
    };
    expect(run()).toBe(run());
  });
});

describe('levels without fire', () => {
  it('burnt food only burns: no smoke, no fire, no extra state', () => {
    let s = doTaps(createGame('4', 1), ['crate-patty', 'grill-0']).state;
    const r = idle(s, 60 * TICKS_PER_SEC);
    s = r.state;
    expect(s.stations['grill-0']!.thing).toMatchObject({ item: { cook: 'burnt' } });
    expect(r.events.some((e) => e.type === 'smoking' || e.type === 'ignited')).toBe(false);
    expect(JSON.stringify(s)).not.toContain('"fire"');
  });
});
