import { MACHINES, isMachineKind, isSubMultiset, matchesInputs } from '../../content/machines.js';
import type { MachineRecipe } from '../../content/machines.js';
import type { LevelDef, MachineStationKind, StationDef } from '../../content/types.js';
import { MAX_PLATE_ITEMS, TICKS_PER_SEC } from '../constants.js';
import { isPlateable, layerOk } from '../items.js';
import { isPowerCut } from '../power.js';
import { isReady } from '../prep.js';
import type { BlockReason, ChefState, GameEvent, GameState, StationState } from '../types.js';

/**
 * Combine station (tap, blender...): load ingredients one tap at a time; once they match a recipe
 * the work starts. Attended machines only progress while the chef stands there, exactly like the
 * board (walking away pauses, tapping again resumes); unattended ones run on their own in
 * updateMachines. The result waits in the station until a chef takes it or plates it. An
 * empty-handed tap on a half-loaded machine takes the last input back, so a wrong item is never
 * stuck inside.
 * @param s - working copy of the state (for the ordered-assembly check)
 * @param chef - the acting chef
 * @param def - the machine station
 * @param st - its runtime state
 * @param events - event sink
 * @returns true when the action is over, false while an attended machine is still working
 */
export function interactMachine(s: GameState, chef: ChefState, def: StationDef, st: StationState, events: GameEvent[]): boolean {
  const machine = MACHINES[def.kind as MachineStationKind];
  const block = (reason: BlockReason): boolean => {
    events.push({ type: 'blocked', chef: chef.id, reason });
    return true;
  };
  const inputs = (st.inputs ??= []);
  const held = chef.held;
  const there = st.thing;

  if (there) {
    if (there.kind !== 'ingredient') return true;
    if (!held) {
      chef.held = there;
      st.thing = null;
      events.push({ type: 'took', chef: chef.id, stationId: def.id });
      return true;
    }
    if (held.kind === 'plate') {
      // A made pizza still has to bake: it cannot be plated raw straight from the table.
      if (!isPlateable(there.item) || held.items.length >= MAX_PLATE_ITEMS) return block('cantPlate');
      if (!layerOk(s, chef, def.id, held.items, there.item, events)) return true;
      held.items.push(there.item);
      st.thing = null;
      events.push({ type: 'plated', chef: chef.id, stationId: def.id });
      return true;
    }
    return block('handsFull');
  }

  const ids = inputs.map((i) => i.id);
  const running = machine.recipes.find((r) => matchesInputs(ids, r));
  if (running) {
    if (!machine.attended) return true;
    if (held) return block('handsFull');
    st.progressTicks += 1;
    if (st.progressTicks < Math.round(running.workSec * TICKS_PER_SEC)) return false;
    finishMachine(st, running, def.id, events);
    return true;
  }

  if (!held) {
    const back = inputs.pop();
    if (!back) return block('handsEmpty');
    chef.held = { kind: 'ingredient', item: back };
    events.push({ type: 'took', chef: chef.id, stationId: def.id });
    return true;
  }
  if (held.kind !== 'ingredient' || !isReady(held.item)) return block('invalid');
  const next = [...ids, held.item.id];
  if (!machine.recipes.some((r) => isSubMultiset(next, r.inputs))) return block('invalid');
  inputs.push(held.item);
  chef.held = null;
  events.push({ type: 'placed', chef: chef.id, stationId: def.id });
  if (!machine.recipes.some((r) => matchesInputs(next, r))) return true;
  st.progressTicks = 0;
  events.push({ type: 'workStarted', stationId: def.id });
  return !machine.attended;
}

/**
 * Replace a machine's inputs with its product.
 * @param st - the machine's runtime state
 * @param recipe - what it just made
 * @param stationId - the machine
 * @param events - event sink
 */
export function finishMachine(st: StationState, recipe: MachineRecipe, stationId: string, events: GameEvent[]): void {
  st.thing = { kind: 'ingredient', item: { id: recipe.output, cook: 'raw', perfect: false, chopped: false } };
  st.inputs = [];
  st.progressTicks = 0;
  events.push({ type: 'workDone', stationId });
}

/**
 * Run every unattended machine that is fully loaded. Attended machines are advanced by the chef
 * standing at them (see interactMachine).
 * @param s - working copy of the state
 * @param level - level definition
 * @param events - event sink
 */
export function updateMachines(s: GameState, level: LevelDef, events: GameEvent[]): void {
  for (const def of level.stations) {
    if (!isMachineKind(def.kind)) continue;
    const machine = MACHINES[def.kind];
    const st = s.stations[def.id];
    if (machine.attended || !st || st.thing || !st.inputs) continue;
    // A brown-out stops the machine where it is; its progress is kept.
    if (isPowerCut(s, level, def.kind)) continue;
    const ids = st.inputs.map((i) => i.id);
    const running = machine.recipes.find((r) => matchesInputs(ids, r));
    if (!running) continue;
    st.progressTicks += 1;
    if (st.progressTicks >= Math.round(running.workSec * TICKS_PER_SEC)) finishMachine(st, running, def.id, events);
  }
}
