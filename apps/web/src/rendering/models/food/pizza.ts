import type { CookState } from '@loco/shared';
import { FOOD } from '../../theme';
import { COOK } from '../../ids';
import { ModelBuilder, cyl, rbox, ring, sphere, wobble } from '../build';
import type { FoodModel } from './types';

/** The four pizzas: which toppings sit on which. */
export type PizzaKind = 'margherita' | 'pepperoni' | 'veggie' | 'hawaiian';

/** Spots on the pizza face for toppings, as [x, z] around the middle. */
const PIZZA_SPOTS: readonly (readonly [number, number])[] = [
  [0.1, 0.08], [-0.12, 0.06], [0.02, -0.14], [-0.08, -0.1], [0.14, -0.06], [-0.02, 0.16], [-0.16, -0.03], [0.12, 0.18],
];

/**
 * A whole pizza: crust ring, sauce, cheese and the toppings that name it. The cook state changes
 * the shape and not only the colour: raw is a flat pale disc, baked has a raised golden crust and
 * bubbled cheese, burnt is a dark, low, ragged disc with no toppings left to see. Cut pizzas get
 * dark cuts across the face, so a slice order reads as "cut" at a glance.
 * @param kind - which pizza
 * @param cook - raw, baked or burnt
 * @param sliced - cut into slices
 * @returns the pizza
 */
export function pizza(kind: PizzaKind, cook: CookState, sliced: boolean): FoodModel {
  const b = new ModelBuilder();
  if (cook === COOK.burnt) {
    b.add(wobble(cyl(0.27, 0.285, 0.03, 9), 0.03, 4, 5), FOOD.crustBurnt, { pos: [0, 0.015, 0] });
    for (let i = 0; i < 4; i++) {
      b.add(rbox(0.16, 0.01, 0.025, 0.004), FOOD.pattyEmber, { pos: [Math.cos(i * 1.7) * 0.1, 0.032, Math.sin(i * 1.7) * 0.1], rot: [0, i * 1.1, 0] });
    }
    return { geometry: b.build(), height: 0.036 };
  }
  const baked = cook === COOK.cooked;
  b.add(cyl(0.3, 0.3, 0.035, 22), baked ? FOOD.crustCooked : FOOD.crustRaw, { pos: [0, 0.0175, 0] });
  if (baked) b.add(ring(0.28, 0.03, 22), FOOD.crustCooked, { pos: [0, 0.042, 0] });
  b.add(cyl(0.25, 0.25, 0.01, 20), baked ? '#C4331F' : FOOD.sauceRed, { pos: [0, 0.04, 0] });
  b.add(cyl(0.235, 0.235, 0.012, 20), baked ? FOOD.cheese : FOOD.cheeseRaw, { pos: [0, 0.046, 0] });
  if (baked) {
    // Bubbles of browned cheese make a baked pizza lumpy where a raw one is flat.
    for (const [x, z] of PIZZA_SPOTS.slice(3)) {
      b.add(sphere(0.03, 6, 4), FOOD.cheeseHole, { pos: [-x * 1.3, 0.055, z * 1.3], scale: [1, 0.45, 1] });
    }
  }
  const top = 0.056;
  if (kind === 'pepperoni') {
    for (const [x, z] of PIZZA_SPOTS.slice(0, 7)) {
      b.add(cyl(0.05, 0.05, 0.014, 10), baked ? FOOD.pepperoniDark : FOOD.pepperoni, { pos: [x * 1.3, top, z * 1.3] });
    }
  } else if (kind === 'margherita') {
    for (const [x, z] of PIZZA_SPOTS.slice(0, 4)) {
      b.add(sphere(0.06, 8, 5), FOOD.mozzarella, { pos: [x * 1.4, top, z * 1.4], scale: [1, 0.35, 1] });
    }
    for (const [i, [x, z]] of PIZZA_SPOTS.slice(4).entries()) {
      b.add(rbox(0.1, 0.012, 0.055, 0.005), FOOD.basil, { pos: [x * 1.3, top + 0.006, z * 1.3], rot: [0, i * 1.3, 0] });
    }
  } else if (kind === 'veggie') {
    for (const [x, z] of PIZZA_SPOTS.slice(0, 4)) {
      b.add(sphere(0.045, 8, 5), FOOD.mushroomCap, { pos: [x * 1.3, top, z * 1.3], scale: [1.2, 0.5, 1] });
    }
    for (const [x, z] of PIZZA_SPOTS.slice(4)) b.add(ring(0.045, 0.01, 10), FOOD.onionSkin, { pos: [x * 1.3, top, z * 1.3] });
  } else {
    for (const [i, [x, z]] of PIZZA_SPOTS.slice(0, 4).entries()) {
      b.add(rbox(0.1, 0.012, 0.075, 0.006), FOOD.ham, { pos: [x * 1.3, top, z * 1.3], rot: [0, i, 0] });
    }
    for (const [i, [x, z]] of PIZZA_SPOTS.slice(4).entries()) {
      b.add(rbox(0.065, 0.02, 0.05, 0.008), FOOD.pineapple, { pos: [x * 1.3, top + 0.004, z * 1.3], rot: [0, i * 0.8, 0] });
    }
  }
  if (sliced) {
    // Six slices: three cuts through the middle, drawn a little above the toppings.
    for (let i = 0; i < 3; i++) {
      b.add(rbox(0.62, 0.012, 0.014, 0.004), FOOD.sliceCut, { pos: [0, 0.066, 0], rot: [0, (i * Math.PI) / 3, 0] });
    }
  }
  return { geometry: b.build(), height: 0.07 };
}

/**
 * Dough. Whole: a pale ball. Rolled: a flat disc with a thick rim.
 * @param rolled - rolled out on a board yet
 * @returns the dough
 */
export function dough(rolled: boolean): FoodModel {
  const b = new ModelBuilder();
  if (!rolled) {
    b.add(sphere(0.17, 12, 8), FOOD.dough, { pos: [0, 0.12, 0], scale: [1.1, 0.8, 1.1] });
    b.add(sphere(0.06, 8, 6), FOOD.doughShade, { pos: [0.08, 0.2, 0.05], scale: [1, 0.5, 1] });
    return { geometry: b.build(), height: 0.22 };
  }
  b.add(cyl(0.29, 0.29, 0.03, 20), FOOD.dough, { pos: [0, 0.015, 0] });
  b.add(ring(0.28, 0.025, 20), FOOD.doughShade, { pos: [0, 0.03, 0] });
  return { geometry: b.build(), height: 0.045 };
}

/**
 * Pepperoni. Whole: a red stick. Chopped: a few round slices with dark specks.
 * @param chopped - cut on a board yet
 * @returns the pepperoni
 */
export function pepperoni(chopped: boolean): FoodModel {
  const b = new ModelBuilder();
  if (!chopped) {
    b.add(cyl(0.07, 0.07, 0.36, 10), FOOD.pepperoni, { pos: [0, 0.07, 0], rot: [0, 0.3, Math.PI / 2] });
    b.add(cyl(0.072, 0.072, 0.02, 10), FOOD.pepperoniDark, { pos: [0.03, 0.07, 0.17], rot: [0, 0.3, Math.PI / 2] });
    return { geometry: b.build(), height: 0.14 };
  }
  for (const [x, z] of [[-0.12, 0.05], [0.1, -0.05], [0, 0.13]] as const) {
    b.add(cyl(0.085, 0.085, 0.02, 12), FOOD.pepperoni, { pos: [x, 0.01, z] });
    b.add(sphere(0.012, 4, 3), FOOD.pepperoniDark, { pos: [x + 0.02, 0.022, z] });
  }
  return { geometry: b.build(), height: 0.03 };
}

/**
 * Mushroom. Whole: a cap on a stem. Chopped: flat tan slices.
 * @param chopped - cut on a board yet
 * @returns the mushroom
 */
export function mushroom(chopped: boolean): FoodModel {
  const b = new ModelBuilder();
  if (!chopped) {
    b.add(cyl(0.06, 0.08, 0.14, 8), FOOD.mushroom, { pos: [0, 0.07, 0] });
    b.add(sphere(0.17, 10, 6), FOOD.mushroomCap, { pos: [0, 0.16, 0], scale: [1, 0.65, 1] });
    return { geometry: b.build(), height: 0.26 };
  }
  for (const [x, z, r] of [[-0.12, 0.04, 0.06], [0.06, -0.06, 0.07], [0.08, 0.1, 0.055]] as const) {
    b.add(rbox(r * 2.2, 0.018, r * 1.6, 0.008), FOOD.mushroom, { pos: [x, 0.009, z], rot: [0, x * 10, 0] });
    b.add(rbox(r * 1.2, 0.02, r * 0.5, 0.006), FOOD.mushroomCap, { pos: [x, 0.012, z - r * 0.5], rot: [0, x * 10, 0] });
  }
  return { geometry: b.build(), height: 0.03 };
}

/**
 * Ham. Whole: a pink block. Chopped: two thin strips.
 * @param chopped - cut on a board yet
 * @returns the ham
 */
export function ham(chopped: boolean): FoodModel {
  const b = new ModelBuilder();
  if (!chopped) {
    b.add(rbox(0.34, 0.13, 0.22, 0.04), FOOD.ham, { pos: [0, 0.065, 0] });
    b.add(rbox(0.34, 0.03, 0.225, 0.015), FOOD.pattyRawFat, { pos: [0, 0.12, 0] });
    return { geometry: b.build(), height: 0.14 };
  }
  for (const z of [-0.07, 0.07]) b.add(rbox(0.3, 0.02, 0.1, 0.008), FOOD.ham, { pos: [0, 0.01, z], rot: [0, z, 0] });
  return { geometry: b.build(), height: 0.03 };
}

/**
 * Pineapple. Whole: a yellow body with a leaf crown. Chopped: yellow chunks.
 * @param chopped - cut on a board yet
 * @returns the pineapple
 */
export function pineapple(chopped: boolean): FoodModel {
  const b = new ModelBuilder();
  if (!chopped) {
    b.add(sphere(0.16, 10, 8), FOOD.pineapple, { pos: [0, 0.17, 0], scale: [1, 1.25, 1] });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      b.add(rbox(0.03, 0.14, 0.03, 0.01), FOOD.pineappleLeaf, { pos: [Math.cos(a) * 0.04, 0.42, Math.sin(a) * 0.04], rot: [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4] });
    }
    return { geometry: b.build(), height: 0.5 };
  }
  for (const [x, z] of [[-0.1, 0.03], [0.06, -0.06], [0.08, 0.1], [-0.04, -0.1]] as const) {
    b.add(rbox(0.09, 0.05, 0.07, 0.015), FOOD.pineapple, { pos: [x, 0.025, z], rot: [0, x * 12, 0] });
  }
  return { geometry: b.build(), height: 0.055 };
}

/**
 * Basil. Whole: a sprig of three leaves. Chopped: a pinch of torn leaves.
 * @param chopped - cut on a board yet
 * @returns the basil
 */
export function basil(chopped: boolean): FoodModel {
  const b = new ModelBuilder();
  if (!chopped) {
    b.add(rbox(0.015, 0.2, 0.015, 0.005), FOOD.stem, { pos: [0, 0.1, 0] });
    for (const [x, y, tilt] of [[-0.09, 0.2, 0.7], [0.09, 0.2, -0.7], [0, 0.27, 0]] as const) {
      b.add(sphere(0.07, 8, 6), FOOD.basil, { pos: [x, y, 0], scale: [0.8, 1.2, 0.3], rot: [0, 0, tilt] });
    }
    return { geometry: b.build(), height: 0.34 };
  }
  for (const [i, [x, z]] of ([[-0.07, 0.03], [0.05, -0.05], [0.08, 0.08], [-0.03, -0.09], [0, 0.02]] as const).entries()) {
    b.add(rbox(0.07, 0.012, 0.04, 0.005), FOOD.basil, { pos: [x, 0.008, z], rot: [0, i * 1.1, 0] });
  }
  return { geometry: b.build(), height: 0.02 };
}

