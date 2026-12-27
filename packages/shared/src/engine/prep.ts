import { getIngredient, stepsOf } from '../content/ingredients.js';
import type { ProcessStep } from '../content/types.js';
import type { IngredientItem } from './types.js';

/**
 * How far an ingredient is through its preparation steps. Chains (ingredients declaring
 * `steps`) count their own `stage`; single-step ingredients read the old `cook` and `chopped`
 * flags, so every item created before chains existed keeps behaving exactly the same.
 * @param item - the ingredient
 * @returns number of steps completed
 */
export function stageOf(item: IngredientItem): number {
  const def = getIngredient(item.id);
  if (def.steps) return item.stage ?? 0;
  let done = 0;
  for (const step of stepsOf(def)) {
    const finished = step.kind === 'chop' ? item.chopped : item.cook === 'cooked';
    if (!finished) break;
    done += 1;
  }
  return done;
}

/**
 * The preparation step an ingredient needs next.
 * @param item - the ingredient
 * @returns the step, or null when it is fully prepared (or burnt past saving)
 */
export function nextStep(item: IngredientItem): ProcessStep | null {
  if (item.cook === 'burnt') return null;
  return stepsOf(getIngredient(item.id))[stageOf(item)] ?? null;
}

/**
 * Whether an ingredient is ready to plate: every step done and not burnt.
 * @param item - the ingredient
 * @returns true when plateable
 */
export function isReady(item: IngredientItem): boolean {
  if (item.cook === 'burnt') return false;
  return stageOf(item) >= stepsOf(getIngredient(item.id)).length;
}

/**
 * Record that the current step finished, for chains. Single-step ingredients need nothing: their
 * `cook` and `chopped` flags are the record.
 * @param item - the ingredient, mutated
 */
export function completeStep(item: IngredientItem): void {
  if (getIngredient(item.id).steps) item.stage = (item.stage ?? 0) + 1;
}
