import { describe, expect, it } from 'vitest';
import { MAX_TAP_DISTANCE, SAMPLES_PER_PAD, SNAP_PADS, nearestRoadPosition, padOf, reachableCount, resolveTap } from './roadPath';
import type { Point2 } from './roadPath';

/** A straight road along -z with pads 3 units apart, sampled like the real one. */
function straight(pads: number): Point2[] {
  const out: Point2[] = [];
  for (let i = 0; i <= (pads - 1) * SAMPLES_PER_PAD; i++) out.push({ x: 0, z: (-i / SAMPLES_PER_PAD) * 3 });
  return out;
}

const ORDER = ['1', '2', '3', '4', '5'];

describe('road pathing', () => {
  it('projects a tap onto the nearest road position and reports how far off it was', () => {
    const road = straight(5);
    expect(nearestRoadPosition(road, SAMPLES_PER_PAD, { x: 0, z: 0 })).toEqual({ at: 0, distance: 0 });
    const mid = nearestRoadPosition(road, SAMPLES_PER_PAD, { x: 1.5, z: -4.5 });
    expect(mid?.at).toBeCloseTo(1.5, 5);
    expect(mid?.distance).toBeCloseTo(1.5, 5);
    // Past either end the position is clamped to the road.
    expect(nearestRoadPosition(road, SAMPLES_PER_PAD, { x: 0, z: 50 })?.at).toBe(0);
    expect(nearestRoadPosition(road, SAMPLES_PER_PAD, { x: 0, z: -50 })?.at).toBeCloseTo(4, 5);
    expect(nearestRoadPosition([], SAMPLES_PER_PAD, { x: 0, z: 0 })).toBeNull();
    expect(MAX_TAP_DISTANCE).toBeGreaterThan(0);
  });

  it('counts reachable pads as the open prefix', () => {
    expect(reachableCount(ORDER, new Set(['1', '2']))).toBe(2);
    expect(reachableCount(ORDER, new Set(ORDER))).toBe(5);
    // A gap ends the stretch even if a later level is listed as open.
    expect(reachableCount(ORDER, new Set(['1', '3']))).toBe(1);
    expect(reachableCount(ORDER, new Set())).toBe(0);
  });

  it('snaps a tap near an open pad to that level', () => {
    expect(resolveTap(1 + SNAP_PADS - 0.01, ORDER, 3, 6)).toEqual({ kind: 'drive', target: { at: 1, levelId: '2' } });
    expect(resolveTap(0, ORDER, 3, 6)).toEqual({ kind: 'drive', target: { at: 0, levelId: '1' } });
  });

  it('drives to a spot between open pads, rounded to hundredths', () => {
    expect(resolveTap(1.5004, ORDER, 3, 6)).toEqual({ kind: 'drive', target: { at: 1.5, levelId: null } });
  });

  it('reports locked pads and the road beyond the open stretch as locked', () => {
    expect(resolveTap(3.1, ORDER, 3, 6)).toEqual({ kind: 'locked', slot: 3 });
    // Between the last open pad and the next locked one.
    expect(resolveTap(2.6, ORDER, 3, 6)).toEqual({ kind: 'locked', slot: 3 });
    // "Coming soon" pads past the level list are locked too, even when everything is open.
    expect(resolveTap(5, ORDER, 5, 6)).toEqual({ kind: 'locked', slot: 5 });
    // Out-of-range taps clamp to the road.
    expect(resolveTap(-3, ORDER, 3, 6)).toEqual({ kind: 'drive', target: { at: 0, levelId: '1' } });
    expect(resolveTap(99, ORDER, 3, 6)).toEqual({ kind: 'locked', slot: 5 });
  });

  it('opens the level card only when parked on a pad', () => {
    expect(padOf({ at: 1, levelId: '2' })).toBe('2');
    expect(padOf({ at: 1.5, levelId: null })).toBeNull();
    expect(padOf({ at: 1.5, levelId: '2' })).toBeNull();
  });
});
