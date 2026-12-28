import type { CookState, HeatStationKind, StationKind, Thing } from '@loco/shared';

/**
 * Named ids the renderer keys its models on, so no model code compares against bare string
 * literals. Station kinds are checked against the engine's StationKind union, so a typo or a
 * renamed kind fails the build.
 *
 * Ingredient ids belong to content: once `packages/shared/src/content` exports its own id
 * constants, INGREDIENT should re-export those instead of declaring them here.
 */
export const STATION = {
  crate: 'crate',
  counter: 'counter',
  grill: 'grill',
  board: 'board',
  fryer: 'fryer',
  toaster: 'toaster',
  oven: 'oven',
  sauce: 'sauce',
  tap: 'tap',
  blender: 'blender',
  pizzaTable: 'pizzaTable',
  generator: 'generator',
  fuseBox: 'fuseBox',
  plateRack: 'plateRack',
  hatch: 'hatch',
  trash: 'trash',
  sink: 'sink',
  extinguisher: 'extinguisher',
  cart: 'cart',
} as const satisfies Record<StationKind, StationKind>;

/** Stations that cook food unattended (they get heat glow, steam and a cook bar). */
const HEAT_STATIONS: ReadonlySet<string> = new Set<HeatStationKind>([STATION.grill, STATION.fryer, STATION.toaster, STATION.oven]);

/**
 * Whether a station kind cooks on its own.
 * @param kind - station kind
 * @returns true for grills, fryers, toasters and ovens
 */
export function isHeatStation(kind: string): kind is HeatStationKind {
  return HEAT_STATIONS.has(kind);
}

/** The two kinds of Thing a station or chef can carry. */
export const THING = {
  ingredient: 'ingredient',
  plate: 'plate',
} as const satisfies Record<Thing['kind'], Thing['kind']>;

/** Ingredient ids that have a model of their own. */
export const INGREDIENT = {
  bun: 'bun',
  patty: 'patty',
  lettuce: 'lettuce',
  tomato: 'tomato',
  cheese: 'cheese',
  fries: 'fries',
  onion: 'onion',
  steak: 'steak',
  toastedBun: 'toastedBun',
  sauce: 'sauce',
  cup: 'cup',
  lemon: 'lemon',
  lemonade: 'lemonade',
  iceCream: 'iceCream',
  strawberry: 'strawberry',
  chocolate: 'chocolate',
  strawberryShake: 'strawberryShake',
  chocolateShake: 'chocolateShake',
  dough: 'dough',
  pepperoni: 'pepperoni',
  mushroom: 'mushroom',
  ham: 'ham',
  pineapple: 'pineapple',
  basil: 'basil',
  margheritaPizza: 'margheritaPizza',
  pepperoniPizza: 'pepperoniPizza',
  veggiePizza: 'veggiePizza',
  hawaiianPizza: 'hawaiianPizza',
  margheritaSlices: 'margheritaSlices',
  pepperoniSlices: 'pepperoniSlices',
  veggieSlices: 'veggieSlices',
  hawaiianSlices: 'hawaiianSlices',
  pita: 'pita',
  hummus: 'hummus',
  falafel: 'falafel',
  eggplant: 'eggplant',
  egg: 'egg',
  tahini: 'tahini',
  fish: 'fish',
} as const;

export type IngredientId = (typeof INGREDIENT)[keyof typeof INGREDIENT];

/** Engine cook states, named for readable comparisons. */
export const COOK = {
  raw: 'raw',
  cooked: 'cooked',
  burnt: 'burnt',
} as const satisfies Record<CookState, CookState>;
