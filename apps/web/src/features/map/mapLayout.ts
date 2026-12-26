import * as THREE from 'three';
import { LEVEL_ORDER } from '@loco/shared';
import type { Progress } from '../../storage/progress';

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

/** Dev-only URL switch that opens every level, for phone testing. */
export const UNLOCK_PARAM = 'unlock';
export const UNLOCK_ALL = 'all';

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

/**
 * Whether the dev-only "open everything" switch is on.
 * @returns true only in dev builds with ?unlock=all
 */
function unlockAllRequested(): boolean {
  return import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get(UNLOCK_PARAM) === UNLOCK_ALL;
}

/**
 * Open levels: the first is always open; each next one opens once the previous has a star.
 * @param progress - saved progress
 * @returns ids of open levels
 */
export function unlockedLevels(progress: Progress): Set<string> {
  const open = new Set<string>();
  const all = unlockAllRequested();
  LEVEL_ORDER.forEach((id, i) => {
    const prev = LEVEL_ORDER[i - 1];
    if (i === 0 || all || (prev !== undefined && (progress.levels[prev]?.stars ?? 0) > 0)) open.add(id);
  });
  return open;
}

/**
 * Where the truck parks: the furthest open level without a star, else the furthest open level.
 * @param progress - saved progress
 * @param open - open level ids
 * @returns a level id
 */
export function currentLevel(progress: Progress, open: Set<string>): string {
  const openInOrder = LEVEL_ORDER.filter((id) => open.has(id));
  return openInOrder.find((id) => (progress.levels[id]?.stars ?? 0) === 0) ?? openInOrder.at(-1) ?? LEVEL_ORDER[0]!;
}

/**
 * 1-based level number shown to the player, from campaign order.
 * @param levelId - level id
 * @returns the number, or 0 if unknown
 */
export function levelNumber(levelId: string): number {
  return LEVEL_ORDER.indexOf(levelId) + 1;
}
