import { cookOf, getIngredient } from '../content/ingredients.js';
import { MACHINES, isMachineKind, matchesInputs } from '../content/machines.js';
import type { LevelDef, StationDef, StationKind } from '../content/types.js';
import { TICKS_PER_SEC } from './constants.js';
import type { ChefState, GameEvent, GameState, StationState } from './types.js';

/**
 * Power: the generator of a level. Heavy stations draw units while they are ACTIVE; when the
 * total goes over the generator's capacity the fuse blows and every station that has a draw
 * pauses (its timers simply stop, so nothing burns extra and no food is lost) until a chef
 * stays at the fuse box long enough to reset it. All of it is switched on by `LevelDef.power`.
 */

/** What the HUD meter shows. */
export interface PowerMeter {
  /** Units being asked for right now. */
  load: number;
  /** Units the generator supplies (`Infinity` when the fuse cannot blow). */
  capacity: number;
  /** True while the fuse is blown. */
  blown: boolean;
  /** True when the load has reached the level's warning fraction of the capacity (and is not blown). */
  warning: boolean;
}

/**
 * Whether a station currently wants its power: a heat station with food that can still cook, or
 * an unattended machine that is working. Burnt food, finished machine output and idle stations
 * ask for nothing.
 * @param def - the station
 * @param st - its runtime state
 * @returns true when it is active
 */
function isActive(def: StationDef, st: StationState | undefined): boolean {
  if (!st) return false;
  if (isMachineKind(def.kind)) {
    const machine = MACHINES[def.kind];
    if (machine.attended || st.thing || !st.inputs) return false;
    const ids = st.inputs.map((i) => i.id);
    return machine.recipes.some((r) => matchesInputs(ids, r));
  }
  const thing = st.thing;
  if (!thing || thing.kind !== 'ingredient') return false;
  if (thing.item.cook === 'burnt') return false;
  return cookOf(getIngredient(thing.item.id)) !== undefined;
}

/**
 * Total power the level is asking for right now, whether or not the fuse is blown (so a reset
 * that would blow again at once is visible on the meter).
 * @param s - game state
 * @param level - level definition
 * @returns units of load; 0 on a level without power
 */
export function powerLoad(s: GameState, level: LevelDef): number {
  const power = level.power;
  if (!power) return 0;
  let load = 0;
  for (const def of level.stations) {
    const draw = power.draws[def.kind];
    if (draw && isActive(def, s.stations[def.id])) load += draw;
  }
  return load;
}

/**
 * Whether stations of this kind are stopped by a brown-out right now. Only kinds that draw power
 * stop; the rest of the kitchen keeps working.
 * @param s - working copy of the state
 * @param level - level definition
 * @param kind - the station's kind
 * @returns true when the station must not advance this tick
 */
export function isPowerCut(s: GameState, level: LevelDef, kind: StationKind): boolean {
  const draw = level.power?.draws[kind];
  return Boolean(s.power?.blown && draw && draw > 0);
}

/**
 * Blow the fuse when the load goes over the capacity. Runs once per tick, after chefs have
 * acted and before stations advance, so a station loaded into an overloaded kitchen never gets
 * a free tick. Does nothing on levels without power.
 * @param s - working copy of the state
 * @param level - level definition
 * @param events - event sink
 */
export function updatePower(s: GameState, level: LevelDef, events: GameEvent[]): void {
  const power = level.power;
  if (!power || !s.power || s.power.blown) return;
  const load = powerLoad(s, level);
  if (load <= power.capacity) return;
  s.power.blown = true;
  s.power.resetTicks = 0;
  events.push({ type: 'powerBlown', load, capacity: power.capacity });
}

/**
 * The fuse box: while the fuse is blown the chef stays and works the switch (like chopping, the
 * action stays at the head of the queue and walking away pauses it). When the fuse is fine,
 * tapping it does nothing.
 * @param s - working copy of the state
 * @param level - level definition
 * @param chef - the acting chef
 * @param events - event sink
 * @returns true when the action is over, false while still resetting
 */
export function interactFuse(s: GameState, level: LevelDef, chef: ChefState, events: GameEvent[]): boolean {
  const power = level.power;
  if (!power || !s.power || !s.power.blown) return true;
  s.power.resetTicks += 1;
  if (s.power.resetTicks < Math.round(power.resetSec * TICKS_PER_SEC)) return false;
  s.power.blown = false;
  s.power.resetTicks = 0;
  events.push({ type: 'powerReset', chef: chef.id });
  return true;
}

/**
 * Everything the power meter needs, from state alone.
 * @param s - game state
 * @param level - level definition
 * @returns the meter, or null on a level without power
 */
export function powerMeter(s: GameState, level: LevelDef): PowerMeter | null {
  const power = level.power;
  if (!power) return null;
  const load = powerLoad(s, level);
  const blown = Boolean(s.power?.blown);
  return { load, capacity: power.capacity, blown, warning: !blown && load >= power.capacity * power.warnAt && load > 0 };
}
