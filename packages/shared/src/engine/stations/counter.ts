import type { StationDef } from '../../content/types.js';
import { MAX_PLATE_ITEMS } from '../constants.js';
import { isPlateable, layerOk } from '../items.js';
import type { BlockReason, ChefState, GameEvent, GameState, StationState } from '../types.js';

/**
 * Counter: pick up, put down, or combine an ingredient with a plate.
 * @param s - working copy of the state (for the ordered-assembly check)
 * @param chef - the acting chef
 * @param def - the counter
 * @param st - its runtime state
 * @param events - event sink
 * @param block - reports a blocked action
 */
export function interactCounter(
  s: GameState,
  chef: ChefState,
  def: StationDef,
  st: StationState,
  events: GameEvent[],
  block: (reason: BlockReason) => void,
): void {
  const held = chef.held;
  const there = st.thing;
  if (!held && !there) return block('handsEmpty');
  if (!held && there) {
    chef.held = there;
    st.thing = null;
    events.push({ type: 'took', chef: chef.id, stationId: def.id });
    return;
  }
  if (held && !there) {
    st.thing = held;
    chef.held = null;
    events.push({ type: 'placed', chef: chef.id, stationId: def.id });
    return;
  }
  if (!held || !there) return;
  // Both sides occupied: the only legal move is an ingredient meeting a plate.
  if (held.kind === 'plate' && there.kind === 'ingredient') {
    if (!isPlateable(there.item) || held.items.length >= MAX_PLATE_ITEMS) return block('cantPlate');
    if (!layerOk(s, chef, def.id, held.items, there.item, events)) return;
    held.items.push(there.item);
    st.thing = null;
    events.push({ type: 'plated', chef: chef.id, stationId: def.id });
  } else if (held.kind === 'ingredient' && there.kind === 'plate') {
    if (!isPlateable(held.item) || there.items.length >= MAX_PLATE_ITEMS) return block('cantPlate');
    if (!layerOk(s, chef, def.id, there.items, held.item, events)) return;
    there.items.push(held.item);
    chef.held = null;
    events.push({ type: 'plated', chef: chef.id, stationId: def.id });
  } else {
    block('handsFull');
  }
}
