import { getRecipe } from '../content/recipes.js';
import { isSubMultiset } from '../content/machines.js';
import type { LevelDef, RecipeDef } from '../content/types.js';
import type { IngredientItem } from './types.js';

/**
 * The layer order a recipe demands.
 * @param recipe - a recipe
 * @returns its order when the recipe is ordered, otherwise null
 */
export function layerOrder(recipe: RecipeDef): readonly string[] | null {
  return recipe.ordered ? (recipe.order ?? recipe.items) : null;
}

/**
 * Whether a level has any ordered recipe on its menu. Levels without one skip every layer check,
 * so their plates behave exactly as before.
 * @param level - level definition
 * @returns true when ordered assembly is in play
 */
export function hasOrderedRecipes(level: LevelDef): boolean {
  return level.recipes.some((id) => getRecipe(id).ordered === true);
}

/**
 * Whether an ingredient may go on a plate now. On a level with ordered dishes, the plate's
 * layers must still be the start of some dish on the menu: a prefix of an ordered recipe's order,
 * or a part of an unordered recipe (which takes anything in any order). Otherwise it is refused.
 * Pure data lookup: no state, no RNG.
 * @param level - level definition
 * @param plate - what is on the plate, bottom first
 * @param ingredientId - what is about to be added on top
 * @returns true when the plate may take it
 */
export function canAddLayer(level: LevelDef, plate: readonly IngredientItem[], ingredientId: string): boolean {
  if (!hasOrderedRecipes(level)) return true;
  const next = [...plate.map((i) => i.id), ingredientId];
  return level.recipes.some((id) => {
    const recipe = getRecipe(id);
    const order = layerOrder(recipe);
    if (order) return next.length <= order.length && next.every((x, i) => order[i] === x);
    return isSubMultiset(next, recipe.items);
  });
}

/**
 * Whether a plate's layers satisfy an ordered recipe exactly (same layers, same order).
 * @param recipe - an ordered recipe
 * @param plate - what is on the plate, bottom first
 * @returns true when the plate matches
 */
export function matchesOrder(recipe: RecipeDef, plate: readonly IngredientItem[]): boolean {
  const order = layerOrder(recipe);
  if (!order) return false;
  return plate.length === order.length && plate.every((item, i) => item.id === order[i]);
}
