import { cookOf, getIngredient } from '../content/ingredients.js';
import type { FireConfig, HeatStationKind, LevelDef, StationDef, StationKind } from '../content/types.js';
import { TICKS_PER_SEC } from './constants.js';
import type { GameEvent, GameState, StationState } from './types.js';

/**
 * Fire rules (levels with a `fire` block only). Burnt food left on a heat station smokes, then
 * ignites; a fire that burns for a while spreads to a neighbouring heat station; the extinguisher
 * puts one fire out per use. Everything here is a no-op on a level without `fire`, so levels 1-12
 * replay byte for byte as before. Fire never touches chefs, plates or the score: it only takes a
 * station out of use until it is put out.
 */

/**
 * Whether a station kind cooks food unattended.
 * @param kind - station kind
 * @returns true for grills, fryers, toasters and ovens
 */
export function isHeatKind(kind: StationKind): kind is HeatStationKind {
  return kind === 'grill' || kind === 'fryer' || kind === 'toaster' || kind === 'oven';
}

/**
 * Seconds to whole ticks.
 * @param sec - seconds
 * @returns ticks, at least 1
 */
function ticks(sec: number): number {
  return Math.max(1, Math.round(sec * TICKS_PER_SEC));
}

/**
 * Ticks of cooking after which the food on a station counts as burnt, or null when the station
 * holds nothing that cooks.
 * @param st - station state
 * @returns tick count, or null
 */
function burnTicksOf(st: StationState): number | null {
  if (!st.thing || st.thing.kind !== 'ingredient') return null;
  const cook = cookOf(getIngredient(st.thing.item.id));
  return cook ? Math.round(cook.burnSec * TICKS_PER_SEC) : null;
}

/**
 * Whether a heat station is on fire right now.
 * @param st - station state
 * @returns true while it burns
 */
export function isOnFire(st: StationState | undefined): boolean {
  return st?.fire !== undefined;
}

/**
 * How close an unattended burnt item is to igniting, for the smoke telegraph. 0 means no smoke;
 * the value rises to 1 at the moment of ignition. Pure display data derived from the state.
 * @param fire - the level's fire config
 * @param st - station state
 * @returns 0 to 1
 */
export function smokeLevel(fire: FireConfig, st: StationState | undefined): number {
  if (!st || st.fire !== undefined || st.thing?.kind !== 'ingredient' || st.thing.item.cook !== 'burnt') return 0;
  const burnAt = burnTicksOf(st);
  if (burnAt === null) return 0;
  const sinceBurnt = st.progressTicks - burnAt;
  const warnAt = ticks(fire.igniteAfterSec) - ticks(fire.warnSec);
  if (sinceBurnt < warnAt) return 0;
  return Math.min(1, (sinceBurnt - warnAt + 1) / ticks(fire.warnSec));
}

/**
 * Set a station on fire. Whatever is cooking on it burns up (it is trashed afterwards like any
 * burnt food) and its clock jumps past the ignition point, so putting the fire out never lets
 * the same food ignite a second time.
 * @param st - the station to ignite
 * @param fire - the level's fire config
 */
function ignite(st: StationState, fire: FireConfig): void {
  st.fire = 0;
  if (st.thing?.kind === 'ingredient') {
    st.thing.item.cook = 'burnt';
    const burnAt = burnTicksOf(st) ?? 0;
    st.progressTicks = Math.max(st.progressTicks, burnAt + ticks(fire.igniteAfterSec) + 1);
  }
}

/**
 * The next heat station a fire spreads to: the first adjacent heat station (level order) that
 * is not already burning.
 * @param s - state
 * @param level - level
 * @param from - the burning station
 * @returns the neighbour, or null when every neighbour burns already
 */
function spreadTarget(s: GameState, level: LevelDef, from: StationDef): StationDef | null {
  return (
    level.stations.find(
      (d) =>
        isHeatKind(d.kind) &&
        Math.abs(d.pos.x - from.pos.x) + Math.abs(d.pos.y - from.pos.y) === 1 &&
        !isOnFire(s.stations[d.id]),
    ) ?? null
  );
}

/**
 * One tick of fire: tick down the extinguisher, warn about and ignite burnt food, and spread
 * fires that were ignored. Runs after the heat update, so it sees this tick's burnt food.
 * @param s - working copy of the state
 * @param level - level definition
 * @param events - event sink
 */
export function updateFire(s: GameState, level: LevelDef, events: GameEvent[]): void {
  const fire = level.fire;
  if (!fire) return;
  const igniteAt = ticks(fire.igniteAfterSec);
  const warnAt = igniteAt - ticks(fire.warnSec);
  const spreadEvery = ticks(fire.spreadAfterSec);

  // Fires already burning at the start of the tick; new ones start counting next tick.
  const burning = level.stations.filter((d) => isHeatKind(d.kind) && isOnFire(s.stations[d.id]));
  for (const def of level.stations) {
    const st = s.stations[def.id];
    if (!st) continue;
    if (def.kind === 'extinguisher') {
      if (st.progressTicks > 0) st.progressTicks -= 1;
      continue;
    }
    if (!isHeatKind(def.kind) || isOnFire(st)) continue;
    const burnAt = burnTicksOf(st);
    if (burnAt === null || st.thing?.kind !== 'ingredient' || st.thing.item.cook !== 'burnt') continue;
    const sinceBurnt = st.progressTicks - burnAt;
    if (sinceBurnt === warnAt) events.push({ type: 'smoking', stationId: def.id });
    if (sinceBurnt === igniteAt) {
      ignite(st, fire);
      events.push({ type: 'ignited', stationId: def.id });
    }
  }

  for (const def of burning) {
    const st = s.stations[def.id];
    if (!st || st.fire === undefined) continue;
    st.fire += 1;
    if (st.fire % spreadEvery !== 0) continue;
    const next = spreadTarget(s, level, def);
    const target = next && s.stations[next.id];
    if (next && target) {
      ignite(target, fire);
      events.push({ type: 'ignited', stationId: next.id, from: def.id });
    }
  }
}

/**
 * Put out a fire with the extinguisher: the longest-burning fire (first in level order on a
 * tie), one per use, then the extinguisher recharges. The burnt food stays to be trashed.
 * @param s - working copy of the state
 * @param level - level definition
 * @param chefId - the chef spraying
 * @param def - the extinguisher station
 * @param st - its state (`progressTicks` is its cooldown)
 * @param events - event sink
 * @returns null when it worked, otherwise why it did not
 */
export function useExtinguisher(
  s: GameState,
  level: LevelDef,
  chefId: number,
  def: StationDef,
  st: StationState,
  events: GameEvent[],
): 'recharging' | 'invalid' | null {
  const fire = level.fire;
  if (!fire) return 'invalid';
  if (st.progressTicks > 0) return 'recharging';
  let target: StationDef | null = null;
  for (const d of level.stations) {
    const ds = s.stations[d.id];
    if (!ds || ds.fire === undefined) continue;
    if (!target || ds.fire > (s.stations[target.id]?.fire ?? -1)) target = d;
  }
  const hit = target && s.stations[target.id];
  if (!target || !hit) return 'invalid';
  delete hit.fire;
  st.progressTicks = ticks(fire.extinguisherCooldownSec);
  events.push({ type: 'extinguished', chef: chefId, stationId: target.id, extinguisherId: def.id });
  return null;
}
