import type { LevelDef } from '../content/types.js';

/**
 * Stars earned for a score.
 * @param level - level definition holding the thresholds
 * @param score - final score
 * @returns 0 to 3
 */
export function starsFor(level: LevelDef, score: number): number {
  return level.starScores.filter((threshold) => score >= threshold).length;
}

/**
 * Points still needed for the next star, for the "so close" results screen.
 * @param level - level definition
 * @param score - final score
 * @returns the gap, or null when all three stars are earned
 */
export function gapToNextStar(level: LevelDef, score: number): number | null {
  const next = level.starScores.find((threshold) => score < threshold);
  return next === undefined ? null : next - score;
}
