import type { IngredientDef, RecipeDef } from '../types.js';

/**
 * The pita family (White City stop): bread toasted on the existing toaster, hummus from a
 * dispenser like sauce, falafel fried on the existing fryer. No new machine and no new station
 * kind: a new food family on stations the player already knows.
 */

/** Ingredients of the pita family. Spread into INGREDIENTS (content/ingredients.ts). */
export const PITA_INGREDIENTS: Record<string, IngredientDef> = {
  // A pita warms on the toaster like a toasted bun: short, and it burns soon after.
  pita: { id: 'pita', name: 'Pita', cook: { station: 'toaster', cookSec: 3.5, burnSec: 7, perfectSec: 1 } },
  // Hummus comes from a dispenser straight onto the plate: no timer, one more step per dish.
  hummus: { id: 'hummus', name: 'Hummus' },
  // Falafel fry a little quicker than fries and have a roomier burn window.
  falafel: { id: 'falafel', name: 'Falafel', cook: { station: 'fryer', cookSec: 6, burnSec: 12, perfectSec: 1.5 } },
};

/** Recipes of the pita family. Spread into RECIPES (content/recipes.ts). */
export const PITA_RECIPES: Record<string, RecipeDef> = {
  hummusPita: { id: 'hummusPita', name: 'Hummus pita', items: ['pita', 'hummus'], value: 140 },
  // Falafel needs the fryer, so it is worth clearly more than the plain hummus pita.
  falafelPita: { id: 'falafelPita', name: 'Falafel pita', items: ['pita', 'hummus', 'falafel'], value: 230 },
  // A falafel pita with a lemonade on the same plate: a long dish (pita, hummus, fryer, tap).
  falafelMeal: { id: 'falafelMeal', name: 'Falafel meal', items: ['pita', 'hummus', 'falafel', 'lemonade'], value: 360 },
};
