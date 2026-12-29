import { getLevel } from '../content/levels.js';
import { isMachineKind } from '../content/machines.js';
import type { StationDef } from '../content/types.js';
import { MAX_PLATE_ITEMS } from './constants.js';
import { useExtinguisher } from './fire.js';
import { isPlateable, layerOk } from './items.js';
import { interactFuse } from './power.js';
import { serve } from './serving.js';
import { interactBoard } from './stations/board.js';
import { interactCounter } from './stations/counter.js';
import { interactHeat } from './stations/heat.js';
import { interactMachine } from './stations/machines.js';
import { interactRack, interactSink, recyclePlate } from './stations/rack.js';
import type { BlockReason, ChefState, GameEvent, GameState, IngredientItem, StationState } from './types.js';
import { blockReason } from './util.js';

/**
 * Do the "obvious action" for the station a chef is standing next to.
 * @param s - working copy of the state
 * @param chef - the acting chef
 * @param def - the station
 * @param events - event sink
 * @returns true when the action is over; false keeps it at the head of the queue (chopping)
 */
export function interact(s: GameState, chef: ChefState, def: StationDef, events: GameEvent[]): boolean {
  const st = s.stations[def.id];
  if (!st) return true;
  // A station on fire cannot be used until the extinguisher puts it out.
  if (st.fire !== undefined) {
    events.push({ type: 'blocked', chef: chef.id, reason: 'onFire' });
    return true;
  }
  // A board can keep the chef busy; every other station acts once.
  if (def.kind === 'board') return interactBoard(s, chef, def, st, events);
  // The sink keeps the chef at work too: washing only advances while they stand there.
  if (def.kind === 'sink') return interactSink(s, chef, def, st, events);
  // The fuse box keeps the chef at it until the reset is done.
  if (def.kind === 'fuseBox') return interactFuse(s, getLevel(s.levelId), chef, events);
  // Machines can keep the chef at work too (attended ones).
  if (isMachineKind(def.kind)) return interactMachine(s, chef, def, st, events);
  interactOnce(s, chef, def, st, events);
  return true;
}

/**
 * The single-shot actions of every station except the board.
 * @param s - working copy of the state
 * @param chef - the acting chef
 * @param def - the station
 * @param st - its runtime state
 * @param events - event sink
 */
function interactOnce(s: GameState, chef: ChefState, def: StationDef, st: StationState, events: GameEvent[]): void {
  const block = (reason: BlockReason): void => blockReason(events, chef, reason);

  switch (def.kind) {
    case 'crate':
    case 'sauce': {
      const item: IngredientItem = { id: def.ingredient ?? '', cook: 'raw', perfect: false, chopped: false };
      if (!chef.held) {
        chef.held = { kind: 'ingredient', item };
        events.push({ type: 'took', chef: chef.id, stationId: def.id });
      } else if (chef.held.kind === 'plate' && isPlateable(item) && chef.held.items.length < MAX_PLATE_ITEMS) {
        // Shortcut: drop a ready-to-eat ingredient straight onto the plate in hand.
        if (!layerOk(s, chef, def.id, chef.held.items, item, events)) return;
        chef.held.items.push(item);
        events.push({ type: 'plated', chef: chef.id, stationId: def.id });
      } else {
        block('handsFull');
      }
      return;
    }
    case 'counter':
    case 'cart':
      return interactCounter(s, chef, def, st, events, block);
    case 'grill':
    case 'fryer':
    case 'toaster':
    case 'oven':
      return interactHeat(s, chef, def, st, events, block, Boolean(getLevel(s.levelId).modifiers));
    case 'plateRack':
      return interactRack(s, chef, def, events, block);
    case 'hatch':
      if (!chef.held) return block('handsEmpty');
      if (chef.held.kind !== 'plate') {
        events.push({ type: 'rejected', chef: chef.id });
        return;
      }
      return serve(s, chef, events);
    case 'trash': {
      if (!chef.held) return block('handsEmpty');
      const burnt = chef.held.kind === 'plate' ? chef.held.items.some((i) => i.cook === 'burnt') : chef.held.item.cook === 'burnt';
      // Only the food is thrown away: the plate itself goes back into circulation.
      // An empty plate was never used, so it goes back clean; a plate with food comes back dirty.
      if (chef.held.kind === 'plate') recyclePlate(s, chef.held.items.length > 0);
      chef.held = null;
      s.stats.trashed += 1;
      events.push({ type: 'trashed', chef: chef.id, burnt });
      return;
    }
    case 'generator':
    case 'fuseBox':
      // The generator is scenery; the fuse box is handled by interactFuse. Listed so the switch stays exhaustive.
      return;
    case 'extinguisher': {
      const why = useExtinguisher(s, getLevel(s.levelId), chef.id, def, st, events);
      if (why) block(why);
      return;
    }
    case 'board':
    case 'sink':
    case 'tap':
    case 'blender':
    case 'pizzaTable':
      // Handled by interactBoard / interactMachine; listed so the switch stays exhaustive.
      return;
  }
}
