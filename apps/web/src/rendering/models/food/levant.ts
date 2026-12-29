import type { CookState } from '@loco/shared';
import { FOOD } from '../../theme';
import { COOK } from '../../ids';
import { ModelBuilder, cyl, rbox, ring, sphere, wobble } from '../build';
import type { FoodModel } from './types';

/**
 * Pita. Raw: a pale flat round. Cooked: puffed and golden with toasted blisters. Burnt: a flat dark
 * disc. The silhouette is a wide flat round with a pocket slit, unlike the domed bun.
 * @param cook - cook state
 * @returns the pita
 */
export function pita(cook: CookState): FoodModel {
  const b = new ModelBuilder();
  const body = cook === COOK.raw ? FOOD.pita : cook === COOK.cooked ? FOOD.pitaToast : FOOD.pitaBurnt;
  const h = cook === COOK.cooked ? 0.07 : 0.05;
  b.add(wobble(cyl(0.3, 0.3, h, 20), 0.01, 3, 61), body, { pos: [0, h / 2, 0], scale: [1, 1, 0.82] });
  // The pocket: a pale slit along the rim.
  b.add(rbox(0.36, 0.012, 0.03, 0.01), cook === COOK.burnt ? FOOD.pitaBurnt : FOOD.pitaPocket, { pos: [0, h + 0.004, -0.12] });
  if (cook === COOK.cooked) {
    for (const [x, z] of [[-0.12, 0.05], [0.1, 0.08], [0.02, -0.02]] as const) b.add(sphere(0.04, 6, 4), FOOD.bunTop, { pos: [x, h, z], scale: [1.3, 0.3, 1] });
  }
  return { geometry: b.build(), height: h + 0.01 };
}

/**
 * Hummus: a flat beige swirl with a dip in the middle and a ring of paprika, so a plate with
 * hummus reads without adding much height.
 * @returns the hummus
 */
export function hummus(): FoodModel {
  const b = new ModelBuilder();
  b.add(cyl(0.22, 0.24, 0.045, 16), FOOD.hummus, { pos: [0, 0.0225, 0], scale: [1, 1, 0.85] });
  b.add(cyl(0.12, 0.14, 0.02, 14), FOOD.hummusDark, { pos: [0, 0.048, 0], scale: [1, 1, 0.85] });
  b.add(ring(0.17, 0.014, 14), FOOD.paprika, { pos: [0, 0.052, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.85, 1] });
  return { geometry: b.build(), height: 0.055 };
}

/**
 * Falafel: a little pile of balls. Raw: pale and green-flecked. Cooked: brown and round with
 * herb flecks. Burnt: small black lumps.
 * @param cook - cook state
 * @returns the falafel
 */
export function falafel(cook: CookState): FoodModel {
  const b = new ModelBuilder();
  const color = cook === COOK.raw ? FOOD.pita : cook === COOK.cooked ? FOOD.falafel : FOOD.falafelBurnt;
  const r = cook === COOK.burnt ? 0.075 : 0.1;
  const spots: readonly (readonly [number, number, number])[] = [[-0.11, 0.0, 0.05], [0.1, 0.02, 0.0], [0.0, -0.1, 0.0], [0.0, 0.1, 0.0]];
  spots.forEach(([x, , z], i) => {
    b.add(wobble(sphere(r, 9, 7), 0.01, 4, 70 + i), color, { pos: [x, r * 0.95, z] });
    if (cook !== COOK.burnt) b.add(sphere(0.02, 5, 3), cook === COOK.raw ? FOOD.falafelHerb : FOOD.falafelDark, { pos: [x + 0.03, r * 1.7, z], scale: [1.4, 0.6, 1] });
  });
  return { geometry: b.build(), height: 0.2 };
}

/**
 * Eggplant. Raw: a purple teardrop with a green cap. Fried: thick golden-brown slices fanned out
 * with pale flesh showing. Burnt: flat black slices.
 * @param cook - cook state
 * @returns the eggplant
 */
export function eggplant(cook: CookState): FoodModel {
  const b = new ModelBuilder();
  if (cook === COOK.raw) {
    b.add(wobble(sphere(0.15, 12, 9), 0.008, 3, 81), FOOD.eggplant, { pos: [0, 0.16, 0], scale: [1, 1.35, 1], rot: [0, 0, 0.5] });
    b.add(cyl(0.1, 0.06, 0.04, 8), FOOD.eggplantCap, { pos: [-0.1, 0.3, 0], rot: [0, 0, 0.5] });
    return { geometry: b.build(), height: 0.34 };
  }
  const skin = cook === COOK.cooked ? FOOD.eggplantFried : FOOD.falafelBurnt;
  for (let i = 0; i < 3; i++) {
    b.add(cyl(0.15, 0.15, 0.035, 14), skin, { pos: [(i - 1) * 0.13, 0.0175 + i * 0.012, (i % 2) * 0.05], scale: [1, 1, 0.8] });
    if (cook === COOK.cooked) b.add(cyl(0.1, 0.1, 0.01, 12), FOOD.eggplantFlesh, { pos: [(i - 1) * 0.13, 0.04 + i * 0.012, (i % 2) * 0.05], scale: [1, 1, 0.8] });
  }
  return { geometry: b.build(), height: 0.07 };
}

/**
 * Egg. Raw: a pale uncooked blob. Cooked: a white with a yellow yolk dome in the middle (a fried
 * egg). Burnt: a dark crisp with a brown yolk.
 * @param cook - cook state
 * @returns the egg
 */
export function egg(cook: CookState): FoodModel {
  const b = new ModelBuilder();
  const white = cook === COOK.raw ? FOOD.eggRaw : cook === COOK.cooked ? FOOD.eggWhite : FOOD.falafelBurnt;
  b.add(wobble(cyl(0.2, 0.22, 0.025, 16), 0.03, 3, 91), white, { pos: [0, 0.0125, 0], scale: [1.1, 1, 0.9] });
  b.add(sphere(0.085, 10, 7), cook === COOK.cooked ? FOOD.eggYolk : cook === COOK.raw ? FOOD.eggRaw : FOOD.falafelDark, { pos: [0.02, 0.03, 0], scale: [1, cook === COOK.raw ? 0.3 : 0.7, 1] });
  return { geometry: b.build(), height: 0.06 };
}

/**
 * Fish: a long body with a forked tail and a dark eye, so it is a fish by silhouette alone.
 * Raw: silver-blue with a pale belly stripe. Cooked: golden with pale fin ridges. Burnt: a flat
 * black fish with a ragged tail. One merged geometry, so one draw call.
 * @param cook - cook state
 * @returns the fish
 */
export function fish(cook: CookState): FoodModel {
  const b = new ModelBuilder();
  const body = cook === COOK.raw ? FOOD.fishRaw : cook === COOK.cooked ? FOOD.fishCooked : FOOD.fishBurnt;
  const h = cook === COOK.burnt ? 0.07 : 0.11;
  b.add(wobble(sphere(0.2, 12, 8), cook === COOK.burnt ? 0.025 : 0.008, 4, 91), body, { pos: [0.04, h, 0], scale: [1.35, cook === COOK.burnt ? 0.32 : 0.55, 0.62] });
  // Forked tail: two blades splayed from the tail end.
  for (const s of [-1, 1] as const) {
    b.add(rbox(0.17, 0.035, 0.07, 0.01), body, { pos: [-0.3, h - 0.02, s * 0.065], rot: [0, s * 0.55, 0] });
  }
  if (cook !== COOK.burnt) {
    // Belly stripe along the side and a fin ridge on top.
    b.add(rbox(0.3, 0.012, 0.05, 0.006), cook === COOK.raw ? FOOD.fishBelly : FOOD.fishCookedLight, { pos: [0.05, h * 1.6, 0.0] });
    b.add(rbox(0.1, 0.05, 0.02, 0.006), cook === COOK.raw ? FOOD.fishBelly : FOOD.fishCookedLight, { pos: [0.0, h * 1.5, 0.0] });
    b.add(sphere(0.028, 6, 4), FOOD.falafelBurnt, { pos: [0.24, h * 1.25, 0.06], scale: [1, 0.8, 1] });
  }
  return { geometry: b.build(), height: h * 1.7 };
}

/**
 * Tahini: a flat zigzag drizzle, so a plate with tahini on top reads without adding height.
 * @returns the tahini
 */
export function tahini(): FoodModel {
  const b = new ModelBuilder();
  for (let i = 0; i < 6; i++) {
    b.add(rbox(0.28, 0.02, 0.05, 0.015), FOOD.tahini, { pos: [0, 0.012, (i - 2.5) * 0.08], rot: [0, i % 2 ? 0.25 : -0.25, 0] });
  }
  return { geometry: b.build(), height: 0.03 };
}

