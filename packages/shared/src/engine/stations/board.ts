import { getIngredient } from '../../content/ingredients.js';
import type { StationDef } from '../../content/types.js';
import { MAX_PLATE_ITEMS, TICKS_PER_SEC } from '../constants.js';
import { isPlateable, layerOk, needsChop, sliceOf } from '../items.js';
import { completeStep } from '../prep.js';
import type { BlockReason, ChefState, GameEvent, GameState, StationState } from '../types.js';

/**
 * Cutting board: drop a raw choppable ingredient and chop it, resume an unfinished cut, or take
 * (or plate) a finished one. Chopping progresses only while the chef stays here: the action
 * stays at the head of the queue, so walking away (long-press clear) pauses it and a new tap
 * on the board resumes it.
 * @param s - working copy of the state (for award tallies)
 * @param chef - the acting chef
 * @param def - the board
 * @param st - its runtime state
 * @param events - event sink
 * @returns true when the action is over, false while still chopping
 */
export function interactBoard(s: GameState, chef: ChefState, def: StationDef, st: StationState, events: GameEvent[]): boolean {
  const held = chef.held;
  const there = st.thing;
  const block = (reason: BlockReason): boolean => {
    events.push({ type: 'blocked', chef: chef.id, reason });
    return true;
  };

  if (!there) {
    if (!held) return block('handsEmpty');
    if (held.kind !== 'ingredient' || !(needsChop(held.item) || sliceOf(held.item))) return block('invalid');
    st.thing = held;
    st.progressTicks = 0;
    chef.held = null;
    events.push({ type: 'chopStarted', chef: chef.id, stationId: def.id });
    return false;
  }
  if (there.kind !== 'ingredient') return true;

  if (needsChop(there.item)) {
    // Knife work needs both hands.
    if (held) return block('handsFull');
    const chopTicks = Math.round((getIngredient(there.item.id).chop?.chopSec ?? 0) * TICKS_PER_SEC);
    st.progressTicks += 1;
    if (st.progressTicks < chopTicks) return false;
    there.item.chopped = true;
    completeStep(there.item);
    events.push({ type: 'chopped', stationId: def.id });
    const mine = s.chefStats[chef.id];
    if (mine) mine.chops += 1;
    return true;
  }

  // A baked pizza lying on the board: an empty-handed tap cuts it. Plating it (below) serves it whole.
  const cut = sliceOf(there.item);
  if (cut && !held) {
    st.progressTicks += 1;
    if (st.progressTicks < Math.round(cut.chopSec * TICKS_PER_SEC)) return false;
    // The pizza keeps its bake (perfect, cooked) but is now the sliced ingredient.
    there.item = { ...there.item, id: cut.into, chopped: true };
    delete there.item.stage;
    st.progressTicks = 0;
    events.push({ type: 'chopped', stationId: def.id });
    const mine = s.chefStats[chef.id];
    if (mine) mine.chops += 1;
    return true;
  }

  if (!held) {
    chef.held = there;
    st.thing = null;
    st.progressTicks = 0;
    events.push({ type: 'took', chef: chef.id, stationId: def.id });
    return true;
  }
  if (held.kind === 'plate') {
    // A chain may still need heat after the knife work: it cannot be plated half-prepared.
    if (!isPlateable(there.item) || held.items.length >= MAX_PLATE_ITEMS) return block('cantPlate');
    if (!layerOk(s, chef, def.id, held.items, there.item, events)) return true;
    held.items.push(there.item);
    st.thing = null;
    st.progressTicks = 0;
    events.push({ type: 'plated', chef: chef.id, stationId: def.id });
    return true;
  }
  return block('handsFull');
}
