import * as THREE from 'three';
import { FOOD } from '../../theme';
import { COOK, INGREDIENT } from '../../ids';
import type { IngredientId } from '../../ids';
import { ModelBuilder, cyl, lathe, sphere } from '../build';
import type { BunLook, FoodItem, FoodModel } from './types';
import { bunCrown, bunHeel, cheese, fries, onion, patty, lettuce, sauce, steak, tomato } from './burger';
import { chocolate, cup, iceCream, lemon, lemonade, shake, strawberry } from './drinks';
import { basil, dough, ham, mushroom, pepperoni, pineapple, pizza } from './pizza';
import { egg, eggplant, falafel, fish, hummus, pita, tahini } from './levant';

/**
 * Plate: a turned dish with a raised rim.
 * @returns the plate
 */
export function plate(): FoodModel {
  const b = new ModelBuilder();
  b.add(
    lathe([[0, 0], [0.22, 0], [0.25, 0.01], [0.34, 0.035], [0.355, 0.045], [0.34, 0.05], [0.25, 0.03], [0, 0.03]], 24),
    FOOD.plate,
  );
  b.add(cyl(0.2, 0.2, 0.004, 24), FOOD.plateRim, { pos: [0, 0.031, 0] });
  // A colored pinstripe on the rim.
  b.add(new THREE.TorusGeometry(0.315, 0.008, 4, 32), '#3FA9D6', { pos: [0, 0.044, 0], rot: [Math.PI / 2, 0, 0] });
  return { geometry: b.build(), height: 0.03 };
}

/**
 * Anything without a model yet: a faceted gem shape, so a new ingredient is visible (and
 * obviously unfinished) instead of crashing the scene.
 * @returns the fallback
 */
function unknown(): FoodModel {
  const b = new ModelBuilder();
  b.add(sphere(0.16, 6, 4), FOOD.unknown, { pos: [0, 0.15, 0], scale: [1, 0.95, 1] });
  return { geometry: b.build(), height: 0.3 };
}

const cache = new Map<string, FoodModel>();

/**
 * Get a model by cache key, building it on first use.
 * @param key - cache key
 * @param build - builds the model when it is not cached yet
 * @returns the cached model
 */
export function cached(key: string, build: () => FoodModel): FoodModel {
  let m = cache.get(key);
  if (!m) {
    m = build();
    cache.set(key, m);
  }
  return m;
}

/** Models that are not an ingredient look of their own: bun halves, the plate, the fallback. */
export const PART = {
  bunHeel: 'part:bunHeel',
  bunCrown: 'part:bunCrown',
  plate: 'part:plate',
  unknown: 'part:unknown',
} as const;
type PartKey = (typeof PART)[keyof typeof PART];

const PART_BUILDERS: Record<PartKey, () => FoodModel> = {
  [PART.bunHeel]: bunHeel,
  [PART.bunCrown]: bunCrown,
  [PART.plate]: plate,
  [PART.unknown]: unknown,
};

/**
 * A loose bun: heel and crown together.
 * @returns the whole bun
 */
export function bunWhole(look: BunLook = 'normal'): FoodModel {
  const b = new ModelBuilder();
  b.addBaked(bunPart('heel', look).geometry);
  b.addBaked(bunPart('crown', look).geometry, { pos: [0, 0.072, 0] });
  return { geometry: b.build(), height: 0.23 };
}

/**
 * A bun half in a given look, cached.
 * @param half - heel or crown
 * @param look - plain or a toasted state
 * @returns the cached model
 */
export function bunPart(half: 'heel' | 'crown', look: BunLook): FoodModel {
  if (look === 'normal') return part(half === 'heel' ? PART.bunHeel : PART.bunCrown);
  return cached(`part:${half}:${look}`, () => (half === 'heel' ? bunHeel(look) : bunCrown(look)));
}

/**
 * A shared part model.
 * @param key - part key
 * @returns the cached model
 */
export function part(key: PartKey): FoodModel {
  return cached(key, PART_BUILDERS[key]);
}

/** Which item field changes an ingredient's look. */
const VARIES = { none: 'none', cook: 'cook', chop: 'chop' } as const;
type Varies = (typeof VARIES)[keyof typeof VARIES];

/**
 * How each ingredient's look is built, and which item fields change that look. The `varies`
 * field decides the cache key, so two items that look the same share one geometry.
 */
const INGREDIENT_MODELS: Record<IngredientId, { varies: Varies; build: (item: FoodItem) => FoodModel }> = {
  [INGREDIENT.bun]: { varies: VARIES.none, build: () => bunWhole() },
  [INGREDIENT.patty]: { varies: VARIES.cook, build: (i) => patty(i.cook) },
  [INGREDIENT.lettuce]: { varies: VARIES.chop, build: (i) => lettuce(!!i.chopped) },
  [INGREDIENT.tomato]: { varies: VARIES.chop, build: (i) => tomato(!!i.chopped) },
  [INGREDIENT.cheese]: { varies: VARIES.none, build: cheese },
  [INGREDIENT.fries]: { varies: VARIES.cook, build: (i) => fries(i.cook) },
  [INGREDIENT.onion]: { varies: VARIES.chop, build: (i) => onion(!!i.chopped) },
  [INGREDIENT.steak]: { varies: VARIES.cook, build: (i) => steak(i.cook) },
  [INGREDIENT.toastedBun]: { varies: VARIES.cook, build: (i) => bunWhole(i.cook) },
  [INGREDIENT.sauce]: { varies: VARIES.none, build: sauce },
  [INGREDIENT.cup]: { varies: VARIES.none, build: cup },
  [INGREDIENT.lemon]: { varies: VARIES.chop, build: (i) => lemon(!!i.chopped) },
  [INGREDIENT.lemonade]: { varies: VARIES.none, build: lemonade },
  [INGREDIENT.iceCream]: { varies: VARIES.none, build: iceCream },
  [INGREDIENT.strawberry]: { varies: VARIES.chop, build: (i) => strawberry(!!i.chopped) },
  [INGREDIENT.chocolate]: { varies: VARIES.none, build: chocolate },
  [INGREDIENT.strawberryShake]: { varies: VARIES.none, build: () => shake(FOOD.strawberryShake) },
  [INGREDIENT.chocolateShake]: { varies: VARIES.none, build: () => shake(FOOD.chocolateShake) },
  [INGREDIENT.dough]: { varies: VARIES.chop, build: (i) => dough(!!i.chopped) },
  [INGREDIENT.pepperoni]: { varies: VARIES.chop, build: (i) => pepperoni(!!i.chopped) },
  [INGREDIENT.mushroom]: { varies: VARIES.chop, build: (i) => mushroom(!!i.chopped) },
  [INGREDIENT.ham]: { varies: VARIES.chop, build: (i) => ham(!!i.chopped) },
  [INGREDIENT.pineapple]: { varies: VARIES.chop, build: (i) => pineapple(!!i.chopped) },
  [INGREDIENT.basil]: { varies: VARIES.chop, build: (i) => basil(!!i.chopped) },
  [INGREDIENT.margheritaPizza]: { varies: VARIES.cook, build: (i) => pizza('margherita', i.cook, false) },
  [INGREDIENT.pepperoniPizza]: { varies: VARIES.cook, build: (i) => pizza('pepperoni', i.cook, false) },
  [INGREDIENT.veggiePizza]: { varies: VARIES.cook, build: (i) => pizza('veggie', i.cook, false) },
  [INGREDIENT.hawaiianPizza]: { varies: VARIES.cook, build: (i) => pizza('hawaiian', i.cook, false) },
  // Sliced pizzas are always baked: a pizza that is not baked cannot be cut.
  [INGREDIENT.margheritaSlices]: { varies: VARIES.none, build: () => pizza('margherita', COOK.cooked, true) },
  [INGREDIENT.pepperoniSlices]: { varies: VARIES.none, build: () => pizza('pepperoni', COOK.cooked, true) },
  [INGREDIENT.veggieSlices]: { varies: VARIES.none, build: () => pizza('veggie', COOK.cooked, true) },
  [INGREDIENT.hawaiianSlices]: { varies: VARIES.none, build: () => pizza('hawaiian', COOK.cooked, true) },
  [INGREDIENT.pita]: { varies: VARIES.cook, build: (i) => pita(i.cook) },
  [INGREDIENT.hummus]: { varies: VARIES.none, build: hummus },
  [INGREDIENT.falafel]: { varies: VARIES.cook, build: (i) => falafel(i.cook) },
  [INGREDIENT.eggplant]: { varies: VARIES.cook, build: (i) => eggplant(i.cook) },
  [INGREDIENT.egg]: { varies: VARIES.cook, build: (i) => egg(i.cook) },
  [INGREDIENT.tahini]: { varies: VARIES.none, build: tahini },
  [INGREDIENT.fish]: { varies: VARIES.cook, build: (i) => fish(i.cook) },
};

/**
 * Whether an id has a model of its own.
 * @param id - ingredient id
 * @returns true for ids listed in INGREDIENT_MODELS
 */
function isKnown(id: string): id is IngredientId {
  return Object.hasOwn(INGREDIENT_MODELS, id);
}

/**
 * The model for an item's current look (fallback for unknown ids).
 * @param item - the ingredient
 * @returns the cached model
 */
export function modelFor(item: FoodItem): FoodModel {
  if (!isKnown(item.id)) return part(PART.unknown);
  const spec = INGREDIENT_MODELS[item.id];
  const state = spec.varies === VARIES.cook ? item.cook : spec.varies === VARIES.chop ? String(!!item.chopped) : '';
  return cached(`${item.id}:${state}`, () => spec.build(item));
}

/**
 * Height an ingredient adds to a stack.
 * @param item - the ingredient
 * @returns height in tile units
 */
export function foodHeight(item: FoodItem): number {
  return modelFor(item).height;
}
