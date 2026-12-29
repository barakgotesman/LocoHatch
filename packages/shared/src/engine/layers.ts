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
 * Whether an ingredient may go on a plate now. The plate must stay a possible start of some dish
 * on the menu: a prefix of an ordered recipe's order, or a part of an unordered recipe (any order,
 * each ingredient only as often as the recipe lists it). A level whose tickets can ask for an
 * extra ingredient lets one of those ride on top of any recipe. So a second burger patty on a
 * burger plate is refused unless a dish on the menu really wants two. Pure data lookup: no state,
 * no RNG.
 * @param level - level definition
 * @param plate - what is on the plate, bottom first
 * @param ingredientId - what is about to be added on top
 * @returns true when the plate may take it
 */
export function canAddLayer(level: LevelDef, plate: readonly IngredientItem[], ingredientId: string): boolean {
  const next = [...plate.map((i) => i.id), ingredientId];
  const extras = level.modifiers?.extraIngredients ?? [];
  return level.recipes.some((id) => {
    const recipe = getRecipe(id);
    const order = layerOrder(recipe);
    if (order) return next.length <= order.length && next.every((x, i) => order[i] === x);
    return isSubMultiset(next, recipe.items) || extras.some((extra) => isSubMultiset(next, [...recipe.items, extra]));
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
