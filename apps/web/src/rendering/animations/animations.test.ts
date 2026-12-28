import { describe, expect, it } from 'vitest';
import { createGame, getLevel, step } from '@loco/shared';
import type { GameState, Thing } from '@loco/shared';
import { diffCues } from './cues';
import type { Cue, TransferCue } from './cues';
import { CAPACITY, SHAPE, createPool, emit, particleSize, updatePool } from './particles';
import type { Burst } from './particles';
import { chefPose, restPose, turnToward } from './pose';
import type { ChefPoseInput } from './pose';
import { MS, arcLift, bump, easeOut, knifeHeight, progress, squashY } from './timing';

const level = getLevel('1');

/**
 * Tap stations in order and collect the cues seen by diffing every tick.
 * @param state - start state
 * @param stationIds - taps
 * @param every - ticks between the states compared (2 mimics co-op snapshots)
 * @returns final state and cues
 */
function play(state: GameState, stationIds: string[], every = 1): { state: GameState; cues: Cue[] } {
  let s = state;
  let seen = state;
  const cues: Cue[] = [];
  for (const stationId of stationIds) {
    for (let i = 0; i < 600; i++) {
      s = step(s, i === 0 ? [{ type: 'tapStation', chef: 0, stationId }] : []).state;
      const chef = s.chefs[0]!;
      const done = chef.queue.length === 0 && chef.path.length === 0;
      if (s.tick % every === 0 || done) {
        cues.push(...diffCues(seen, s, level));
        seen = s;
      }
      if (done) break;
    }
  }
  return { state: s, cues };
}

const transfers = (cues: Cue[]) =>
  cues.filter((c): c is TransferCue => c.type === 'transfer').map((c) => `${c.kind}:${c.station.id}:${c.to}`);

describe('timing curves', () => {
  it('stays in range and settles at rest', () => {
    expect(progress(0, 100, 200)).toBe(0);
    expect(progress(200, 100, 200)).toBe(0.5);
    expect(progress(900, 100, 200)).toBe(1);
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(bump(0)).toBe(0);
    expect(bump(1)).toBe(0);
    expect(squashY(0)).toBe(1);
    expect(squashY(1)).toBe(1);
    expect(squashY(0.25)).toBeLessThan(1);
    expect(arcLift(0.5, 2)).toBe(2);
    for (let t = 0; t < MS.chop * 2; t += 7) {
      expect(knifeHeight(t)).toBeGreaterThanOrEqual(0);
      expect(knifeHeight(t)).toBeLessThanOrEqual(1);
    }
  });

  it('keeps one-shots short enough never to feel like waiting', () => {
    expect(MS.flight).toBeLessThan(250);
    expect(MS.reach).toBeLessThan(250);
  });
});

describe('chef pose', () => {
  const idle: ChefPoseInput = { now: 500, moving: false, dashing: false, chopping: false, reach: -1, shake: -1, reduced: false };

  it('rests when idle and writes into the given object', () => {
    const out = restPose();
    expect(chefPose(idle, out)).toBe(out);
    expect(out).toEqual(restPose());
  });

  it('leans when walking, further when dashing', () => {
    const walk = chefPose({ ...idle, moving: true }, restPose()).lean;
    const dash = chefPose({ ...idle, moving: true, dashing: true }, restPose()).lean;
    expect(walk).toBeGreaterThan(0);
    expect(dash).toBeGreaterThan(walk);
  });

  it('with reduced motion only nods on an action', () => {
    expect(chefPose({ ...idle, moving: true, shake: 0.5, reduced: true }, restPose())).toEqual(restPose());
    expect(chefPose({ ...idle, reach: 0.5, reduced: true }, restPose()).lean).toBeGreaterThan(0);
  });

  it('turns the short way round', () => {
    expect(turnToward(3, -3, 16)).toBeGreaterThan(3);
    expect(turnToward(0, 1, 10_000)).toBeCloseTo(1);
  });
});

describe('particle pool', () => {
  const burst: Burst = { shape: SHAPE.coin, count: 3, colors: [1], size: 0.1, spread: 1, up: 2, gravity: 5, life: 0.5 };

  it('spawns, falls and expires', () => {
    const pool = createPool();
    emit(pool, burst, 1, 2, 3);
    expect(particleSize(pool, 0)).toBeGreaterThan(0);
    updatePool(pool, 0.1);
    expect(pool.pos[1]).toBeGreaterThan(2);
    updatePool(pool, 1);
    expect(particleSize(pool, 0)).toBe(0);
  });

  it('does not travel with reduced motion and never outgrows its capacity', () => {
    const pool = createPool();
    emit(pool, burst, 1, 2, 3, true);
    const before = pool.pos[0];
    updatePool(pool, 0.1);
    expect(pool.pos[0]).toBe(before);
    emit(pool, { ...burst, count: CAPACITY * 2 }, 0, 0, 0);
    expect(pool.next).toBeLessThan(CAPACITY);
  });
});

describe('cues from state changes', () => {
  it('follows a patty from crate to grill and a plate to the counter', () => {
    const { cues } = play(createGame('1', 1), ['crate-patty', 'grill-0', 'plates', 'counter-0']);
    expect(transfers(cues)).toEqual([
      'take:crate-patty:chef',
      'put:grill-0:station',
      'take:plates:chef',
      'put:counter-0:station',
    ]);
    expect(cues.some((c) => c.type === 'heatStarted')).toBe(true);
  });

  it('sees plating from the hands and keeps the old plate until it lands', () => {
    const { cues } = play(createGame('1', 1), ['plates', 'counter-0', 'crate-bun', 'counter-0']);
    const plate = cues.find((c): c is TransferCue => c.type === 'transfer' && c.kind === 'plate')!;
    expect(plate.station.id).toBe('counter-0');
    expect(plate.before).toEqual({ kind: 'plate', items: [] });
  });

  it('works on co-op snapshots that skip ticks', () => {
    const { cues } = play(createGame('1', 1), ['crate-patty', 'trash'], 2);
    expect(transfers(cues)).toEqual(['take:crate-patty:chef', 'trash:trash:gone']);
  });

  it('reports cooked then burnt', () => {
    let { state } = play(createGame('1', 1), ['crate-patty', 'grill-0']);
    const seen: string[] = [];
    for (let i = 0; i < 1200; i++) {
      const next = step(state, []).state;
      for (const c of diffCues(state, next, level)) if (c.type === 'cooked' || c.type === 'burnt') seen.push(c.type);
      state = next;
    }
    expect(seen).toEqual(['cooked', 'burnt']);
  });

  it('separates a served plate from a customer who walks out', () => {
    const base = createGame('1', 1);
    const plate: Thing = { kind: 'plate', items: [{ id: 'bun', cook: 'raw', perfect: false, chopped: false }] };
    const ticket = { id: 1, recipeId: 'burger', patienceTicks: 100, remainingTicks: 50 };
    // Stand under the second hatch tile, wherever the level's width puts it (the layout is data).
    const hatch1 = level.stations.find((s) => s.id === 'hatch-1')!;
    const chef = { ...base.chefs[0]!, pos: { x: hatch1.pos.x, y: 1 }, held: plate };
    const prev: GameState = { ...base, chefs: [chef], tickets: [ticket] };
    const served: GameState = {
      ...prev,
      tick: 1,
      chefs: [{ ...chef, held: null }],
      tickets: [],
      stats: { ...prev.stats, served: 1 },
    };
    const cues = diffCues(prev, served, level);
    expect(transfers(cues)).toEqual(['serve:hatch-1:gone']);
    expect(cues).toContainEqual({ type: 'customerLeft', ticketId: 1, slot: 0, happy: true });

    const walked: GameState = { ...prev, tick: 1, tickets: [], stats: { ...prev.stats, expired: 1 } };
    expect(diffCues(prev, walked, level)).toEqual([{ type: 'customerLeft', ticketId: 1, slot: 0, happy: false }]);
  });

  it('says nothing when nothing changed', () => {
    const s = createGame('1', 1);
    expect(diffCues(s, step(s, []).state, level)).toEqual([]);
  });
});
