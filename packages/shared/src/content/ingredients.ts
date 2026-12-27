import type { CookDef, IngredientDef, ProcessStep } from './types.js';

export const INGREDIENTS: Record<string, IngredientDef> = {
  bun: { id: 'bun', name: 'Bun' },
  patty: { id: 'patty', name: 'Patty', cook: { station: 'grill', cookSec: 5, burnSec: 11, perfectSec: 1.5 } },
  lettuce: { id: 'lettuce', name: 'Lettuce', chop: { chopSec: 2 } },
  tomato: { id: 'tomato', name: 'Tomato', chop: { chopSec: 2.5 } },
  cheese: { id: 'cheese', name: 'Cheese' },
  // Fries take longer than a patty and burn sooner after, so the two timers drift apart.
  fries: { id: 'fries', name: 'Fries', cook: { station: 'fryer', cookSec: 7, burnSec: 12, perfectSec: 1.5 } },
  onion: { id: 'onion', name: 'Onion', chop: { chopSec: 2 } },
  // Steak is the long, slow grill job: it ties a grill up for most of a dish's lifetime.
  steak: { id: 'steak', name: 'Steak', cook: { station: 'grill', cookSec: 8, burnSec: 15, perfectSec: 1.5 } },
  // A toasted bun is a bun with its own cook step on the third kind of heat: short and easy to forget.
  toastedBun: { id: 'toastedBun', name: 'Toasted bun', cook: { station: 'toaster', cookSec: 3.5, burnSec: 7, perfectSec: 1 } },
  // Sauce comes from a dispenser straight onto the plate: no timer, one more step per dish.
  sauce: { id: 'sauce', name: 'Sauce' },
  cup: { id: 'cup', name: 'Cup' },
  lemon: { id: 'lemon', name: 'Lemon', chop: { chopSec: 2 } },
  // Made by the drink tap from a cup and a chopped lemon (see content/machines.ts).
  lemonade: { id: 'lemonade', name: 'Lemonade' },
  iceCream: { id: 'iceCream', name: 'Ice cream' },
  strawberry: { id: 'strawberry', name: 'Strawberry', chop: { chopSec: 1.5 } },
  chocolate: { id: 'chocolate', name: 'Chocolate' },
  // Made by the blender.
  strawberryShake: { id: 'strawberryShake', name: 'Strawberry shake' },
  chocolateShake: { id: 'chocolateShake', name: 'Chocolate shake' },
};

/**
 * Look up an ingredient definition.
 * @param id - ingredient id
 * @returns the definition
 * @throws if the id is unknown (a content bug, not a runtime condition)
 */
export function getIngredient(id: string): IngredientDef {
  const def = INGREDIENTS[id];
  if (!def) throw new Error(`Unknown ingredient: ${id}`);
  return def;
}

/**
 * The ordered preparation steps an ingredient needs before it can be plated.
 * @param def - ingredient definition
 * @returns `steps` when declared, otherwise the legacy chop then cook fields as steps
 */
export function stepsOf(def: IngredientDef): readonly ProcessStep[] {
  if (def.steps) return def.steps;
  const out: ProcessStep[] = [];
  if (def.chop) out.push({ kind: 'chop', ...def.chop });
  if (def.cook) out.push({ kind: 'cook', ...def.cook });
  return out;
}

/**
 * The cook definition of an ingredient, whether declared in `steps` or as the legacy field.
 * @param def - ingredient definition
 * @returns its cook definition, or undefined when it never needs heat
 */
export function cookOf(def: IngredientDef): CookDef | undefined {
  const step = stepsOf(def).find((s) => s.kind === 'cook');
  return step?.kind === 'cook' ? step : undefined;
}
