import { RECIPES } from './recipes.js';
import type { LevelDef } from './types.js';

/**
 * Tunables of combo tickets (a ticket asking for 2-3 dishes). Levels choose the bundles and the
 * chance through `LevelDef.combos`; the numbers here are shared by every level.
 */
export const COMBO_TUNING = {
  /** Flat points paid once, when the last part is served, indexed by number of parts. */
  finishBonus: { 2: 40, 3: 90 } as Record<number, number>,
  /** Multiplier on the level's patience for ONE shared timer, indexed by number of parts. */
  patienceMult: { 2: 1.7, 3: 2.3 } as Record<number, number>,
  /** Fewest and most parts a combo may have. */
  minParts: 2,
  maxParts: 3,
} as const;

/**
 * Bonus for finishing every part of a combo.
 * @param parts - number of parts
 * @returns flat points (0 for an unknown size)
 */
export function comboFinishBonus(parts: number): number {
  return COMBO_TUNING.finishBonus[parts] ?? 0;
}

/**
 * Patience multiplier of a combo's shared timer.
 * @param parts - number of parts
 * @returns the multiplier (1 for an unknown size)
 */
export function comboPatienceMult(parts: number): number {
  return COMBO_TUNING.patienceMult[parts] ?? 1;
}

/**
 * Check a level's combo block.
 * @param level - the level to check
 * @returns human-readable problems; empty when fine or absent
 */
export function validateCombosConfig(level: LevelDef): string[] {
  const cfg = level.combos;
  if (!cfg) return [];
  const problems: string[] = [];
  if (level.regulars) problems.push('combos cannot be combined with regulars (a regular always orders one favourite)');
  if (!(cfg.chance >= 0 && cfg.chance <= 1)) problems.push('combos.chance must be between 0 and 1');
  if (!(cfg.maxOpen >= 1)) problems.push('combos.maxOpen must be at least 1');
  if (cfg.options.length === 0) problems.push('combos.options is empty');
  for (const [i, opt] of cfg.options.entries()) {
    if (!(opt.weight > 0)) problems.push(`combo option ${i}: weight must be above 0`);
    if (opt.recipes.length < COMBO_TUNING.minParts || opt.recipes.length > COMBO_TUNING.maxParts) {
      problems.push(`combo option ${i}: needs ${COMBO_TUNING.minParts}-${COMBO_TUNING.maxParts} recipes`);
    }
    for (const id of opt.recipes) {
      if (!RECIPES[id]) problems.push(`combo option ${i}: unknown recipe ${id}`);
      else if (!level.recipes.includes(id)) problems.push(`combo option ${i}: ${id} is not in the level's recipes`);
    }
  }
  return problems;
}
