import type { ModifierDef, ModifierKind } from './types.js';

/**
 * Tunables of every ticket twist. Levels pick which kinds appear through `LevelDef.modifiers`;
 * the numbers live here so balance changes never touch the engine.
 */
export const MODIFIERS: Record<ModifierKind, ModifierDef> = {
  // One more ingredient on the plate: a bit more work, a flat bonus.
  extra: { kind: 'extra', name: 'Extra', valueMult: 1, valueBonus: 40, patienceMult: 1 },
  // "No tomato": fewer parts but a plate that is easy to get wrong, small bonus.
  remove: { kind: 'remove', name: 'Hold the topping', valueMult: 1, valueBonus: 20, patienceMult: 1 },
  // Cooked item pulled late, just before it burns: risky, so it pays the biggest flat bonus.
  wellDone: { kind: 'wellDone', name: 'Well done', valueMult: 1, valueBonus: 50, patienceMult: 1, wellDoneWindowSec: 3 },
  // Special of the day: pays more but the customer will not wait as long.
  special: { kind: 'special', name: 'Special of the day', valueMult: 1.5, valueBonus: 0, patienceMult: 0.6 },
};

/**
 * Look up the tunables of a modifier kind.
 * @param kind - modifier kind
 * @returns its definition
 */
export function getModifier(kind: ModifierKind): ModifierDef {
  return MODIFIERS[kind];
}
