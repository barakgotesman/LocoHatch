import * as THREE from 'three';
import { DISTRICTS, LEVELS } from '@loco/shared';

/**
 * Region ids the map ships a look and a dresser for. The list is open-ended: a district in
 * `content/districts.ts` may name any region id; one without a look here draws with the fallback
 * look and no props (see FALLBACK_LOOK, and DRESSERS in props.ts).
 */
export const REGION = { office: 'office', beach: 'beach', whiteCity: 'whiteCity', market: 'market', festival: 'festival' } as const;
/** A region id (open-ended, so adding a district needs no enum edit). */
export type RegionKind = string;

/** How a token's number face is drawn: a coin, or a Tel Aviv street-sign plate. */
export type PadStyle = 'coin' | 'sign';

/** Ground, token and trim look of a region. Presentation only: rules never read this. */
export interface RegionLook {
  /** Inland ground color. */
  top: string;
  /** Width of the sand strip between the water and the promenade; 0 gives a stone quay. */
  sand: number;
  /** Ground height; the old town sits on a rise. */
  height: number;
  /** Token body color for the stop's levels. */
  pad: string;
  /** Accent for gates and trims. */
  accent: string;
  /** Token face style. */
  padStyle: PadStyle;
}

/** Looks of the shipped regions, by region id. */
export const REGION_LOOKS: Readonly<Record<string, RegionLook>> = {
  [REGION.office]: { top: '#D9CFBA', sand: 0.95, height: 0, pad: '#F26B3A', accent: '#1D2B4F', padStyle: 'coin' },
  [REGION.beach]: { top: '#EBD3A0', sand: 2.3, height: -0.05, pad: '#2BB7C4', accent: '#D8392F', padStyle: 'coin' },
  [REGION.whiteCity]: { top: '#ECE7DC', sand: 0.7, height: 0.02, pad: '#2F63A8', accent: '#F2B93B', padStyle: 'sign' },
  [REGION.market]: { top: '#C9B295', sand: 0.5, height: 0.06, pad: '#D8392F', accent: '#2C6FB7', padStyle: 'coin' },
  [REGION.festival]: { top: '#D9B177', sand: 0, height: 0.42, pad: '#FF8A65', accent: '#1D2B4F', padStyle: 'coin' },
};

/** Look of a region id nobody has dressed yet: plain paving, a neutral token. */
export const FALLBACK_LOOK: RegionLook = { top: '#D9CFBA', sand: 0.7, height: 0, pad: '#8A93B8', accent: '#1D2B4F', padStyle: 'coin' };

/** One stop of the road trip (spec section 4), built from a district. Presentation only. */
export interface MapStop extends RegionLook {
  region: RegionKind;
  /** Number of level slots in this stop. */
  levels: number;
  /** Id of the district it shows. */
  district: string;
}

/**
 * The stops, one per district of content/districts.ts, in road order: the office park, the city
 * beach, the White City, the open-air market and the old port town. Slots whose level does not
 * exist yet are "coming soon" and always stay under clouds.
 */
export const STOPS: readonly MapStop[] = DISTRICTS.map((d) => ({
  region: d.region,
  levels: d.levelIds.length,
  district: d.id,
  ...(REGION_LOOKS[d.region] ?? FALLBACK_LOOK),
}));

/** Total pads on the map. */
export const SLOT_COUNT = STOPS.reduce((n, s) => n + s.levels, 0);
/** Distance between consecutive pads along -z. */
export const PAD_SPACING = 2.7;
/** How far the road swings left and right of its centre line. */
const ROAD_SWING = 1.4;
/** The road runs a little inland, so the sea has room on the left of the screen. */
const ROAD_CENTRE_X = 0.3;
/** Sea level. */
export const WATER_Y = -0.24;
/** Land extends this far before the first pad and after the last. */
export const GROUND_MARGIN = 10;
/** Half length of the slope between two regions of different height. */
const RAMP_HALF = 1.1;

/**
 * Near and far z of each region, split halfway between the regions' outer pads.
 * @param slots - pads
 * @returns one [zNear, zFar] pair per stop (zNear > zFar, the road climbs toward -z)
 */
export function regionSpans(slots: readonly MapSlot[]): [number, number][] {
  const spans: [number, number][] = [];
  let first = 0;
  STOPS.forEach((stop, si) => {
    const last = first + stop.levels - 1;
    const near = si === 0 ? slots[first]!.pos.z + GROUND_MARGIN : (slots[first - 1]!.pos.z + slots[first]!.pos.z) / 2;
    const far = si === STOPS.length - 1 ? slots[last]!.pos.z - GROUND_MARGIN : (slots[last]!.pos.z + slots[last + 1]!.pos.z) / 2;
    spans.push([near, far]);
    first = last + 1;
  });
  return spans;
}

/**
 * A per-stop number read at a point along the coast, easing from one region into the next.
 * @param slots - pads
 * @param z - world z
 * @param read - value of one stop
 * @returns blended value
 */
export function blendStops(slots: readonly MapSlot[], z: number, read: (s: MapStop) => number): number {
  const spans = regionSpans(slots);
  let value = read(STOPS[0]!);
  for (let i = 1; i < spans.length; i++) {
    const edge = spans[i]![0];
    const t = THREE.MathUtils.smoothstep(edge + RAMP_HALF - z, 0, RAMP_HALF * 2);
    value = THREE.MathUtils.lerp(value, read(STOPS[i]!), t);
  }
  return value;
}

/**
 * Ground height under a point of the road.
 * @param slots - pads
 * @param z - world z
 * @returns height
 */
export function heightAt(slots: readonly MapSlot[], z: number): number {
  return blendStops(slots, z, (s) => s.height);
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
 * The level of a district slot, or null while that level is not built yet.
 * @param stop - index into STOPS
 * @param i - slot within the district
 * @returns level id or null
 */
function districtLevelId(stop: number, i: number): string | null {
  const id = DISTRICTS[stop]?.levelIds[i];
  return id !== undefined && Object.hasOwn(LEVELS, id) ? id : null;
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
      const x = ROAD_CENTRE_X + Math.sin(index * 0.95 + 0.3) * ROAD_SWING;
      slots.push({ index, levelId: districtLevelId(stopIndex, i), stop: stopIndex, pos: new THREE.Vector3(x, stop.height, -index * PAD_SPACING) });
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
