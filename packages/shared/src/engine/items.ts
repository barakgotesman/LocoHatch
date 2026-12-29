import { getIngredient } from '../content/ingredients.js';
import { getLevel } from '../content/levels.js';
import type { SliceDef } from '../content/types.js';
import { canAddLayer } from './layers.js';
import { isReady, nextStep } from './prep.js';
import type { ChefState, GameEvent, GameState, IngredientItem } from './types.js';

/**
 * Ordered assembly gate: whether an ingredient may go on top of a plate now. On a refusal it emits
 * `blocked: invalid` (so the existing shake and sound play) plus `layerRejected` for a clear cue.
 * Levels without an ordered dish always say yes.
 * @param s - working copy of the state
 * @param chef - the acting chef
 * @param stationId - where the ingredient comes from
 * @param plate - the plate's current layers
 * @param item - the ingredient about to be added
 * @param events - event sink
 * @returns true when the plate may take it
 */
export function layerOk(
  s: GameState,
  chef: ChefState,
  stationId: string,
  plate: readonly IngredientItem[],
  item: IngredientItem,
  events: GameEvent[],
): boolean {
  if (canAddLayer(getLevel(s.levelId), plate, item.id)) return true;
  events.push({ type: 'blocked', chef: chef.id, reason: 'invalid' });
  events.push({ type: 'layerRejected', chef: chef.id, stationId, ingredient: item.id });
  return false;
}

/**
 * Whether an ingredient may go on a plate: every preparation step done, never burnt.
 * @param item - the ingredient
 * @returns true if plateable
 */
export function isPlateable(item: IngredientItem): boolean {
  return isReady(item);
}

/**
 * Whether an ingredient's next preparation step is cutting it on a board.
 * @param item - the ingredient
 * @returns true if it still has to be chopped
 */
export function needsChop(item: IngredientItem): boolean {
  return nextStep(item)?.kind === 'chop';
}

/**
 * Whether a ready ingredient can still be cut into something else (a baked pizza into slices).
 * Optional: it is plateable as it is, so a chef who plates it straight from the board serves it whole.
 * @param item - the ingredient
 * @returns the cut it offers, or null
 */
export function sliceOf(item: IngredientItem): SliceDef | null {
  if (!isReady(item)) return null;
  return getIngredient(item.id).slice ?? null;
}
