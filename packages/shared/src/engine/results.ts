import { MAX_AWARDS_PER_CHEF, MAX_SOLO_HIGHLIGHTS } from '../content/awards.js';
import type { AwardDef, AwardResult } from '../content/awards.js';
import type { LevelDef } from '../content/types.js';
import type { ChefStats } from './types.js';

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

/**
 * Decide the end-of-level awards from the per-chef tallies. Pure and deterministic: same stats
 * and definitions give the same answer, in definition order.
 *
 * Team (2+ chefs): an award goes to the chef with the most of its stat when they reach `min` and
 * lead the runner-up by at least `lead`. A tie for the lead gives nobody the award. A chef takes
 * at most MAX_AWARDS_PER_CHEF; once capped, their later awards are skipped, not passed on.
 * A stat missing from every chef (e.g. fires before fire exists) never awards.
 *
 * Solo (1 chef): only awards with `needsTeam: false` apply, as personal highlights when the stat reaches
 * `min`, capped at MAX_SOLO_HIGHLIGHTS. No comparison is possible, so no leads or ties.
 * @param stats - per-chef tallies, index = seat
 * @param defs - award definitions, priority order
 * @returns the awards given, each with the winning seat
 */
export function computeAwards(stats: readonly ChefStats[], defs: readonly AwardDef[]): AwardResult[] {
  const out: AwardResult[] = [];
  if (stats.length === 0) return out;
  const solo = stats.length === 1;
  const taken = new Array<number>(stats.length).fill(0);

  for (const def of defs) {
    if (solo && def.needsTeam) continue;
    if (solo && out.length >= MAX_SOLO_HIGHLIGHTS) break;

    let best = -1;
    let bestValue = Number.NEGATIVE_INFINITY;
    let runnerUp = 0;
    for (let seat = 0; seat < stats.length; seat += 1) {
      const value = stats[seat]?.[def.stat];
      if (value === undefined) continue;
      if (value > bestValue) {
        if (best >= 0) runnerUp = bestValue;
        best = seat;
        bestValue = value;
      } else if (value > runnerUp) {
        runnerUp = value;
      }
    }
    if (best < 0 || bestValue < def.min) continue;
    if (!solo && bestValue - runnerUp < def.lead) continue;
    if (!solo && (taken[best] ?? 0) >= MAX_AWARDS_PER_CHEF) continue;
    taken[best] = (taken[best] ?? 0) + 1;
    out.push({ id: def.id, seat: best });
  }
  return out;
}
