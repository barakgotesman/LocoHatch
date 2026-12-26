import * as THREE from 'three';
import { LEVEL_ORDER } from '@loco/shared';
import { GROUND } from './mapMaterials';
import type { GroundKind } from './mapMaterials';

/** Region identities; each one has its own props in props.ts. */
export const REGION = { office: 'office', beach: 'beach', market: 'market', festival: 'festival' } as const;
export type RegionKind = (typeof REGION)[keyof typeof REGION];

/** One stop of the road trip (spec section 4). Presentation only: rules never read this. */
export interface MapStop {
  region: RegionKind;
  /** Arch sign over the road at the region entrance, drawn as an emoji (no text). */
  sign: string;
  /** Number of level slots in this stop. */
  levels: number;
  /** Ground pattern (see mapMaterials). */
  ground: GroundKind;
  /** Ground top color. */
  top: string;
  /** Lighter bevel lip around the top edge. */
  lip: string;
  /** Cliff strata from top to bottom. */
  strata: readonly [string, string, string];
  /** Height of the region's plateau; steps between regions make the diorama read as terrain. */
  height: number;
  /** Token body color for the stop's levels. */
  pad: string;
  /** Accent for arches, bunting and trims. */
  accent: string;
}

/**
 * The four stops. Slot counts follow the spec's campaign table; slots beyond LEVEL_ORDER are
 * "coming soon" and always stay under clouds.
 */
export const STOPS: readonly MapStop[] = [
  { region: REGION.office, sign: '🏢', levels: 4, ground: GROUND.lawn, top: '#7DD957', lip: '#A6EC6E', strata: ['#C98A4B', '#A8693A', '#8A5A3C'], height: 0, pad: '#FFB72B', accent: '#2F7BFF' },
  { region: REGION.beach, sign: '🏖️', levels: 4, ground: GROUND.sand, top: '#FFE19A', lip: '#FFF0C4', strata: ['#F2BE6E', '#E09A55', '#C77C48'], height: -0.28, pad: '#2EC5E6', accent: '#FF5E7E' },
  { region: REGION.market, sign: '🏮', levels: 3, ground: GROUND.cobble, top: '#8A73E0', lip: '#AE9BF5', strata: ['#6A54C2', '#55409F', '#433284'], height: 0.22, pad: '#FF7A45', accent: '#FFCB3D' },
  { region: REGION.festival, sign: '🎡', levels: 1, ground: GROUND.meadow, top: '#62E0B0', lip: '#9BF2CF', strata: ['#3FBF95', '#2E9E86', '#2A7F7A'], height: 0.46, pad: '#C66BFF', accent: '#FF4FA0' },
];

/** Total pads on the map. */
export const SLOT_COUNT = STOPS.reduce((n, s) => n + s.levels, 0);
/** Distance between consecutive pads along -z. */
export const PAD_SPACING = 2.7;
/** How far the road swings left and right. */
const ROAD_SWING = 1.9;
/** Level of the sea around the islands. */
export const WATER_Y = -0.8;
/** Ground extends this far before the first pad and after the last. */
export const GROUND_MARGIN = 7;
/** Width of the water channel between two regions (the road crosses it on a bridge). */
export const CHANNEL = 0.9;

/**
 * Near and far z of each region's island, split halfway between the regions' outer pads.
 * @param slots - pads
 * @returns one [zNear, zFar] pair per stop (zNear > zFar, the road climbs toward -z)
 */
export function regionSpans(slots: readonly MapSlot[]): [number, number][] {
  const spans: [number, number][] = [];
  let first = 0;
  STOPS.forEach((stop, si) => {
    const last = first + stop.levels - 1;
    const near = si === 0 ? slots[first]!.pos.z + GROUND_MARGIN : (slots[first - 1]!.pos.z + slots[first]!.pos.z) / 2 - CHANNEL / 2;
    const far = si === STOPS.length - 1 ? slots[last]!.pos.z - GROUND_MARGIN : (slots[last]!.pos.z + slots[last + 1]!.pos.z) / 2 + CHANNEL / 2;
    spans.push([near, far]);
    first = last + 1;
  });
  return spans;
}

/**
 * Ground height under a point of the road: the region plateau, easing across a channel's bridge.
 * @param slots - pads
 * @param z - world z
 * @returns height
 */
export function heightAt(slots: readonly MapSlot[], z: number): number {
  const spans = regionSpans(slots);
  for (let i = 0; i < spans.length; i++) {
    const [near, far] = spans[i]!;
    if (z <= near && z >= far) return STOPS[i]!.height;
    const next = spans[i + 1];
    if (next && z < far && z > next[0]) {
      // Over the water: a smooth ramp from one plateau to the next.
      const t = THREE.MathUtils.smoothstep((far - z) / (far - next[0]), 0, 1);
      return THREE.MathUtils.lerp(STOPS[i]!.height, STOPS[i + 1]!.height, t);
    }
  }
  return z > spans[0]![0] ? STOPS[0]!.height : STOPS.at(-1)!.height;
}

/** One pad on the map. */
export interface MapSlot {
  /** Position along the road, 0 = first. */
  index: number;
  /** Level played from this pad, or null for a "coming soon" slot. */
  levelId: string | null;
  /** Index into STOPS. */
  stop: number;
  pos: THREE.Vector3;
}

/**
 * Lay out every slot on a winding road climbing toward -z (up the screen). Deterministic, so
 * the map looks the same on every visit.
 * @returns one slot per pad, in campaign order
 */
export function buildSlots(): MapSlot[] {
  const slots: MapSlot[] = [];
  let index = 0;
  STOPS.forEach((stop, stopIndex) => {
    for (let i = 0; i < stop.levels; i++, index++) {
      const x = Math.sin(index * 0.95 + 0.3) * ROAD_SWING;
      slots.push({ index, levelId: LEVEL_ORDER[index] ?? null, stop: stopIndex, pos: new THREE.Vector3(x, stop.height, -index * PAD_SPACING) });
    }
  });
  return slots;
}

/**
 * The road through every pad. A Catmull-Rom curve passes through its control points, so
 * getPoint(padT(i)) lands exactly on pad i (up to arc-length spacing, see padT).
 * @param slots - pads in order
 * @returns the road curve
 */
export function buildRoad(slots: readonly MapSlot[]): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3(slots.map((s) => s.pos.clone()), false, 'catmullrom', 0.5);
}

/**
 * Curve parameter of a pad. Uses getPoint's raw parameter (not arc length), which is what
 * passes exactly through control point i.
 * @param index - pad index
 * @returns parameter in [0, 1]
 */
export function padT(index: number): number {
  return SLOT_COUNT > 1 ? index / (SLOT_COUNT - 1) : 0;
}

// Unlock rules live in a Three.js-free module so the app shell can use them without pulling the
// 3D chunk into the first download; re-exported here for the map's own files.
export { UNLOCK_ALL, UNLOCK_PARAM, currentLevel, levelNumber, unlockedLevels } from './unlocks';
