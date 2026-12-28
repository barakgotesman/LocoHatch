import type { IngredientDef, RecipeDef } from '../types.js';

/**
 * The sabich family (White City stop): the first ORDERED dish. Layers must go on the plate in
 * order: pita, hummus, fried eggplant, egg, tahini. Eggplant fries, the egg cooks on the grill and
 * tahini comes from a dispenser like hummus, so no new machine or station kind.
 */

/** Ingredients of the sabich. Spread into INGREDIENTS (content/ingredients.ts). */
export const SABICH_INGREDIENTS: Record<string, IngredientDef> = {
  // Eggplant fries slowly with a forgiving window: a long clock to plan around.
  eggplant: { id: 'eggplant', name: 'Eggplant', cook: { station: 'fryer', cookSec: 7, burnSec: 14, perfectSec: 1.5 } },
  // The egg is a quick grill job and burns soon after.
  egg: { id: 'egg', name: 'Egg', cook: { station: 'grill', cookSec: 4, burnSec: 9, perfectSec: 1.2 } },
  // Tahini is a dispenser sauce: no timer, the last layer.
  tahini: { id: 'tahini', name: 'Tahini' },
};

/** The layers of a sabich, bottom first. */
const SABICH_ORDER = ['pita', 'hummus', 'eggplant', 'egg', 'tahini'];

/** Recipes of the sabich family. Spread into RECIPES (content/recipes.ts). */
export const SABICH_RECIPES: Record<string, RecipeDef> = {
  sabich: { id: 'sabich', name: 'Sabich', items: [...SABICH_ORDER], ordered: true, order: [...SABICH_ORDER], value: 420 },
};
