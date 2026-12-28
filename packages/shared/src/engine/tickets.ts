import { getIngredient } from '../content/ingredients.js';
import { comboFinishBonus, comboPatienceMult } from '../content/combos.js';
import { getModifier } from '../content/modifiers.js';
import { getRecipe } from '../content/recipes.js';
import type { LevelDef, ModifierConfig, ModifierKind, RecipeDef, TicketModifier } from '../content/types.js';
import { TICKS_PER_SEC } from './constants.js';
import { matchesOrder } from './layers.js';
import { nextFloat, nextInt } from './rng.js';
import type { IngredientItem, Ticket } from './types.js';

/**
 * Ingredient ids a plate must hold (any order) to satisfy a recipe with a twist.
 * @param recipe - the ordered recipe
 * @param modifier - the ticket twist, if any
 * @returns the required ingredient ids
 */
export function requiredItems(recipe: RecipeDef, modifier: TicketModifier | undefined): string[] {
  if (modifier?.kind === 'extra') return [...recipe.items, modifier.ingredient];
  if (modifier?.kind === 'remove') {
    const at = recipe.items.indexOf(modifier.ingredient);
    return recipe.items.filter((_, i) => i !== at);
  }
  return [...recipe.items];
}

/**
 * Whether a plate satisfies a ticket: the right ingredients, and for a well-done ticket every
 * copy of the named ingredient pulled in the well-done window.
 * @param ticket - the open ticket
 * @param items - what is on the plate
 * @returns true if the ticket accepts the plate
 */
export function ticketAccepts(ticket: Ticket, items: readonly IngredientItem[]): boolean {
  if (ticket.combo) return comboPartIndex(ticket, items) >= 0;
  const recipe = getRecipe(ticket.recipeId);
  // Ordered dishes (sabich): the layers must be exactly in order, so a plate built in the wrong order never serves.
  if (recipe.ordered) return matchesOrder(recipe, items);
  const want = requiredItems(recipe, ticket.modifier).sort().join(',');
  if (items.map((i) => i.id).sort().join(',') !== want) return false;
  const mod = ticket.modifier;
  if (mod?.kind === 'wellDone') return items.filter((i) => i.id === mod.ingredient).every((i) => i.wellDone === true);
  return true;
}

/**
 * Which still-open part of a combo ticket a plate satisfies (first match wins).
 * @param ticket - a combo ticket
 * @param items - what is on the plate
 * @returns the part index, or -1 when it is no combo ticket or the plate fits no open part
 */
export function comboPartIndex(ticket: Ticket, items: readonly IngredientItem[]): number {
  const combo = ticket.combo;
  if (!combo) return -1;
  const have = items.map((i) => i.id).sort().join(',');
  return combo.recipes.findIndex((id, i) => !combo.done[i] && requiredItems(getRecipe(id), undefined).sort().join(',') === have);
}

/**
 * The recipe a chef should cook next for a ticket: the first unserved part of a combo, or the
 * ticket's own recipe. Used by the test bot.
 * @param ticket - any ticket
 * @returns the recipe id
 */
export function nextRecipeId(ticket: Ticket): string {
  const combo = ticket.combo;
  if (!combo) return ticket.recipeId;
  const i = combo.done.findIndex((d) => !d);
  return combo.recipes[i < 0 ? 0 : i] ?? ticket.recipeId;
}

/**
 * Base points of a ticket before tip, perfect bonuses and the streak multiplier.
 * @param ticket - the ticket
 * @returns recipe value adjusted by the twist
 */
export function ticketValue(ticket: Ticket): number {
  if (ticket.combo) {
    return ticket.combo.recipes.reduce((sum, id) => sum + getRecipe(id).value, 0) + comboFinishBonus(ticket.combo.recipes.length);
  }
  const value = getRecipe(ticket.recipeId).value;
  if (!ticket.modifier) return value;
  const def = getModifier(ticket.modifier.kind);
  return Math.round(value * def.valueMult + def.valueBonus);
}

/**
 * Patience of a new ticket in ticks.
 * @param level - level definition
 * @param modifier - the ticket twist, if any
 * @param parts - number of combo parts when the ticket is a combo (one shared timer scaled by data)
 * @returns total patience ticks
 */
export function ticketPatienceTicks(level: LevelDef, modifier: TicketModifier | undefined, parts = 1): number {
  const mult = (modifier ? getModifier(modifier.kind).patienceMult : 1) * (parts > 1 ? comboPatienceMult(parts) : 1);
  return Math.round(level.patienceSec * TICKS_PER_SEC * mult);
}

/**
 * Whether a cooked item pulled after `cookTicks` on the heat is in the well-done window: the
 * last stretch before it would burn. Pure data lookup, no state.
 * @param item - the ingredient on the heat
 * @param cookTicks - ticks it has spent on the heat
 * @returns true when well done
 */
export function isWellDone(item: IngredientItem, cookTicks: number): boolean {
  const cook = getIngredient(item.id).cook;
  const windowSec = getModifier('wellDone').wellDoneWindowSec ?? 0;
  if (!cook || item.cook !== 'cooked') return false;
  const burnAt = Math.round(cook.burnSec * TICKS_PER_SEC);
  return cookTicks >= burnAt - Math.round(windowSec * TICKS_PER_SEC) && cookTicks < burnAt;
}

/**
 * Twist kinds that make sense for a recipe under a level's config.
 * @param config - the level's modifier config
 * @param recipe - the recipe just rolled
 * @returns each usable kind
 */
function candidates(config: ModifierConfig, recipe: RecipeDef): ModifierKind[] {
  // An ordered dish is fixed layer by layer, so a twist (extra or left out) would contradict it.
  if (recipe.ordered) return [];
  return config.allowed.filter((kind) => {
    switch (kind) {
      case 'extra':
        return (config.extraIngredients ?? []).some((id) => !recipe.items.includes(id));
      case 'remove':
        // Keep at least one ingredient on the plate.
        return recipe.items.length > 1 && (config.removable ?? []).some((id) => recipe.items.includes(id));
      case 'wellDone':
        return recipe.items.some((id) => getIngredient(id).cook);
      case 'special':
        return true;
    }
  });
}

/**
 * Maybe give a freshly rolled ticket a twist. Uses the seeded RNG, and only ever runs for levels
 * that have a modifier config, so plain levels keep their exact random sequence.
 * @param holder - the working state, carrying `rng`
 * @param level - level definition (must have `modifiers`)
 * @param openTickets - tickets currently open, to enforce the cap
 * @param recipe - the recipe of the new ticket
 * @returns the twist, or undefined for a plain ticket
 */
export function rollModifier(
  holder: { rng: number },
  level: LevelDef,
  openTickets: readonly Ticket[],
  recipe: RecipeDef,
): TicketModifier | undefined {
  const config = level.modifiers;
  if (!config) return undefined;
  if (openTickets.filter((t) => t.modifier).length >= config.maxOpen) return undefined;
  if (nextFloat(holder) >= config.chance) return undefined;
  const kinds = candidates(config, recipe);
  if (kinds.length === 0) return undefined;
  const kind = kinds[nextInt(holder, kinds.length)]!;
  const pick = (pool: string[]): string => pool[nextInt(holder, pool.length)]!;
  switch (kind) {
    case 'extra':
      return { kind, ingredient: pick((config.extraIngredients ?? []).filter((id) => !recipe.items.includes(id))) };
    case 'remove':
      return { kind, ingredient: pick((config.removable ?? []).filter((id) => recipe.items.includes(id))) };
    case 'wellDone':
      return { kind, ingredient: pick(recipe.items.filter((id) => getIngredient(id).cook)) };
    case 'special':
      return { kind };
  }
}

/**
 * Maybe turn a freshly rolled ticket into a combo. Uses the seeded RNG and only ever runs for
 * levels with a `combos` block, so plain levels keep their exact random sequence. Draws: one float
 * for the chance (skipped when the open-combo cap is reached), then one float for the weighted pick.
 * @param holder - the working state, carrying `rng`
 * @param level - level definition
 * @param openTickets - tickets currently open, to enforce the cap
 * @returns the part recipe ids, or undefined for a normal ticket
 */
export function rollCombo(holder: { rng: number }, level: LevelDef, openTickets: readonly Ticket[]): string[] | undefined {
  const config = level.combos;
  if (!config || config.options.length === 0) return undefined;
  if (openTickets.filter((t) => t.combo).length >= config.maxOpen) return undefined;
  if (nextFloat(holder) >= config.chance) return undefined;
  const total = config.options.reduce((sum, o) => sum + o.weight, 0);
  let roll = nextFloat(holder) * total;
  for (const option of config.options) {
    roll -= option.weight;
    if (roll < 0) return [...option.recipes];
  }
  return [...config.options[config.options.length - 1]!.recipes];
}
