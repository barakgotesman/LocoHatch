/**
 * Pure pathing for the map: where along the road a tap lands, and whether the truck may go there.
 * Free of Three.js and React so it is easy to test. Positions are in "pad units": 0 is the first
 * level's pad, 1 the second, and fractions lie between them along the road.
 */

/** A point on the ground plane (world x and z). */
export interface Point2 {
  x: number;
  z: number;
}

/** Where the truck is going: a road position, and the level when that position is a pad. */
export interface MapTarget {
  at: number;
  levelId: string | null;
}

// --- Tunables (presentation only) ---------------------------------------------------------
/** A tap within this many pad units of a pad counts as a tap on the pad (snaps to it). */
export const SNAP_PADS = 0.3;
/** A ground tap further than this (world units) from the road is ignored, so a stray tap on the sea does nothing. */
export const MAX_TAP_DISTANCE = 2.4;
/** Road samples per pad gap when projecting a tap onto the road. */
export const SAMPLES_PER_PAD = 12;

/** What a tap on the map means. */
export type TapOutcome =
  /** Drive to this target. */
  | { kind: 'drive'; target: MapTarget }
  /** The tap was on or beyond a locked pad: shake that slot and stay put. */
  | { kind: 'locked'; slot: number };

/**
 * Closest point of the road to a tap, by projecting onto the sampled road polyline.
 * @param samples - road points at evenly spaced positions: sample i lies at `i / samplesPerPad` pad units
 * @param samplesPerPad - sampling density used to build `samples`
 * @param p - the tapped ground point
 * @returns the road position and how far the tap was from the road; null when there are no samples
 */
export function nearestRoadPosition(samples: readonly Point2[], samplesPerPad: number, p: Point2): { at: number; distance: number } | null {
  if (samples.length === 0) return null;
  if (samples.length === 1) return { at: 0, distance: Math.hypot(p.x - samples[0]!.x, p.z - samples[0]!.z) };
  let best = { at: 0, distance: Infinity };
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i]!;
    const b = samples[i + 1]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    // Where along this segment the tap projects, kept within the segment.
    const u = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2));
    const distance = Math.hypot(p.x - (a.x + dx * u), p.z - (a.z + dz * u));
    if (distance < best.distance) best = { at: (i + u) / samplesPerPad, distance };
  }
  return best;
}

/**
 * How many levels from the first are open. Levels open in campaign order, so the open ones form a
 * prefix; anything after the first locked level is out of reach even if listed as open.
 * @param order - level ids in campaign order
 * @param open - open level ids
 * @returns the number of reachable pads
 */
export function reachableCount(order: readonly string[], open: ReadonlySet<string>): number {
  const firstLocked = order.findIndex((id) => !open.has(id));
  return firstLocked < 0 ? order.length : firstLocked;
}

/**
 * Decide what a tap at a road position means: drive to a pad, drive to a spot, or "locked".
 * @param at - road position of the tap, in pad units
 * @param order - level id of each pad in campaign order (pads past its end are "coming soon")
 * @param reachable - pads from the first that are open (see reachableCount)
 * @param slotCount - total pads on the map, including "coming soon" ones
 * @returns the outcome
 */
export function resolveTap(at: number, order: readonly string[], reachable: number, slotCount: number): TapOutcome {
  const clamped = Math.min(Math.max(at, 0), slotCount - 1);
  const nearest = Math.round(clamped);
  if (Math.abs(clamped - nearest) <= SNAP_PADS) {
    const levelId = order[nearest];
    return nearest < reachable && levelId !== undefined ? { kind: 'drive', target: { at: nearest, levelId } } : { kind: 'locked', slot: nearest };
  }
  // Between pads: fine while inside the open stretch, locked once it passes the last open pad.
  if (clamped > reachable - 1) return { kind: 'locked', slot: Math.min(Math.ceil(clamped), slotCount - 1) };
  return { kind: 'drive', target: { at: Math.round(clamped * 100) / 100, levelId: null } };
}

/**
 * Whether a target is the pad of a level (so arriving there opens the level card).
 * @param target - the target
 * @returns the level id when the truck is parked on a pad, else null
 */
export function padOf(target: MapTarget): string | null {
  return Number.isInteger(target.at) ? target.levelId : null;
}
