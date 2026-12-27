import { getIngredient } from '../../content/ingredients.js';
import { getLevel } from '../../content/levels.js';
import { getRecipe } from '../../content/recipes.js';
import type { LevelDef, StationDef } from '../../content/types.js';
import { createGame } from '../init.js';
import { step } from '../step.js';
import type { Command, GameState, IngredientItem, Thing } from '../types.js';

/**
 * FROZEN copy of the M2 bot, used only by golden.test.ts so levels 1-4 stay byte-identical. Do not edit.
 * Test-only scripted player for balance checks. It cooks for the oldest ticket one dish at a
 * time: start anything that needs heat, chop what needs chopping, grab a plate, fill it, serve.
 * It sends one tap whenever the chef is idle, so it never plays faster than a human could.
 * Not exported from the package.
 */

/**
 * Station kind that cooks an ingredient.
 * @param id - ingredient id
 * @returns the heat station kind, or null when it needs no heat
 */
function heatKind(id: string): StationDef['kind'] | null {
  return getIngredient(id).cook?.station ?? null;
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
export function legacyBotCommands(s: GameState): Command[] {
  const chef = s.chefs[0];
  if (!chef || chef.queue.length > 0 || chef.path.length > 0) return [];
  const level: LevelDef = getLevel(s.levelId);
  const tap = (stationId: string): Command[] => [{ type: 'tapStation', chef: 0, stationId }];
  const stations = (kind: StationDef['kind']): StationDef[] => level.stations.filter((d) => d.kind === kind);
  const at = (def: StationDef): IngredientItem | null => looseItem(s.stations[def.id]?.thing);
  const crateOf = (id: string): StationDef | undefined => stations('crate').find((d) => d.ingredient === id);
  const trash = stations('trash')[0]!;
  const held = chef.held;

  // Clear burnt food off the heat first: it is useless and blocks the station.
  for (const def of [...stations('grill'), ...stations('fryer')]) {
    if (at(def)?.cook === 'burnt') return held ? tap(trash.id) : tap(def.id);
  }

  const ticket = s.tickets[0];
  if (!ticket) return held?.kind === 'ingredient' ? tap(trash.id) : [];
  const want = getRecipe(ticket.recipeId).items;

  if (held?.kind === 'plate') {
    const missing = missingItems(want, held.items);
    // The ticket this plate was for walked out: start over.
    if (!missing) return tap(trash.id);
    if (missing.length === 0) return tap(stations('hatch')[1]?.id ?? stations('hatch')[0]!.id);
    for (const id of missing) {
      const kind = heatKind(id);
      if (kind) {
        const heat = stations(kind).find((d) => at(d)?.id === id && at(d)?.cook === 'cooked');
        if (heat) return tap(heat.id);
        continue;
      }
      if (getIngredient(id).chop) {
        const board = stations('board').find((d) => at(d)?.id === id && at(d)?.chopped);
        if (board) return tap(board.id);
        continue;
      }
      return tap(crateOf(id)!.id);
    }
    // Everything left is still cooking.
    return [];
  }

  if (held?.kind === 'ingredient') {
    const kind = heatKind(held.item.id);
    if (kind && held.item.cook === 'raw') {
      const free = stations(kind).find((d) => !s.stations[d.id]?.thing);
      if (free) return tap(free.id);
    }
    if (getIngredient(held.item.id).chop && !held.item.chopped) {
      const free = stations('board').find((d) => !s.stations[d.id]?.thing);
      if (free) return tap(free.id);
    }
    return tap(trash.id);
  }

  // Hands empty. Count what is already in progress so nothing is prepared twice.
  for (const id of want) {
    const kind = heatKind(id);
    if (kind && !stations(kind).some((d) => at(d)?.id === id)) return tap(crateOf(id)!.id);
    if (getIngredient(id).chop) {
      const board = stations('board').find((d) => at(d)?.id === id);
      if (!board) return tap(crateOf(id)!.id);
      // A cut that was interrupted: go back and finish it.
      if (!at(board)?.chopped) return tap(board.id);
    }
  }
  return tap(stations('plateRack')[0]!.id);
}

/**
 * Play a whole level with the bot.
 * @param levelId - level to play
 * @param seed - RNG seed
 * @returns the final state
 */
export function legacyPlayLevel(levelId: string, seed: number): GameState {
  let s = createGame(levelId, seed);
  while (s.phase === 'playing') s = step(s, legacyBotCommands(s)).state;
  return s;
}
