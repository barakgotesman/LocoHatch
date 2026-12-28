import { cookOf, getIngredient, stepsOf } from '../../content/ingredients.js';
import { getLevel } from '../../content/levels.js';
import { MACHINES, isMachineKind, isSubMultiset, producerOf } from '../../content/machines.js';
import { getRecipe } from '../../content/recipes.js';
import type { LevelDef, StationDef } from '../../content/types.js';
import { createGame } from '../init.js';
import { isReady, nextStep } from '../prep.js';
import { step } from '../step.js';
import { nextRecipeId } from '../tickets.js';
import type { Command, GameState, IngredientItem, Thing } from '../types.js';

/**
 * Test-only scripted player for balance checks. It cooks for the oldest ticket one dish at a
 * time: start anything that needs heat, chop what needs chopping, load machines, grab a plate,
 * fill it, serve. It sends one tap whenever the chef is idle, so it never plays faster than a
 * human could. Not exported from the package.
 */

/** Station kinds that cook unattended. */
const HEAT_KINDS: readonly StationDef['kind'][] = ['grill', 'fryer', 'toaster', 'oven'];

/**
 * Station kind that cooks an ingredient.
 * @param id - ingredient id
 * @returns the heat station kind, or null when it needs no heat
 */
function heatKind(id: string): StationDef['kind'] | null {
  return cookOf(getIngredient(id))?.station ?? null;
}

/**
 * Whether an ingredient is cut on a board at some point.
 * @param id - ingredient id
 * @returns true when one of its steps is chopping
 */
function needsBoard(id: string): boolean {
  return stepsOf(getIngredient(id)).some((st) => st.kind === 'chop');
}

/**
 * Remove one occurrence of each item of `have` from `want`.
 * @param want - ingredient ids needed
 * @param have - ingredients already on the plate
 * @returns ids still missing, or null if the plate holds something the recipe does not want
 */
function missingItems(want: readonly string[], have: readonly IngredientItem[]): string[] | null {
  const left = [...want];
  for (const item of have) {
    const i = left.indexOf(item.id);
    if (i < 0) return null;
    left.splice(i, 1);
  }
  return left;
}

/**
 * The ingredient sitting on a station, if any.
 * @param thing - station contents
 * @returns the loose ingredient, or null
 */
function looseItem(thing: Thing | null | undefined): IngredientItem | null {
  return thing?.kind === 'ingredient' ? thing.item : null;
}

/**
 * Pick the next tap for chef 0.
 * @param s - current state
 * @returns at most one command
 */
export function botCommands(s: GameState): Command[] {
  const chef = s.chefs[0];
  if (!chef || chef.queue.length > 0 || chef.path.length > 0) return [];
  const level: LevelDef = getLevel(s.levelId);
  const tap = (stationId: string): Command[] => [{ type: 'tapStation', chef: 0, stationId }];
  const stations = (kind: StationDef['kind']): StationDef[] => level.stations.filter((d) => d.kind === kind);
  const at = (def: StationDef): IngredientItem | null => looseItem(s.stations[def.id]?.thing);
  const inputsOf = (def: StationDef): string[] => (s.stations[def.id]?.inputs ?? []).map((i) => i.id);
  /** A crate or sauce dispenser handing out this ingredient. */
  const dispenserOf = (id: string): StationDef =>
    [...stations('crate'), ...stations('sauce')].find((d) => d.ingredient === id)!;
  const trash = stations('trash')[0]!;
  const held = chef.held;

  // A blown fuse stops the machines: go and reset it before anything else.
  if (s.power?.blown) {
    const fuse = stations('fuseBox')[0];
    if (fuse) return tap(fuse.id);
  }
  // Fire first (levels with fire only): spray whatever burns, hands full or not. A burning
  // station cannot be used, so nothing else could make progress there anyway.
  const extinguisher = stations('extinguisher')[0];
  if (extinguisher && level.stations.some((d) => s.stations[d.id]?.fire !== undefined)) return tap(extinguisher.id);

  // Clear burnt food off the heat first: it is useless and blocks the station.
  for (const def of HEAT_KINDS.flatMap((k) => stations(k))) {
    if (at(def)?.cook === 'burnt') return held ? tap(trash.id) : tap(def.id);
  }

  /**
   * The next tap that moves a machine-made ingredient forward, or null when nothing can be done
   * right now (it is working, waiting to be collected, or has no free machine).
   * @param id - the machine-made ingredient
   * @returns a command, or null
   */
  const feedMachine = (id: string): Command[] | null => {
    const prod = producerOf(id);
    if (!prod) return null;
    const machines = stations(prod.machine.kind);
    // A machine-made food that also needs heat (a pizza) is waiting on the machine to be moved to the
    // oven, or is already baking: either way another one must not be started.
    const raws = machines.find((d) => at(d)?.id === id);
    if (raws) return heatKind(id) ? tap(raws.id) : null;
    const hk = heatKind(id);
    if (hk && stations(hk).some((d) => at(d)?.id === id)) return null;
    const mach =
      machines.find((d) => !s.stations[d.id]?.thing && inputsOf(d).length > 0 && isSubMultiset(inputsOf(d), prod.recipe.inputs)) ??
      machines.find((d) => !s.stations[d.id]?.thing && inputsOf(d).length === 0);
    if (!mach) return null;
    const remaining = [...prod.recipe.inputs];
    for (const have of inputsOf(mach)) remaining.splice(remaining.indexOf(have), 1);
    for (const x of remaining) {
      const hk = heatKind(x);
      if (hk) {
        const heat = stations(hk).find((d) => at(d)?.id === x);
        if (heat) {
          if (at(heat)?.cook === 'cooked') return tap(heat.id);
          continue;
        }
        return tap(dispenserOf(x).id);
      }
      if (needsBoard(x)) {
        const board = stations('board').find((d) => at(d)?.id === x);
        if (board) return tap(board.id);
        return tap(dispenserOf(x).id);
      }
      return tap(dispenserOf(x).id);
    }
    return null;
  };

  // Dirty-plate levels: wash while idle, and whenever the racks are nearly empty (never needed elsewhere).
  const sink = stations('sink')[0];
  const washing = (): Command[] | null => (sink && !held && (s.dirty ?? 0) > 0 ? tap(sink.id) : null);

  const ticket = s.tickets[0];
  if (!ticket) return held?.kind === 'ingredient' ? tap(trash.id) : (washing() ?? []);
  // A combo ticket is served one part at a time: cook the first part still open.
  const recipe = getRecipe(nextRecipeId(ticket));
  // Ordered dishes (sabich): layers go on bottom first, so only the next layer may be reached for.
  const order = recipe.ordered ? (recipe.order ?? recipe.items) : null;
  const want = order ?? recipe.items;

  if (held?.kind === 'plate') {
    let missing = missingItems(want, held.items);
    if (order && missing) {
      const onPlate = held.items.map((i) => i.id);
      // A plate built out of order can never serve: start over.
      missing = onPlate.every((id, i) => order[i] === id) ? order.slice(onPlate.length, onPlate.length + 1) : null;
    }
    // The ticket this plate was for walked out: start over.
    if (!missing) return tap(trash.id);
    if (missing.length === 0) return tap(stations('hatch')[1]?.id ?? stations('hatch')[0]!.id);
    for (const id of missing) {
      const prod = producerOf(id);
      if (prod) {
        const ready = stations(prod.machine.kind).find((d) => at(d)?.id === id && isReady(at(d)!));
        if (ready) return tap(ready.id);
        // A made dish that still needs heat (a pizza) is collected from the oven once baked.
        const hk = heatKind(id);
        const baked = hk ? stations(hk).find((d) => at(d)?.id === id && at(d)?.cook === 'cooked') : undefined;
        if (baked) return tap(baked.id);
        continue;
      }
      const kind = heatKind(id);
      if (kind) {
        const heat = stations(kind).find((d) => at(d)?.id === id && at(d)?.cook === 'cooked');
        if (heat) return tap(heat.id);
        continue;
      }
      if (needsBoard(id)) {
        const board = stations('board').find((d) => at(d)?.id === id && isReady(at(d)!));
        if (board) return tap(board.id);
        continue;
      }
      return tap(dispenserOf(id).id);
    }
    // Everything left is still cooking or working.
    return [];
  }

  if (held?.kind === 'ingredient') {
    const next = nextStep(held.item);
    if (next?.kind === 'cook' && held.item.cook === 'raw') {
      const free = stations(next.station).find((d) => !s.stations[d.id]?.thing);
      if (free) return tap(free.id);
    }
    if (next?.kind === 'chop') {
      const free = stations('board').find((d) => !s.stations[d.id]?.thing);
      if (free) return tap(free.id);
    }
    if (isReady(held.item)) {
      // A finished ingredient may be an input for a machine that has room for it.
      const target = level.stations.find((d) => {
        if (!isMachineKind(d.kind) || s.stations[d.id]?.thing) return false;
        const next = [...inputsOf(d), held.item.id];
        return MACHINES[d.kind].recipes.some((r) => isSubMultiset(next, r.inputs));
      });
      if (target) return tap(target.id);
    }
    return tap(trash.id);
  }

  // Hands empty. Count what is already in progress so nothing is prepared twice.
  for (const id of want) {
    if (producerOf(id)) {
      const hk = heatKind(id);
      if (hk) {
        // Made, but not baked yet: carry it from the machine to the heat, then leave it there.
        const made = stations(producerOf(id)!.machine.kind).find((d) => at(d)?.id === id);
        if (made) return tap(made.id);
        if (stations(hk).some((d) => at(d)?.id === id)) continue;
      }
      const act = feedMachine(id);
      if (act) return act;
      continue;
    }
    const kind = heatKind(id);
    if (kind && !stations(kind).some((d) => at(d)?.id === id)) return tap(dispenserOf(id).id);
    if (needsBoard(id)) {
      const board = stations('board').find((d) => at(d)?.id === id);
      if (!board) return tap(dispenserOf(id).id);
      // A cut that was interrupted: go back and finish it.
      if (!isReady(at(board)!) && nextStep(at(board)!)?.kind === 'chop') return tap(board.id);
    }
  }
  if (s.plates <= 1) {
    const wash = washing();
    if (wash) return wash;
  }
  return tap(stations('plateRack')[0]!.id);
}

/**
 * Play a whole level with the bot.
 * @param levelId - level to play
 * @param seed - RNG seed
 * @param players - chefs in the kitchen; the bot drives chef 0 and the others stand still
 * @returns the final state
 */
export function playLevel(levelId: string, seed: number, players = 1): GameState {
  let s = createGame(levelId, seed, players);
  while (s.phase === 'playing') s = step(s, botCommands(s)).state;
  return s;
}
