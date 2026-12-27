import * as THREE from 'three';
import { decoRandom } from '../../rendering/models/build';
import { BREAKWATER, SAILBOATS } from './props';
import type { Spot } from './props';
import { heightAt, regionSpans } from './mapLayout';
import type { MapSlot } from './mapLayout';
import { shoreX } from './terrain';

/**
 * Where the map's little people go: swimmers, paddlers and boats on the sea, walkers, cyclists
 * and queues along the road. Pure layout and timing, seeded (never Math.random), so the map looks
 * the same on every visit and the placement is testable. Display only: nothing here is a rule.
 * Drawing lives in PeopleLayer.tsx.
 */

// --- Sea -----------------------------------------------------------------------------------

/** Everything tunable about the people on the water. */
export const SEA_LIFE = {
  seed: 4242,
  /** How many of each kind at full quality. */
  counts: { swimmers: 18, wavers: 2, floaters: 6, boards: 3, kayaks: 3, rowboats: 2 },
  /** Distance from the waterline, seaward: the sheltered shallows, and past the breakwater's surf. */
  innerBand: [0.3, 0.68],
  outerBand: [1.7, 4.4],
  /** Boats keep to the open water. */
  boatBand: [2.1, 4.4],
  /** Nobody closer than this to another entity (plus their roaming). */
  minGap: 0.5,
  /** Kept clear of the ends of the swimmable stretch. */
  endMargin: 0.9,
  /** Placement tries per entity before it is dropped. */
  tries: 60,
  /** Clearance kept from landmarks, sailboats and breakwater runs. */
  clearance: 0.45,
} as const;

/** Swim cap, ring and hull colors. */
export const SEA_TINTS = ['#FF6B4A', '#FFC629', '#FFFFFE', '#E34B3D', '#2EC5E6', '#F58AB0', '#7BD389', '#FF9F43'] as const;
export const HULL_TINTS = ['#FFFFFE', '#F2B632', '#E34B3D', '#2EC5E6', '#7BD389', '#F58AB0'] as const;

export type SeaKind = 'swimmer' | 'waver' | 'floater' | 'board' | 'kayak' | 'rowboat';

/** One thing on the water. */
export interface SeaEntity {
  kind: SeaKind;
  /** Anchor point; it roams around it. */
  x: number;
  z: number;
  /** How far it roams along the shore and how fast (radians per second of its sine). */
  roam: number;
  rate: number;
  phase: number;
  /** Index into SEA_TINTS or HULL_TINTS. */
  tint: number;
  scale: number;
}

/** A circle to keep clear of, on the water. */
export interface Obstacle {
  x: number;
  z: number;
  r: number;
}

/**
 * Everything on the water that swimmers must keep clear of: landmarks out at sea, the sailboats
 * of each sea front, and every breakwater run (as a row of circles along its length).
 * @param slots - pads
 * @param landmarks - water footprints the props reported (RegionBake.seaTaken)
 * @returns circles
 */
export function seaObstacles(slots: readonly MapSlot[], landmarks: readonly Spot[]): Obstacle[] {
  const out: Obstacle[] = landmarks.map((l) => ({ x: l.x, z: l.z, r: l.r }));
  for (const [near, far] of regionSpans(slots)) {
    for (let z = near - BREAKWATER.first; z > far; z -= BREAKWATER.step) {
      for (let k = -BREAKWATER.halfLength; k <= BREAKWATER.halfLength + 1e-6; k += 0.3) {
        out.push({ x: shoreX(z + k) - BREAKWATER.offset, z: z + k, r: 0.32 });
      }
    }
    for (const b of SAILBOATS) {
      const z = (b.from === 'near' ? near : far) + b.dz;
      out.push({ x: shoreX(z) - b.offset, z, r: 0.55 });
    }
  }
  return out;
}

/**
 * Z range where people may swim: every stretch except the old port's harbour (its jetty, moored
 * boats and quay have their own traffic).
 * @param slots - pads
 * @returns [near, far] with near > far
 */
export function swimRange(slots: readonly MapSlot[]): [number, number] {
  const spans = regionSpans(slots);
  const usable = spans.slice(0, -1);
  return [usable[0]![0] - SEA_LIFE.endMargin, usable.at(-1)![1] + SEA_LIFE.endMargin];
}

/**
 * Scatter swimmers, floaters, paddlers and boats over the sea, away from landmarks, breakwaters,
 * sailboats and each other.
 * @param slots - pads
 * @param obstacles - see seaObstacles
 * @param density - 0..1, fewer on weak phones
 * @returns the entities that found a place
 */
export function layoutSea(slots: readonly MapSlot[], obstacles: readonly Obstacle[], density = 1): SeaEntity[] {
  const rnd = decoRandom(SEA_LIFE.seed);
  const [near, far] = swimRange(slots);
  const placed: SeaEntity[] = [];
  const c = SEA_LIFE.counts;
  const plan: [SeaKind, number][] = [
    ['kayak', c.kayaks],
    ['board', c.boards],
    ['rowboat', c.rowboats],
    ['floater', c.floaters],
    ['waver', c.wavers],
    ['swimmer', c.swimmers],
  ];
  const between = (band: readonly number[]): number => band[0]! + rnd() * (band[1]! - band[0]!);
  for (const [kind, full] of plan) {
    const want = Math.round(full * density);
    for (let n = 0; n < want; n++) {
      const boat = kind === 'kayak' || kind === 'board' || kind === 'rowboat';
      for (let attempt = 0; attempt < SEA_LIFE.tries; attempt++) {
        // Even spread: the n-th of a kind starts in its own slice of the coast, then wobbles.
        const z = near - ((n + rnd()) / want) * (near - far);
        const offset = boat ? between(SEA_LIFE.boatBand) : rnd() < 0.55 && kind !== 'floater' ? between(SEA_LIFE.innerBand) : between(SEA_LIFE.outerBand);
        const e: SeaEntity = {
          kind,
          x: shoreX(z) - offset,
          z,
          roam: boat ? 0.5 + rnd() * 0.5 : kind === 'waver' ? 0.03 : 0.15 + rnd() * 0.3,
          rate: boat ? 0.18 + rnd() * 0.12 : 0.35 + rnd() * 0.4,
          phase: rnd() * Math.PI * 2,
          tint: Math.floor(rnd() * (boat ? HULL_TINTS.length : SEA_TINTS.length)),
          scale: 0.9 + rnd() * 0.25,
        };
        if (seaSpotFree(e, obstacles, placed)) {
          placed.push(e);
          break;
        }
      }
    }
  }
  return placed;
}

/**
 * Whether an entity's whole roaming path is clear.
 * @param e - candidate
 * @param obstacles - landmarks and breakwaters
 * @param placed - entities already placed
 * @returns true if free
 */
function seaSpotFree(e: SeaEntity, obstacles: readonly Obstacle[], placed: readonly SeaEntity[]): boolean {
  const reach = e.roam + (e.kind === 'board' || e.kind === 'kayak' || e.kind === 'rowboat' ? 0.35 : 0.12);
  if (obstacles.some((o) => Math.hypot(o.x - e.x, o.z - e.z) < o.r + reach + SEA_LIFE.clearance)) return false;
  return !placed.some((p) => Math.hypot(p.x - e.x, p.z - e.z) < SEA_LIFE.minGap + reach + p.roam);
}

/**
 * Position and heading of something roaming along the shore.
 * @param e - the entity
 * @param t - seconds
 * @param out - receives x, z and the heading (radians around y; 0 faces +z)
 */
export function seaPose(e: SeaEntity, t: number, out: { x: number; z: number; heading: number }): void {
  const a = t * e.rate + e.phase;
  // A slow side drift on top of the swim along the shore keeps paths from being a straight line.
  const vz = Math.cos(a) * e.roam * e.rate;
  const vx = Math.cos(a * 0.6 + 1) * 0.06 * e.rate;
  out.x = e.x + Math.sin(a * 0.6 + 1) * 0.1;
  out.z = e.z + Math.sin(a) * e.roam;
  out.heading = e.kind === 'waver' ? Math.PI : Math.atan2(vx, vz);
}

// --- Street --------------------------------------------------------------------------------

/** Everything tunable about the people on the street. */
export const STREET_LIFE = {
  seed: 777,
  /** Sidewalk distance from the road's centre line (the kerb ends at 0.67; props start past 0.88). */
  lane: 0.74,
  /** Where a walker swings wide around a level token and its skirt. */
  padSwing: { extra: 0.3, near: 1.0, far: 1.7 },
  /** Spacing of the lane samples along the road. */
  step: 0.1,
  counts: { walkers: 24, cyclists: 3, scooters: 2, crossers: 4, queues: 4 },
  /** Dogs walk with the first walkers of the plain kind. */
  dogs: 3,
  /** Units per second. */
  walkSpeed: [0.16, 0.3],
  bikeSpeed: [0.8, 1.1],
  scooterSpeed: [0.55, 0.75],
  /** Length of the stretch a walker paces back and forth over. */
  paceLength: [2.2, 6],
  /** How far a queue stands from the road's centre (clear of the token skirt). */
  queueOffset: 1.15,
  /** The truck may be this close (in road units) before a crosser waits for it. */
  truckGate: 0.9,
  /** Seconds a crosser waits at each kerb. */
  crossWait: [1.5, 4],
  crossSpeed: 0.3,
} as const;

export const SHIRTS = ['#E34B3D', '#2EC5E6', '#FFC629', '#7BD389', '#F58AB0', '#FFFFFE', '#FF9F43', '#8E7CC3', '#2C6FB7'] as const;
export const TROUSERS = ['#2B2A3A', '#3F5D8A', '#6B4F3A', '#9AA0A8', '#4E7A5C'] as const;
export const FURS = ['#E8D2A6', '#8A5A33', '#2B2A3A', '#C99B63'] as const;

export type Accessory = 'none' | 'bag' | 'umbrella';
export type StreetKind = 'walker' | 'cyclist' | 'scooter';

/** The road resampled by distance, with a sidewalk lane on each side. */
export interface LaneTable {
  step: number;
  count: number;
  /** Road length. */
  length: number;
  /** Per sample: centre line x, z, ground height, unit tangent and unit side (right of travel). */
  x: Float32Array;
  z: Float32Array;
  y: Float32Array;
  tx: Float32Array;
  tz: Float32Array;
  nx: Float32Array;
  nz: Float32Array;
  /** Extra lateral swing around level tokens, per sample. */
  swing: Float32Array;
  /** Distance along the road of each pad. */
  padS: number[];
}

/** A point beside the road. */
export interface LanePoint {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
}

/**
 * Resample the road into a table of evenly spaced points with tangents, ground heights and the
 * extra swing walkers make around level tokens.
 * @param slots - pads
 * @param curve - road curve
 * @returns the table
 */
export function buildLanes(slots: readonly MapSlot[], curve: THREE.CatmullRomCurve3): LaneTable {
  const length = curve.getLength();
  const count = Math.floor(length / STREET_LIFE.step) + 1;
  const t = {
    step: STREET_LIFE.step,
    count,
    length: (count - 1) * STREET_LIFE.step,
    x: new Float32Array(count),
    z: new Float32Array(count),
    y: new Float32Array(count),
    tx: new Float32Array(count),
    tz: new Float32Array(count),
    nx: new Float32Array(count),
    nz: new Float32Array(count),
    swing: new Float32Array(count),
    padS: [] as number[],
  } satisfies LaneTable;
  const p = new THREE.Vector3();
  const d = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const u = Math.min(1, (i * STREET_LIFE.step) / length);
    curve.getPointAt(u, p);
    curve.getTangentAt(u, d);
    const len = Math.hypot(d.x, d.z) || 1;
    t.x[i] = p.x;
    t.z[i] = p.z;
    t.y[i] = heightAt(slots, p.z);
    t.tx[i] = d.x / len;
    t.tz[i] = d.z / len;
    // Right of travel when the road runs toward -z: (tz, -tx).
    t.nx[i] = d.z / len;
    t.nz[i] = -d.x / len;
  }
  const { extra, near, far } = STREET_LIFE.padSwing;
  for (let i = 0; i < count; i++) {
    let closest = Infinity;
    for (const s of slots) closest = Math.min(closest, Math.hypot(s.pos.x - t.x[i]!, s.pos.z - t.z[i]!));
    t.swing[i] = extra * (1 - THREE.MathUtils.smoothstep(closest, near, far));
  }
  for (const s of slots) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < count; i++) {
      const dd = Math.hypot(s.pos.x - t.x[i]!, s.pos.z - t.z[i]!);
      if (dd < bestD) {
        bestD = dd;
        best = i;
      }
    }
    t.padS.push(best * STREET_LIFE.step);
  }
  return t;
}

/**
 * A point on a sidewalk lane.
 * @param t - lane table
 * @param s - distance along the road
 * @param side - -1 or 1 for the two sidewalks, anything between to cross the road
 * @param out - receives the point and the road's tangent there
 */
export function lanePoint(t: LaneTable, s: number, side: number, out: LanePoint): void {
  const f = Math.min(Math.max(s / t.step, 0), t.count - 1);
  const i = Math.min(t.count - 2, Math.floor(f));
  const k = f - i;
  const lerp = (a: Float32Array): number => a[i]! + (a[i + 1]! - a[i]!) * k;
  // Swing out around tokens only on the sidewalk itself; crossing the road in the clear stays direct.
  const lateral = side * (STREET_LIFE.lane + (Math.abs(side) > 0.99 ? lerp(t.swing) : 0));
  out.x = lerp(t.x) + lerp(t.nx) * lateral;
  out.z = lerp(t.z) + lerp(t.nz) * lateral;
  out.y = lerp(t.y);
  out.tx = lerp(t.tx);
  out.tz = lerp(t.tz);
}

/** Someone on the street. */
export interface StreetFolk {
  kind: StreetKind;
  accessory: Accessory;
  /** Which sidewalk: -1 or 1. */
  side: -1 | 1;
  /** Where the pacing stretch starts and how long it is (0 stands still). */
  s0: number;
  length: number;
  speed: number;
  phase: number;
  shirt: number;
  trousers: number;
  scale: number;
  /** Index of the dog walking with this person, or -1. */
  dog: number;
}

/** A dog and its fur. */
export interface DogFolk {
  fur: number;
  owner: number;
}

/** Someone who crosses the road at a fixed point, waiting for the truck. */
export interface Crosser {
  /** Distance along the road of the crossing, and the walker index that crosses there. */
  s: number;
  folk: number;
}

/** Everyone on the street. */
export interface StreetLayout {
  folks: StreetFolk[];
  dogs: DogFolk[];
  crossers: Crosser[];
}

/**
 * Place walkers, riders, queues and crossers along the road.
 * @param t - lane table
 * @param density - 0..1, fewer on weak phones
 * @returns everyone on the street
 */
export function layoutStreet(t: LaneTable, density = 1): StreetLayout {
  const rnd = decoRandom(STREET_LIFE.seed);
  const c = STREET_LIFE.counts;
  const between = (r: readonly number[]): number => r[0]! + rnd() * (r[1]! - r[0]!);
  const folks: StreetFolk[] = [];
  const dogs: DogFolk[] = [];
  const crossers: Crosser[] = [];
  const base = (kind: StreetKind, side: -1 | 1): StreetFolk => ({
    kind,
    accessory: 'none',
    side,
    s0: 0,
    length: 0,
    speed: 0,
    phase: rnd() * 100,
    shirt: Math.floor(rnd() * SHIRTS.length),
    trousers: Math.floor(rnd() * TROUSERS.length),
    scale: 0.85 + rnd() * 0.35,
    dog: -1,
  });
  /** A pacing person: a stretch of road, spread evenly with a little jitter. */
  const pacer = (kind: StreetKind, i: number, n: number, speed: readonly number[], len: readonly number[]): StreetFolk => {
    const f = base(kind, i % 2 === 0 ? 1 : -1);
    f.length = between(len);
    f.s0 = Math.min(Math.max(((i + rnd() * 0.6) / n) * t.length, 0.4), t.length - f.length - 0.4);
    f.speed = between(speed);
    return f;
  };

  const walkers = Math.round(c.walkers * density);
  const accessories: Accessory[] = ['none', 'bag', 'none', 'umbrella', 'bag'];
  for (let i = 0; i < walkers; i++) {
    const f = pacer('walker', i, walkers, STREET_LIFE.walkSpeed, STREET_LIFE.paceLength);
    f.accessory = accessories[i % accessories.length]!;
    if (f.accessory === 'none' && dogs.length < Math.round(STREET_LIFE.dogs * density)) {
      f.dog = dogs.length;
      dogs.push({ fur: Math.floor(rnd() * FURS.length), owner: folks.length });
    }
    folks.push(f);
  }
  for (let i = 0; i < Math.round(c.cyclists * density); i++) folks.push(pacer('cyclist', i, c.cyclists, STREET_LIFE.bikeSpeed, [6, 9]));
  for (let i = 0; i < Math.round(c.scooters * density); i++) folks.push(pacer('scooter', i + 1, c.scooters + 1, STREET_LIFE.scooterSpeed, [4, 6]));

  // Queues stand beside every other pad, as if waiting for the truck: two or three, facing it.
  const pads = t.padS.length;
  const queues = Math.round(c.queues * density);
  for (let q = 0; q < queues; q++) {
    const pad = Math.min(pads - 1, 1 + q * 3);
    const people = 2 + (q % 2);
    for (let k = 0; k < people; k++) {
      const f = base('walker', 1);
      f.side = q % 2 === 0 ? 1 : -1;
      f.s0 = t.padS[pad]! - 0.2 + k * 0.26;
      f.length = 0;
      f.accessory = k === 1 ? 'umbrella' : k === 2 ? 'bag' : 'none';
      folks.push(f);
    }
  }

  // Crossers: stand at mid-gaps, away from pads where the truck stops.
  const crossN = Math.round(c.crossers * density);
  for (let k = 0; k < crossN; k++) {
    const gap = Math.min(pads - 2, 1 + k * 3);
    const f = base('walker', 1);
    f.s0 = (t.padS[gap]! + t.padS[gap + 1]!) / 2;
    f.accessory = k % 2 === 0 ? 'bag' : 'none';
    crossers.push({ s: f.s0, folk: folks.length });
    folks.push(f);
  }
  return { folks, dogs, crossers };
}

/**
 * Where a pacer is along its stretch: it walks to one end, turns round and walks back, for ever.
 * Closed form in time, so no state is needed.
 * @param t - seconds
 * @param f - the person
 * @returns distance along the road and the direction (1 = increasing s, -1 = back)
 */
export function pace(t: number, f: Pick<StreetFolk, 's0' | 'length' | 'speed' | 'phase'>): { s: number; dir: 1 | -1 } {
  if (f.length <= 0 || f.speed <= 0) return { s: f.s0, dir: 1 };
  const loop = f.length * 2;
  const u = (((f.phase + t * f.speed) % loop) + loop) % loop;
  return u < f.length ? { s: f.s0 + u, dir: 1 } : { s: f.s0 + loop - u, dir: -1 };
}

/**
 * Pad-unit position of the truck as a distance along the road, for crossers to give way to.
 * @param t - lane table
 * @param at - truck position in pad units (fractions lie between pads)
 * @returns distance along the road
 */
export function truckDistance(t: LaneTable, at: number): number {
  const i = Math.min(Math.max(Math.floor(at), 0), t.padS.length - 1);
  const j = Math.min(i + 1, t.padS.length - 1);
  return t.padS[i]! + (t.padS[j]! - t.padS[i]!) * Math.min(Math.max(at - i, 0), 1);
}

/** A crosser's state: -1 and 1 are the two kerbs, between them it is on the road. */
export interface CrossState {
  /** Where across the road: -1 (one kerb) to 1 (the other). */
  u: number;
  dir: 1 | -1;
  /** Seconds left waiting at a kerb. */
  wait: number;
}

/**
 * Advance a crosser: it waits at each kerb, then crosses at walking pace, unless the truck is
 * close to the crossing and the crosser is still at the kerb, in which case it keeps waiting. One
 * already on the road hurries on, so it never stands in the truck's way.
 * @param c - the state (mutated)
 * @param dt - seconds
 * @param gapToTruck - distance along the road between the crossing and the truck
 * @param nextWait - seconds to wait at the next kerb
 */
export function stepCrosser(c: CrossState, dt: number, gapToTruck: number, nextWait: number): void {
  if (c.wait > 0) {
    c.wait -= dt;
    return;
  }
  const onRoad = Math.abs(c.u) < 0.98;
  if (!onRoad && gapToTruck < STREET_LIFE.truckGate) return;
  const hurry = onRoad && gapToTruck < STREET_LIFE.truckGate ? 2.5 : 1;
  c.u += (c.dir * STREET_LIFE.crossSpeed * hurry * dt) / STREET_LIFE.lane;
  if (c.u * c.dir >= 1) {
    c.u = c.dir;
    c.dir = c.dir === 1 ? -1 : 1;
    c.wait = nextWait;
  }
}
