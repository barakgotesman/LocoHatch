import type { RecipeDef } from './types.js';

export const RECIPES: Record<string, RecipeDef> = {
  burger: { id: 'burger', name: 'Burger', items: ['bun', 'patty'], value: 100 },
  // Every extra prepared topping is worth more, since it costs a trip and some knife time.
  lettuceBurger: { id: 'lettuceBurger', name: 'Lettuce burger', items: ['bun', 'patty', 'lettuce'], value: 140 },
  tomatoBurger: { id: 'tomatoBurger', name: 'Tomato burger', items: ['bun', 'patty', 'tomato'], value: 140 },
  // Cheese needs no prep, so it adds less than a chopped topping.
  cheeseburger: { id: 'cheeseburger', name: 'Cheeseburger', items: ['bun', 'patty', 'cheese'], value: 120 },
  deluxe: { id: 'deluxe', name: 'Deluxe', items: ['bun', 'patty', 'cheese', 'lettuce'], value: 170 },
  fries: { id: 'fries', name: 'Fries', items: ['fries'], value: 80 },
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
