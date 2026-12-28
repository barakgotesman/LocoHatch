import { PITA_RECIPES } from './campaign/pitaFamily.js';
import { FISH_RECIPES } from './campaign/fish.js';
import { SABICH_RECIPES } from './campaign/sabich.js';
import { SHAKSHUKA_RECIPES } from './campaign/shakshuka.js';
import type { RecipeDef } from './types.js';

export const RECIPES: Record<string, RecipeDef> = {
  burger: { id: 'burger', name: 'Burger', items: ['bun', 'patty'], value: 100 },
  // Every extra prepared topping is worth more, since it costs a trip and some knife time.
  lettuceBurger: { id: 'lettuceBurger', name: 'Lettuce burger', items: ['bun', 'patty', 'lettuce'], value: 140 },
  tomatoBurger: { id: 'tomatoBurger', name: 'Tomato burger', items: ['bun', 'patty', 'tomato'], value: 140 },
  // Cheese needs no prep, so it adds less than a chopped topping.
  cheeseburger: { id: 'cheeseburger', name: 'Cheeseburger', items: ['bun', 'patty', 'cheese'], value: 120 },
  deluxe: { id: 'deluxe', name: 'Deluxe', items: ['bun', 'patty', 'cheese', 'lettuce'], value: 170 },
  fries: { id: 'fries', name: 'Fries', items: ['fries'], value: 80 },
  onionBurger: { id: 'onionBurger', name: 'Onion burger', items: ['bun', 'patty', 'onion'], value: 150 },
  // Sauce needs no prep, so like cheese it adds a step but little value.
  specialBurger: { id: 'specialBurger', name: 'Special burger', items: ['bun', 'patty', 'cheese', 'sauce'], value: 150 },
  // Sub-recipe: "lemonade" is made by the drink tap, then plated like any ingredient.
  lemonade: { id: 'lemonade', name: 'Lemonade', items: ['lemonade'], value: 110 },
  // A two-part order on one plate: the cheapest way to ask for more than one thing at once.
  burgerAndLemonade: { id: 'burgerAndLemonade', name: 'Burger and lemonade', items: ['bun', 'patty', 'lemonade'], value: 220 },
  steakBurger: { id: 'steakBurger', name: 'Steak burger', items: ['toastedBun', 'steak', 'cheese', 'sauce'], value: 250 },
  // Board only, no bun and no heat: all knife work.
  salad: { id: 'salad', name: 'Salad', items: ['lettuce', 'tomato', 'onion'], value: 190 },
  strawberryShake: { id: 'strawberryShake', name: 'Strawberry shake', items: ['strawberryShake'], value: 150 },
  chocolateShake: { id: 'chocolateShake', name: 'Chocolate shake', items: ['chocolateShake'], value: 120 },

  // Pizzas: whole, straight from the oven. A pizza with more toppings costs more trips and knife work.
  margherita: { id: 'margherita', name: 'Margherita', items: ['margheritaPizza'], value: 230 },
  pepperoniPizza: { id: 'pepperoniPizza', name: 'Pepperoni pizza', items: ['pepperoniPizza'], value: 250 },
  veggiePizza: { id: 'veggiePizza', name: 'Veggie pizza', items: ['veggiePizza'], value: 300 },
  hawaiianPizza: { id: 'hawaiianPizza', name: 'Hawaiian pizza', items: ['hawaiianPizza'], value: 320 },
  // The same pizzas cut into slices: one more trip to a board, so a little more than the whole one.
  margheritaSlices: { id: 'margheritaSlices', name: 'Margherita slices', items: ['margheritaSlices'], value: 270 },
  pepperoniSlices: { id: 'pepperoniSlices', name: 'Pepperoni slices', items: ['pepperoniSlices'], value: 290 },
  veggieSlices: { id: 'veggieSlices', name: 'Veggie slices', items: ['veggieSlices'], value: 340 },
  hawaiianSlices: { id: 'hawaiianSlices', name: 'Hawaiian slices', items: ['hawaiianSlices'], value: 360 },

  // White City: pita dishes (content/campaign/pitaFamily.ts).
  ...PITA_RECIPES,
  ...SABICH_RECIPES,
  ...SHAKSHUKA_RECIPES,
  ...FISH_RECIPES,
};

/**
 * Look up a recipe.
 * @param id - recipe id
 * @returns the definition
 * @throws if the id is unknown
 */
export function getRecipe(id: string): RecipeDef {
  const def = RECIPES[id];
  if (!def) throw new Error(`Unknown recipe: ${id}`);
  return def;
}
