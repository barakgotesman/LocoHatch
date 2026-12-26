import type { RecipeDef } from './types.js';

export const RECIPES: Record<string, RecipeDef> = {
  burger: { id: 'burger', name: 'Burger', items: ['bun', 'patty'], value: 100 },
};

/**
 * Look up a recipe.
 * @param id - recipe id
 * @returns the definition
 * @throws if the id is unknown
 */
export function getRecipe(id: string): RecipeDef {
  const def = RECIPES[id];
  if (!def) throw new Error(`Unknown recipe: ${id}`);
  return def;
}
