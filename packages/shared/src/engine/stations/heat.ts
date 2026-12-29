import { cookOf, getIngredient } from '../../content/ingredients.js';
import type { LevelDef, StationDef } from '../../content/types.js';
import { MAX_PLATE_ITEMS, TICKS_PER_SEC } from '../constants.js';
import { isHeatKind } from '../fire.js';
import { isPlateable, layerOk } from '../items.js';
import { isPowerCut } from '../power.js';
import { completeStep, nextStep } from '../prep.js';
import { isWellDone } from '../tickets.js';
import type { BlockReason, ChefState, GameEvent, GameState, IngredientItem, StationState } from '../types.js';

/**
 * Grill or fryer: start cooking a raw item that belongs on this kind of heat, take food off, or
 * plate it directly.
 * @param s - working copy of the state (for the ordered-assembly check)
 * @param chef - the acting chef
 * @param def - the heat station
 * @param st - its runtime state
 * @param events - event sink
 * @param block - reports a blocked action
 * @param twists - true when the level has ticket twists, so well-done pulls are tracked
 */
export function interactHeat(
  s: GameState,
  chef: ChefState,
  def: StationDef,
  st: StationState,
  events: GameEvent[],
  block: (reason: BlockReason) => void,
  twists: boolean,
): void {
  const held = chef.held;
  const there = st.thing;
  if (!there) {
    if (!held) return block('handsEmpty');
    // Patties go on the grill, fries in the fryer; anything else is refused.
    const next = held.kind === 'ingredient' ? nextStep(held.item) : null;
    if (held.kind !== 'ingredient' || next?.kind !== 'cook' || next.station !== def.kind || held.item.cook !== 'raw') {
      return block('invalid');
    }
    st.thing = held;
    st.progressTicks = 0;
    chef.held = null;
    events.push({ type: 'cookStarted', stationId: def.id });
    return;
  }
  if (there.kind !== 'ingredient') return;
  const pulled: IngredientItem = { ...there.item, perfect: isPerfect(there.item, st.progressTicks) };
  // Only levels with twists record this, so plain levels keep their exact item shape.
  if (twists && isWellDone(there.item, st.progressTicks)) pulled.wellDone = true;
  if (!held) {
    chef.held = { kind: 'ingredient', item: pulled };
  } else if (held.kind === 'plate') {
    if (!isPlateable(pulled) || held.items.length >= MAX_PLATE_ITEMS) return block('cantPlate');
    // A refused layer leaves the food on the heat (it keeps cooking) and the plate unchanged.
    if (!layerOk(s, chef, def.id, held.items, pulled, events)) return;
    held.items.push(pulled);
    events.push({ type: 'plated', chef: chef.id, stationId: def.id });
    st.thing = null;
    st.progressTicks = 0;
    return;
  } else {
    return block('handsFull');
  }
  st.thing = null;
  st.progressTicks = 0;
  events.push({ type: 'took', chef: chef.id, stationId: def.id });
}

/**
 * Whether food pulled now earns the perfect-timing bonus: done, but not yet past its golden window.
 * @param item - the ingredient on the heat
 * @param cookTicks - ticks it has spent on the heat
 * @returns true if inside the window
 */
export function isPerfect(item: IngredientItem, cookTicks: number): boolean {
  const cook = cookOf(getIngredient(item.id));
  if (!cook || item.cook !== 'cooked') return false;
  const doneAt = Math.round(cook.cookSec * TICKS_PER_SEC);
  return cookTicks >= doneAt && cookTicks < doneAt + Math.round(cook.perfectSec * TICKS_PER_SEC);
}

/**
 * Advance every heat station by one tick and flip food to cooked, then burnt, at its thresholds.
 * Heat keeps working with nobody nearby: that is the whole point of unattended cooking.
 * @param s - working copy of the state
 * @param level - level definition
 * @param events - event sink
 */
export function updateHeat(s: GameState, level: LevelDef, events: GameEvent[]): void {
  for (const def of level.stations) {
    if (!isHeatKind(def.kind)) continue;
    // A brown-out pauses the clock: nothing cooks further, nothing burns, nothing is lost.
    if (isPowerCut(s, level, def.kind)) continue;
    const st = s.stations[def.id];
    // A burning station's cooking is frozen (its food already burnt up).
    if (!st || st.fire !== undefined || !st.thing || st.thing.kind !== 'ingredient') continue;
    const cook = cookOf(getIngredient(st.thing.item.id));
    if (!cook) continue;
    st.progressTicks += 1;
    if (st.progressTicks === Math.round(cook.cookSec * TICKS_PER_SEC)) {
      st.thing.item.cook = 'cooked';
      completeStep(st.thing.item);
      events.push({ type: 'cooked', stationId: def.id });
    } else if (st.progressTicks === Math.round(cook.burnSec * TICKS_PER_SEC)) {
      st.thing.item.cook = 'burnt';
      events.push({ type: 'burnt', stationId: def.id });
    }
  }
}
