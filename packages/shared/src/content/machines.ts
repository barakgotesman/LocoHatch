import type { MachineStationKind } from './types.js';

/** One thing a machine can make: which ingredients go in, what comes out, and how long it takes. */
export interface MachineRecipe {
  /** Ingredient ids that must all be inside (each ready to plate), in any order. */
  inputs: string[];
  /** Ingredient id of the result; it is an ordinary ingredient, so recipes can ask for it. */
  output: string;
  /** Seconds of work once the last input is in. */
  workSec: number;
}

/**
 * A combine station, declared as data. Adding a machine is a new entry here, a station kind and
 * a model; the engine has no per-machine code.
 */
export interface MachineDef {
  kind: MachineStationKind;
  /**
   * True: the chef must stay and the work only advances while they stand there (like chopping;
   * walking away pauses it). False: it runs by itself once loaded, like a grill.
   */
  attended: boolean;
  recipes: MachineRecipe[];
}

export const MACHINES: Record<MachineStationKind, MachineDef> = {
  // The drink tap: squeeze a chopped lemon into a cup. The chef holds it under the tap.
  tap: {
    kind: 'tap',
    attended: true,
    recipes: [{ inputs: ['cup', 'lemon'], output: 'lemonade', workSec: 2.5 }],
  },
  // The blender runs on its own, so a chef can start a shake and go and plate a burger.
  blender: {
    kind: 'blender',
    attended: false,
    recipes: [
      { inputs: ['iceCream', 'strawberry'], output: 'strawberryShake', workSec: 4 },
      { inputs: ['iceCream', 'chocolate'], output: 'chocolateShake', workSec: 4 },
    ],
  },
  // The pizza table: rolled dough, sauce and cheese plus the toppings that name the pizza. Every
  // pizza has at least one topping of its own, so no recipe is a part of another and the table
  // never starts a plain pizza while a chef is still loading the toppings.
  pizzaTable: {
    kind: 'pizzaTable',
    attended: true,
    recipes: [
      { inputs: ['dough', 'sauce', 'cheese', 'basil'], output: 'margheritaPizza', workSec: 3 },
      { inputs: ['dough', 'sauce', 'cheese', 'pepperoni'], output: 'pepperoniPizza', workSec: 3 },
      { inputs: ['dough', 'sauce', 'cheese', 'mushroom', 'onion'], output: 'veggiePizza', workSec: 3.5 },
      { inputs: ['dough', 'sauce', 'cheese', 'ham', 'pineapple'], output: 'hawaiianPizza', workSec: 3.5 },
    ],
  },
};

/**
 * Whether a station kind is a combine machine.
 * @param kind - any station kind
 * @returns true when it has an entry in MACHINES
 */
export function isMachineKind(kind: string): kind is MachineStationKind {
  return Object.hasOwn(MACHINES, kind);
}

/**
 * The machine recipe that makes an ingredient, if any.
 * @param output - ingredient id
 * @returns the machine and recipe, or null when the ingredient is not machine-made
 */
export function producerOf(output: string): { machine: MachineDef; recipe: MachineRecipe } | null {
  for (const machine of Object.values(MACHINES)) {
    const recipe = machine.recipes.find((r) => r.output === output);
    if (recipe) return { machine, recipe };
  }
  return null;
}

/**
 * Whether every id in `part` can be matched to a distinct id in `whole`.
 * @param part - ids to place
 * @param whole - ids available
 * @returns true when part is a sub-multiset of whole
 */
export function isSubMultiset(part: readonly string[], whole: readonly string[]): boolean {
  const left = [...whole];
  for (const id of part) {
    const i = left.indexOf(id);
    if (i < 0) return false;
    left.splice(i, 1);
  }
  return true;
}

/**
 * Whether ids form exactly the inputs of a recipe, ignoring order.
 * @param have - ingredient ids inside the machine
 * @param recipe - a machine recipe
 * @returns true when have equals recipe.inputs as a multiset
 */
export function matchesInputs(have: readonly string[], recipe: MachineRecipe): boolean {
  return have.length === recipe.inputs.length && isSubMultiset(have, recipe.inputs);
}
