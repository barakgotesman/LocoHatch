import type { RecipeDef } from '../types.js';

/**
 * Shakshuka (Carmel Market stop): a fried egg and chopped tomato on a toasted pita, all on one
 * plate. It is a new DISH made of ingredients the player already knows (egg on the grill, tomato
 * on a board, pita in the toaster), so it adds no ingredient, machine or station kind. Three
 * different jobs of three different lengths make it a good test of juggling the grill and the
 * toaster while the knife is busy: 8 handled steps (egg 2, tomato 2, pita 2, plate and hatch 2).
 */

/** Recipes of the shakshuka. Spread into RECIPES (content/recipes.ts). */
export const SHAKSHUKA_RECIPES: Record<string, RecipeDef> = {
  // Two heat jobs and a cut, so it pays clearly more than a falafel pita.
  shakshuka: { id: 'shakshuka', name: 'Shakshuka', items: ['egg', 'tomato', 'pita'], value: 260 },
};
