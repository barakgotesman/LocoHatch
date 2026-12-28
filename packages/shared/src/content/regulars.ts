import { RECIPES } from './recipes.js';
import type { LevelDef, RegularPersonaDef, RegularsTuning, VipPersonaDef } from './types.js';

/**
 * Regulars and VIPs: the roster and the tunables. Pure data. No level uses them yet; a level
 * turns them on by carrying a `regulars` block (see docs/decisions/0006-regulars-and-vips.md).
 */

/** Returning customers, each with a favourite dish. Look ids are for the future renderer. */
export const REGULAR_PERSONAS: Record<string, RegularPersonaDef> = {
  mrBen: { id: 'mrBen', name: 'Mr Ben', look: 'regular-suit', favouriteRecipeId: 'burger' },
  dana: { id: 'dana', name: 'Dana', look: 'regular-cyclist', favouriteRecipeId: 'cheeseburger' },
  grandpaSol: { id: 'grandpaSol', name: 'Grandpa Sol', look: 'regular-cap', favouriteRecipeId: 'fries' },
  noa: { id: 'noa', name: 'Noa', look: 'regular-student', favouriteRecipeId: 'lettuceBurger' },
  yossi: { id: 'yossi', name: 'Yossi', look: 'regular-builder', favouriteRecipeId: 'deluxe' },
  // White City regulars: favourites from the pita family and the steak burger.
  tamar: { id: 'tamar', name: 'Tamar', look: 'regular-artist', favouriteRecipeId: 'hummusPita' },
  avi: { id: 'avi', name: 'Avi', look: 'regular-cyclist-fixie', favouriteRecipeId: 'falafelPita' },
  rina: { id: 'rina', name: 'Rina', look: 'regular-architect', favouriteRecipeId: 'steakBurger' },
};

/** Rare big-tippers. They order whatever the level offers. */
export const VIP_PERSONAS: Record<string, VipPersonaDef> = {
  critic: { id: 'critic', name: 'The Critic', look: 'vip-critic' },
  mayor: { id: 'mayor', name: 'The Mayor', look: 'vip-mayor' },
  rockstar: { id: 'rockstar', name: 'The Rock Star', look: 'vip-rockstar' },
};

export const REGULARS_TUNING: RegularsTuning = {
  regularTipMult: 1.5,
  loyaltyTiers: [
    { minServed: 2, extraTipMult: 0.25 },
    { minServed: 4, extraTipMult: 0.5 },
    { minServed: 7, extraTipMult: 0.75 },
  ],
  vipTipMult: 4,
};

/**
 * Look up a regular persona.
 * @param id - persona id
 * @returns the definition
 * @throws if the id is unknown
 */
export function getRegularPersona(id: string): RegularPersonaDef {
  const def = REGULAR_PERSONAS[id];
  if (!def) throw new Error(`Unknown regular: ${id}`);
  return def;
}

/**
 * Check a level's regulars block against the rosters and the level's own recipes.
 * @param level - the level to check
 * @returns human-readable problems; empty when the config is fine or absent
 */
export function validateRegularsConfig(level: LevelDef): string[] {
  const cfg = level.regulars;
  if (!cfg) return [];
  const problems: string[] = [];
  const chance = (name: string, v: number): void => {
    if (!(v >= 0 && v <= 1)) problems.push(`${name} must be between 0 and 1`);
  };
  chance('regularChance', cfg.regularChance);
  for (const id of cfg.regulars) {
    const persona = REGULAR_PERSONAS[id];
    if (!persona) problems.push(`unknown regular ${id}`);
    else if (!level.recipes.includes(persona.favouriteRecipeId) || !RECIPES[persona.favouriteRecipeId]) {
      problems.push(`${id} favourite ${persona.favouriteRecipeId} is not in the level's recipes`);
    }
  }
  if (cfg.vip) {
    chance('vip.chance', cfg.vip.chance);
    if (cfg.vip.patienceMult <= 0) problems.push('vip.patienceMult must be above 0');
    if (cfg.vip.personas.length === 0) problems.push('vip.personas is empty');
    for (const id of cfg.vip.personas) if (!VIP_PERSONAS[id]) problems.push(`unknown vip ${id}`);
  }
  return problems;
}
