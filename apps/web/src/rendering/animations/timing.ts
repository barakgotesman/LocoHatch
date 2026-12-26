/**
 * Animation timings and easing curves. Pure: no React, no Three.js, no clocks, so every curve is
 * unit tested. All durations are milliseconds and deliberately short: an animation answers a tap,
 * it never makes the player wait (input is not delayed by any of these).
 */

/** Durations of the one-shot animations. */
export const MS = {
  /** Item arcing from a station to the hands, or back. */
  flight: 190,
  /** Squash after something lands. */
  squash: 170,
  /** Chef leaning in to grab or put down. */
  reach: 220,
  /** Head shake for a refused action. */
  shake: 320,
  /** Chef keeps facing the station it just used. */
  face: 450,
  /** One knife stroke. */
  chop: 220,
  /** Patty flip when it is done. */
  flip: 380,
  /** Fry basket dipping into the oil. */
  dip: 320,
  /** Burnt food shuddering. */
  shudder: 500,
  /** Served plate sliding out of the hatch. */
  slide: 420,
  /** New customer stepping up. */
  arrive: 300,
  /** Served or fed-up customer leaving. */
  leave: 900,
} as const;

/**
 * Clamp to 0..1.
 * @param t - any number
 * @returns the clamped value
 */
export function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

/**
 * Fraction of a one-shot animation that has elapsed.
 * @param now - current time in ms
 * @param start - when it began
 * @param duration - its length; zero counts as already finished
 * @returns 0..1
 */
export function progress(now: number, start: number, duration: number): number {
  return duration <= 0 ? 1 : clamp01((now - start) / duration);
}

/**
 * Fast start, soft landing.
 * @param t - 0..1
 * @returns eased 0..1
 */
export function easeOut(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

/**
 * A bump: 0 at both ends, 1 in the middle.
 * @param t - 0..1
 * @returns 0..1
 */
export function bump(t: number): number {
  return t <= 0 || t >= 1 ? 0 : Math.sin(t * Math.PI);
}

/**
 * Vertical scale of something that just landed: flattens, rebounds a little, settles at 1.
 * @param t - 0..1 through the squash
 * @param amount - how deep the first squash is
 * @returns y scale (1 at both ends)
 */
export function squashY(t: number, amount = 0.3): number {
  if (t <= 0 || t >= 1) return 1;
  return 1 - amount * Math.sin(t * Math.PI * 2) * (1 - t);
}

/**
 * Horizontal scale that roughly keeps volume for a vertical scale.
 * @param y - y scale
 * @returns x and z scale
 */
export function stretchXZ(y: number): number {
  return 1 + (1 - y) * 0.6;
}

/**
 * Height added by an arc on top of the straight line between start and end.
 * @param t - 0..1 along the flight
 * @param height - peak height
 * @returns extra height
 */
export function arcLift(t: number, height: number): number {
  const u = clamp01(t);
  return 4 * height * u * (1 - u);
}

/**
 * Knife height through repeated strokes: a slow raise and a quick drop.
 * @param now - time in ms
 * @returns 0 (on the board) .. 1 (raised)
 */
export function knifeHeight(now: number): number {
  const phase = (now % MS.chop) / MS.chop;
  return phase < 0.7 ? easeOut(phase / 0.7) : 1 - (phase - 0.7) / 0.3;
}
