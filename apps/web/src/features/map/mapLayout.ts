import * as THREE from 'three';
import { LEVEL_ORDER } from '@loco/shared';

/** Roadside prop kinds, one per stop of the road trip. */
export const MAP_PROP = {
  tree: 'tree',
  umbrella: 'umbrella',
  lantern: 'lantern',
  flag: 'flag',
} as const;
export type MapPropKind = (typeof MAP_PROP)[keyof typeof MAP_PROP];

/** One stop of the road trip (spec section 4). Presentation only: rules never read this. */
export interface MapStop {
  /** Roadside sign, drawn as an emoji sprite (no text). */
  sign: string;
  /** Number of level slots in this stop. */
  levels: number;
  /** Ground color of this stretch of road. */
  ground: string;
  /** Pad color for the stop's levels. */
  pad: string;
  /** Instanced decoration along the road. */
  prop: MapPropKind;
}

/**
 * The four stops. Slot counts follow the spec's campaign table; slots beyond LEVEL_ORDER are
 * "coming soon" and always stay under clouds.
 */
export const STOPS: readonly MapStop[] = [
  { sign: '🏢', levels: 4, ground: '#86C66B', pad: '#FFC857', prop: MAP_PROP.tree },
  { sign: '🏖️', levels: 4, ground: '#F2D59B', pad: '#4DC3D9', prop: MAP_PROP.umbrella },
  { sign: '🏮', levels: 3, ground: '#4A3F7A', pad: '#FF7A59', prop: MAP_PROP.lantern },
  { sign: '🎡', levels: 1, ground: '#E99BC0', pad: '#B57BFF', prop: MAP_PROP.flag },
];

/** Total pads on the map. */
export const SLOT_COUNT = STOPS.reduce((n, s) => n + s.levels, 0);
/** Distance between consecutive pads along -z. */
export const PAD_SPACING = 2.7;
/** How far the road swings left and right. */
const ROAD_SWING = 2.1;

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
      slots.push({ index, levelId: LEVEL_ORDER[index] ?? null, stop: stopIndex, pos: new THREE.Vector3(x, 0, -index * PAD_SPACING) });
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
