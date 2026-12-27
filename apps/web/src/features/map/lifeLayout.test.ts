import { describe, expect, it } from 'vitest';
import { SEA_LIFE, STREET_LIFE, buildLanes, lanePoint, layoutSea, layoutStreet, pace, seaObstacles, seaPose, stepCrosser, swimRange, truckDistance } from './lifeLayout';
import type { CrossState, LanePoint } from './lifeLayout';
import { buildRoad, buildSlots } from './mapLayout';
import { shoreX } from './terrain';

const slots = buildSlots();
const curve = buildRoad(slots);

describe('sea life layout', () => {
  const obstacles = seaObstacles(slots, []);
  const sea = layoutSea(slots, obstacles);

  it('is deterministic and places most of what was asked for', () => {
    expect(layoutSea(slots, obstacles)).toEqual(sea);
    const asked = Object.values(SEA_LIFE.counts).reduce((a, b) => a + b, 0);
    expect(sea.length).toBeGreaterThan(asked * 0.75);
    expect(sea.length).toBeLessThanOrEqual(asked);
  });

  it('keeps everyone in the water, inside the swim range and clear of obstacles and each other', () => {
    const [near, far] = swimRange(slots);
    for (const e of sea) {
      expect(e.z).toBeLessThanOrEqual(near);
      expect(e.z).toBeGreaterThanOrEqual(far);
      expect(e.x).toBeLessThan(shoreX(e.z) - 0.25);
      for (const o of obstacles) expect(Math.hypot(o.x - e.x, o.z - e.z)).toBeGreaterThan(o.r);
    }
    for (let i = 0; i < sea.length; i++) {
      for (let j = i + 1; j < sea.length; j++) expect(Math.hypot(sea[i]!.x - sea[j]!.x, sea[i]!.z - sea[j]!.z)).toBeGreaterThanOrEqual(SEA_LIFE.minGap);
    }
  });

  it('places fewer people on weak devices', () => {
    expect(layoutSea(slots, obstacles, 0.6).length).toBeLessThan(sea.length);
  });

  it('roams within a small area, facing the way it goes', () => {
    const e = sea.find((s) => s.kind === 'swimmer')!;
    const out = { x: 0, z: 0, heading: 0 };
    for (let t = 0; t < 60; t += 1.5) {
      seaPose(e, t, out);
      expect(Math.abs(out.z - e.z)).toBeLessThanOrEqual(e.roam + 1e-6);
      expect(Math.abs(out.x - e.x)).toBeLessThanOrEqual(0.11);
    }
  });
});

describe('street life layout', () => {
  const lanes = buildLanes(slots, curve);
  const street = layoutStreet(lanes);

  it('samples the road and finds every pad along it, in order', () => {
    expect(lanes.padS).toHaveLength(slots.length);
    for (let i = 1; i < lanes.padS.length; i++) expect(lanes.padS[i]!).toBeGreaterThan(lanes.padS[i - 1]!);
    expect(layoutStreet(lanes)).toEqual(street);
  });

  it('keeps sidewalk lanes off the truck lane and swings wide around level tokens', () => {
    const lp: LanePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
    const centre: LanePoint = { x: 0, y: 0, z: 0, tx: 0, tz: 0 };
    for (let s = 0; s < lanes.length; s += 0.37) {
      lanePoint(lanes, s, 1, lp);
      lanePoint(lanes, s, 0, centre);
      expect(Math.hypot(lp.x - centre.x, lp.z - centre.z)).toBeGreaterThanOrEqual(STREET_LIFE.lane - 0.02);
    }
    // At a pad the walker passes outside the token's skirt (0.85).
    lanePoint(lanes, lanes.padS[2]!, -1, lp);
    expect(Math.hypot(lp.x - slots[2]!.pos.x, lp.z - slots[2]!.pos.z)).toBeGreaterThan(0.9);
  });

  it('paces back and forth over its stretch, turning at the ends', () => {
    const f = { s0: 5, length: 3, speed: 0.5, phase: 0 };
    const seen = new Set<number>();
    for (let t = 0; t < 40; t += 0.5) {
      const { s, dir } = pace(t, f);
      expect(s).toBeGreaterThanOrEqual(5 - 1e-9);
      expect(s).toBeLessThanOrEqual(8 + 1e-9);
      seen.add(dir);
    }
    expect(seen.size).toBe(2);
    expect(pace(10, { s0: 2, length: 0, speed: 0, phase: 0 })).toEqual({ s: 2, dir: 1 });
  });

  it('gives each person a place on the street within the road, with every kind present', () => {
    expect(new Set(street.folks.map((f) => f.kind))).toEqual(new Set(['walker', 'cyclist', 'scooter']));
    expect(street.folks.some((f) => f.accessory === 'umbrella')).toBe(true);
    expect(street.dogs.length).toBeGreaterThan(0);
    for (const f of street.folks) {
      expect(f.s0).toBeGreaterThanOrEqual(0);
      expect(f.s0 + f.length).toBeLessThanOrEqual(lanes.length);
    }
  });

  it('keeps crossings at mid-gaps, away from pads, and a crosser waits for a close truck', () => {
    for (const c of street.crossers) {
      for (const p of lanes.padS) expect(Math.abs(c.s - p)).toBeGreaterThan(1);
    }
    const cs: CrossState = { u: -1, dir: 1, wait: 0 };
    // Truck close: stays at the kerb. Truck far: sets off.
    stepCrosser(cs, 0.5, 0.2, 2);
    expect(cs.u).toBe(-1);
    stepCrosser(cs, 0.5, 5, 2);
    expect(cs.u).toBeGreaterThan(-1);
    // Already on the road with the truck close: it hurries rather than stopping.
    const hurry: CrossState = { u: 0, dir: 1, wait: 0 };
    const calm: CrossState = { u: 0, dir: 1, wait: 0 };
    stepCrosser(hurry, 0.2, 0.2, 2);
    stepCrosser(calm, 0.2, 5, 2);
    expect(hurry.u).toBeGreaterThan(calm.u);
    // Reaching the far kerb waits there and turns round.
    const end: CrossState = { u: 0.99, dir: 1, wait: 0 };
    stepCrosser(end, 1, 5, 3);
    expect(end).toEqual({ u: 1, dir: -1, wait: 3 });
  });

  it('maps the truck position to a distance along the road', () => {
    expect(truckDistance(lanes, 0)).toBe(lanes.padS[0]);
    expect(truckDistance(lanes, 1)).toBe(lanes.padS[1]);
    expect(truckDistance(lanes, 1.5)).toBeCloseTo((lanes.padS[1]! + lanes.padS[2]!) / 2, 5);
    expect(truckDistance(lanes, 99)).toBe(lanes.padS.at(-1));
  });
});
