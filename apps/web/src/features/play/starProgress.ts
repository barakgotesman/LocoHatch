/**
 * Pure layout maths for the in-level star meter. Which stars are earned stays in the engine
 * (`starsFor`); this only turns thresholds into positions on a bar.
 */

/** Look of the star meter. Presentation numbers only; the thresholds come from the level. */
export const STAR_METER = {
  /** Width of the plate in px. */
  widthPx: 176,
  /** Star mark size in px (the meter is display only, not a touch target). */
  starPx: 22,
  /** Bar thickness in px. */
  barPx: 8,
  /** Seconds the earned-star pop takes. */
  popSec: 0.45,
  /** Scale an earned star starts its pop from. */
  popFrom: 2.2,
} as const;

/** The three star thresholds of a level, ascending. */
export type StarThresholds = readonly [number, number, number];

/**
 * Where each star mark sits along the bar, as a fraction 0..1 of the bar's length. The bar runs
 * from 0 to the third threshold, so the third star is always at the far end.
 * @param thresholds - the level's star scores
 * @returns one fraction per star; all 1 when the top threshold is not positive
 */
export function markFractions(thresholds: StarThresholds): [number, number, number] {
  const top = thresholds[2];
  if (top <= 0) return [1, 1, 1];
  const at = (t: number): number => Math.max(0, Math.min(1, t / top));
  return [at(thresholds[0]), at(thresholds[1]), at(thresholds[2])];
}

/**
 * How full the bar is, clamped so a score past the third star just shows a full bar.
 * @param score - current shared score
 * @param thresholds - the level's star scores
 * @returns fraction 0..1
 */
export function fillFraction(score: number, thresholds: StarThresholds): number {
  const top = thresholds[2];
  if (top <= 0) return score > 0 ? 1 : 0;
  return Math.max(0, Math.min(1, score / top));
}

/**
 * Accessible name of the meter.
 * @param score - current score
 * @param stars - stars earned
 * @returns e.g. "Score 1200, 2 of 3 stars"
 */
export function meterLabel(score: number, stars: number): string {
  return `Score ${score}, ${stars} of 3 stars`;
}
