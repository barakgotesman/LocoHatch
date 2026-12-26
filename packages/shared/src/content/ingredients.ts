import type { IngredientDef } from './types.js';

export const INGREDIENTS: Record<string, IngredientDef> = {
  bun: { id: 'bun', name: 'Bun' },
  patty: { id: 'patty', name: 'Patty', cook: { station: 'grill', cookSec: 5, burnSec: 11, perfectSec: 1.5 } },
  lettuce: { id: 'lettuce', name: 'Lettuce', chop: { chopSec: 2 } },
  tomato: { id: 'tomato', name: 'Tomato', chop: { chopSec: 2.5 } },
  cheese: { id: 'cheese', name: 'Cheese' },
  // Fries take longer than a patty and burn sooner after, so the two timers drift apart.
  fries: { id: 'fries', name: 'Fries', cook: { station: 'fryer', cookSec: 7, burnSec: 12, perfectSec: 1.5 } },
};

/**
 * Look up an ingredient definition.
 * @param id - ingredient id
 * @returns the definition
 * @throws if the id is unknown (a content bug, not a runtime condition)
 */
export function getIngredient(id: string): IngredientDef {
  const def = INGREDIENTS[id];
  if (!def) throw new Error(`Unknown ingredient: ${id}`);
  return def;
}
