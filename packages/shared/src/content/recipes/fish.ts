import type { IngredientDef, RecipeDef } from '../types.js';

/**
 * The fish family (Jaffa Port stop): fish fry on the existing fryer, so no new machine and no new
 * station kind. The fish clock is a touch tighter than the fries clock, so two fryers running at
 * once compete for the chef's attention.
 */

/** Ingredients of the fish family. Spread into INGREDIENTS (content/ingredients.ts). */
export const FISH_INGREDIENTS: Record<string, IngredientDef> = {
  // Quicker than fries (7 s) and a shorter burn window (10 s vs 12 s): easy to forget, costly to lose.
  fish: { id: 'fish', name: 'Fish', cook: { station: 'fryer', cookSec: 6, burnSec: 10, perfectSec: 1.2 } },
};

/** Recipes of the fish family. Spread into RECIPES (content/recipes.ts). */
export const FISH_RECIPES: Record<string, RecipeDef> = {
  // Two fryer items on one plate: two clocks at once, hence a clear premium over plain fries.
  fishAndChips: { id: 'fishAndChips', name: 'Fish and chips', items: ['fish', 'fries'], value: 250 },
  // A pita with fish and hummus: toaster, fryer and dispenser in one dish. Lettuce was tried and dropped:
  // the pita's 3.5 s toast window cannot wait out a board trip on top of a fryer trip.
  fishPita: { id: 'fishPita', name: 'Fish pita', items: ['pita', 'fish', 'hummus'], value: 270 },
};
