import { getLevel } from '../../content/levels.js';
import { SINK } from '../../content/sink.js';
import type { StationDef } from '../../content/types.js';
import { TICKS_PER_SEC } from '../constants.js';
import type { BlockReason, ChefState, GameEvent, GameState, StationState } from '../types.js';

/**
 * Plate rack: take a plate from the shared pool, or put an empty plate in hand back. Every rack
 * of a level shares one pool, so it does not matter which rack a plate returns to.
 * @param s - working copy of the state
 * @param chef - the acting chef
 * @param def - the rack
 * @param events - event sink
 * @param block - reports a blocked action
 */
export function interactRack(s: GameState, chef: ChefState, def: StationDef, events: GameEvent[], block: (reason: BlockReason) => void): void {
  const held = chef.held;
  if (!held) {
    if (s.plates <= 0) return block('noPlates');
    s.plates -= 1;
    chef.held = { kind: 'plate', items: [] };
    events.push({ type: 'took', chef: chef.id, stationId: def.id });
    return;
  }
  if (held.kind !== 'plate') return block('handsFull');
  // Food on the plate: it has to be served or trashed, never shelved.
  if (held.items.length > 0) return block('plateUsed');
  chef.held = null;
  s.plates += 1;
  events.push({ type: 'plateReturned', chef: chef.id, stationId: def.id });
}

/**
 * Put a plate that just left play (served, or thrown out) back into circulation. The one place
 * plates are recycled. On a level with `dirtyPlates`, a plate that was used comes back dirty and
 * waits at the sink (`s.dirty`) until a chef washes it; an unused plate, and every plate on a
 * level without the flag, goes straight back into the clean pool. Plates are never lost: each is
 * clean in the pool, dirty at the sink, in a hand or on a station, so a wash can always free one.
 * @param s - working copy of the state
 * @param used - true when the plate had food on it (it is dirty); false for a clean empty plate
 */
export function recyclePlate(s: GameState, used: boolean): void {
  if (used && getLevel(s.levelId).dirtyPlates) s.dirty = (s.dirty ?? 0) + 1;
  else s.plates += 1;
}

/**
 * Sink: an attended wash station. An empty-handed chef taps it and stays while the wash advances
 * (walking away pauses it, tapping again resumes, exactly like chopping); when it completes one
 * dirty plate goes back into the racks clean. With nothing to wash, or with hands full, the tap is
 * refused. Only the chef's presence is needed, so a dirty plate can always be recovered.
 * @param s - working copy of the state
 * @param chef - the acting chef
 * @param def - the sink station
 * @param st - its runtime state (progress of the plate being washed)
 * @param events - event sink
 * @returns true when the action is over, false while still washing
 */
export function interactSink(s: GameState, chef: ChefState, def: StationDef, st: StationState, events: GameEvent[]): boolean {
  const block = (reason: BlockReason): boolean => {
    events.push({ type: 'blocked', chef: chef.id, reason });
    return true;
  };
  if (chef.held) return block('handsFull');
  if ((s.dirty ?? 0) <= 0) {
    st.progressTicks = 0;
    return block('invalid');
  }
  if (st.progressTicks === 0) events.push({ type: 'workStarted', stationId: def.id });
  st.progressTicks += 1;
  if (st.progressTicks < Math.round(SINK.washSec * TICKS_PER_SEC)) return false;
  st.progressTicks = 0;
  s.dirty = (s.dirty ?? 0) - 1;
  s.plates += 1;
  events.push({ type: 'plateWashed', chef: chef.id, stationId: def.id });
  return true;
}
