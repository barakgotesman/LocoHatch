/**
 * Forgiving taps. A tap that lands on bare floor right next to a station is almost always meant
 * for that station (a tall block is drawn over the floor behind it, and fingers are bigger than
 * a 40 px tile). This is the screen-space picking rule, kept pure so it can be tested; the Scene
 * only projects the stations and sends the resulting intent.
 */

/** Tunables, in CSS pixels. */
export const TAP_PICK = {
  /** Every station is treated as at least this big on screen (the 44 pt touch-target rule). */
  minTargetPx: 44,
  /**
   * Extra reach around that target. Kept small on purpose: the next tile's centre is a whole tile
   * (about 40-55 px) away, so a tap meant for walking to a free tile beside a station stays a walk.
   */
  slackPx: 10,
};

/** A station as seen on screen: its centre and the size of its projected box. */
export interface TapTarget {
  /** Station id. */
  id: string;
  /** Screen x of the centre. */
  cx: number;
  /** Screen y of the centre. */
  cy: number;
  /** Projected width of the station's box. */
  w: number;
  /** Projected height of the station's box. */
  h: number;
}

/**
 * Which station, if any, a tap on bare floor should count as.
 * Each target is grown to at least `minTargetPx` and then by `slackPx`; a tap inside several
 * grown targets goes to the one whose centre is nearest. Taps outside every target return null,
 * so floor taps meant for walking are never swallowed.
 * @param tap - tap position in screen pixels
 * @param targets - stations projected to the screen
 * @param opts - tunables (defaults to TAP_PICK)
 * @returns the station id, or null for a plain floor tap
 */
export function pickStationNearTap(
  tap: { x: number; y: number },
  targets: readonly TapTarget[],
  opts: Readonly<typeof TAP_PICK> = TAP_PICK,
): string | null {
  let best: string | null = null;
  let bestDist = Infinity;
  for (const t of targets) {
    const halfW = Math.max(t.w, opts.minTargetPx) / 2 + opts.slackPx;
    const halfH = Math.max(t.h, opts.minTargetPx) / 2 + opts.slackPx;
    const dx = Math.abs(tap.x - t.cx);
    const dy = Math.abs(tap.y - t.cy);
    if (dx > halfW || dy > halfH) continue;
    const d = Math.hypot(dx, dy);
    if (d < bestDist) {
      bestDist = d;
      best = t.id;
    }
  }
  return best;
}
