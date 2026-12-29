import type { CookState } from '@loco/shared';
import { FOOD } from '../../theme';
import { COOK } from '../../ids';
import { ModelBuilder, cyl, decoRandom, dome, lathe, rbox, ring, sphere, wobble } from '../build';
import type { FoodModel } from './types';
import type { BunLook } from './types';


export const BUN_LOOKS: Record<BunLook, { body: string; edge: string; crumb: string; inner: string; top: string; sesame: string }> = {
  normal: { body: FOOD.bun, edge: FOOD.bunTop, crumb: FOOD.bunCrumb, inner: '#FFF0C9', top: FOOD.bunTop, sesame: FOOD.sesame },
  raw: { body: FOOD.toastRaw, edge: '#D9C08C', crumb: '#FBF1D6', inner: '#FFF8E4', top: '#E2C998', sesame: FOOD.sesame },
  cooked: { body: FOOD.toastCooked, edge: '#8E5416', crumb: '#E8C98C', inner: '#F6DDA8', top: '#9C5E1C', sesame: '#F3E2B8' },
  burnt: { body: FOOD.toastBurnt, edge: '#150F0B', crumb: '#4A3A30', inner: '#3A2C24', top: '#1B120D', sesame: '#4A3A30' },
};

/**
 * Bun: rounded golden heel. Its crown is a separate model so a plated burger can be drawn as
 * heel, fillings, crown, which reads as a burger from any angle.
 * @returns the heel
 */
export function bunHeel(look: BunLook = 'normal'): FoodModel {
  const b = new ModelBuilder();
  const c = BUN_LOOKS[look];
  b.add(wobble(cyl(0.27, 0.25, 0.06, 18), 0.008, 4, 11), c.body, { pos: [0, 0.03, 0] });
  b.add(cyl(0.265, 0.27, 0.012, 18), c.crumb, { pos: [0, 0.066, 0] });
  // A darker baked band and a paler middle to the crumb.
  b.add(cyl(0.266, 0.262, 0.016, 18), c.edge, { pos: [0, 0.018, 0] });
  b.add(cyl(0.17, 0.17, 0.004, 14), c.inner, { pos: [0, 0.072, 0] });
  return { geometry: b.build(), height: 0.072 };
}

/**
 * Bun crown: a sesame-topped dome.
 * @returns the crown
 */
export function bunCrown(look: BunLook = 'normal'): FoodModel {
  const b = new ModelBuilder();
  const c = BUN_LOOKS[look];
  b.add(cyl(0.27, 0.27, 0.012, 18), c.crumb, { pos: [0, 0.006, 0] });
  b.add(wobble(dome(0.285, 18), 0.012, 3, 5), c.top, { pos: [0, 0.01, 0], scale: [1, 0.52, 1] });
  const rnd = decoRandom(42);
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 0.05 + rnd() * 0.17;
    // Seeds follow the dome surface: y of a squashed sphere at radius r.
    const y = 0.01 + 0.52 * Math.sqrt(Math.max(0, 0.285 ** 2 - r * r));
    b.add(sphere(0.022, 6, 4), c.sesame, { pos: [Math.cos(a) * r, y, Math.sin(a) * r], rot: [0, a, 0], scale: [1.4, 0.5, 0.8] });
  }
  return { geometry: b.build(), height: 0.16 };
}

/**
 * Patty. Raw: thick smooth pink puck with fat specks. Cooked: thinner, shrunk, brown, with dark
 * grill bars across the top. Burnt: flat, small, jagged black crisp with ember cracks.
 * @param cook - cook state
 * @returns the patty
 */
export function patty(cook: CookState): FoodModel {
  const b = new ModelBuilder();
  if (cook === COOK.raw) {
    b.add(wobble(cyl(0.245, 0.25, 0.1, 20), 0.008, 5, 1), FOOD.pattyRaw, { pos: [0, 0.05, 0] });
    const rnd = decoRandom(7);
    for (let i = 0; i < 7; i++) {
      const a = rnd() * Math.PI * 2;
      const r = rnd() * 0.17;
      b.add(sphere(0.025, 6, 4), FOOD.pattyRawFat, { pos: [Math.cos(a) * r, 0.1, Math.sin(a) * r], scale: [1.3, 0.35, 1] });
    }
    return { geometry: b.build(), height: 0.1 };
  }
  if (cook === COOK.cooked) {
    b.add(wobble(cyl(0.225, 0.23, 0.08, 20), 0.012, 6, 2), FOOD.pattyCooked, { pos: [0, 0.04, 0] });
    for (let i = -1; i <= 1; i++) {
      b.add(rbox(0.36 - Math.abs(i) * 0.08, 0.014, 0.035, 0.006), FOOD.pattyGrillMark, { pos: [i * 0.09, 0.081, i * 0.02], rot: [0, 0.6, 0] });
    }
    return { geometry: b.build(), height: 0.08 };
  }
  // Burnt: few segments plus heavy wobble gives a broken, jagged outline that differs from the
  // round cooked patty even in silhouette.
  b.add(wobble(cyl(0.19, 0.21, 0.045, 9), 0.03, 4, 3), FOOD.pattyBurnt, { pos: [0, 0.0225, 0] });
  for (let i = 0; i < 3; i++) {
    b.add(rbox(0.14, 0.01, 0.022, 0.004), FOOD.pattyEmber, { pos: [Math.cos(i * 2.1) * 0.06, 0.046, Math.sin(i * 2.1) * 0.06], rot: [0, i * 1.3, 0] });
  }
  return { geometry: b.build(), height: 0.045 };
}

/**
 * Lettuce. Whole: a bumpy round head. Chopped: a flat ruffled leaf layer with a wavy edge.
 * @param chopped - cut on a board yet
 * @returns the lettuce
 */
export function lettuce(chopped: boolean): FoodModel {
  const b = new ModelBuilder();
  if (!chopped) {
    b.add(wobble(sphere(0.17, 12, 9), 0.015, 6, 4), FOOD.lettuceDark, { pos: [0, 0.16, 0], scale: [1, 0.9, 1] });
    const rnd = decoRandom(3);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rnd() * 0.4;
      b.add(wobble(sphere(0.11, 10, 8), 0.02, 7, i), i % 2 === 0 ? FOOD.lettuce : FOOD.lettuceDark, {
        pos: [Math.cos(a) * 0.12, 0.12 + rnd() * 0.06, Math.sin(a) * 0.12],
        scale: [1, 1.1, 0.7],
        rot: [0, -a, 0.3],
      });
    }
    b.add(sphere(0.1, 10, 8), FOOD.lettuceRib, { pos: [0, 0.28, 0], scale: [1, 0.6, 1] });
    return { geometry: b.build(), height: 0.33 };
  }
  b.add(wobble(cyl(0.3, 0.3, 0.035, 32), 0.035, 15, 0.5), FOOD.lettuce, { pos: [0, 0.0175, 0] });
  b.add(wobble(cyl(0.2, 0.2, 0.012, 20), 0.02, 7, 2), FOOD.lettuceRib, { pos: [0, 0.04, 0] });
  return { geometry: b.build(), height: 0.045 };
}

/**
 * Tomato. Whole: a round fruit with a green star calyx and stem. Chopped: two overlapping slices
 * showing pale flesh and seeds, flat enough to stack.
 * @param chopped - cut on a board yet
 * @returns the tomato
 */
export function tomato(chopped: boolean): FoodModel {
  const b = new ModelBuilder();
  if (!chopped) {
    b.add(wobble(sphere(0.19, 16, 12), 0.012, 3, 8), FOOD.tomato, { pos: [0, 0.165, 0], scale: [1, 0.85, 1] });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      b.add(rbox(0.11, 0.015, 0.035, 0.006), FOOD.stem, { pos: [Math.cos(a) * 0.05, 0.325, Math.sin(a) * 0.05], rot: [0, -a, 0.25] });
    }
    b.add(cyl(0.015, 0.02, 0.06, 6), FOOD.stem, { pos: [0, 0.35, 0] });
    return { geometry: b.build(), height: 0.33 };
  }
  for (const [x, z] of [[-0.1, 0.02], [0.1, -0.02]] as const) {
    b.add(cyl(0.16, 0.16, 0.035, 18), FOOD.tomato, { pos: [x, 0.0175, z] });
    b.add(cyl(0.125, 0.125, 0.01, 18), FOOD.tomatoFlesh, { pos: [x, 0.037, z] });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      b.add(sphere(0.018, 5, 4), FOOD.tomatoSeed, { pos: [x + Math.cos(a) * 0.065, 0.043, z + Math.sin(a) * 0.065], scale: [1.4, 0.4, 0.9] });
    }
  }
  return { geometry: b.build(), height: 0.045 };
}

/**
 * Cheese: a square slice turned 45 degrees so its corners hang out of a burger, with holes.
 * @returns the slice
 */
export function cheese(): FoodModel {
  const b = new ModelBuilder();
  b.add(wobble(rbox(0.42, 0.025, 0.42, 0.008), 0.006, 5, 2), FOOD.cheese, { pos: [0, 0.0125, 0], rot: [0, Math.PI / 4, 0] });
  // Drooping corners: short tabs angled down at each tip, so the slice reads as melty.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    b.add(rbox(0.07, 0.02, 0.07, 0.006), FOOD.cheese, { pos: [Math.cos(a) * 0.3, -0.005, Math.sin(a) * 0.3], rot: [0, -a, 0.6] });
  }
  for (const [x, z, r] of [[0.06, 0.05, 0.035], [-0.08, -0.02, 0.025], [0.02, -0.1, 0.02]] as const) {
    b.add(cyl(r, r, 0.006, 10), FOOD.cheeseHole, { pos: [x, 0.027, z] });
  }
  return { geometry: b.build(), height: 0.028 };
}

/**
 * Fries. Raw: a neat stack of long pale sticks lying flat. Cooked: golden fries standing up in a
 * red carton. Burnt: a short collapsed heap of crooked dark stubs.
 * @param cook - cook state
 * @returns the fries
 */
export function fries(cook: CookState): FoodModel {
  const b = new ModelBuilder();
  const rnd = decoRandom(cook === COOK.burnt ? 17 : 23);
  if (cook === COOK.raw) {
    for (let layer = 0; layer < 3; layer++) {
      for (let i = 0; i < 4 - layer; i++) {
        const x = (i - (3 - layer) / 2) * 0.065;
        b.add(rbox(0.055, 0.05, 0.4, 0.012), FOOD.friesRaw, { pos: [x, 0.025 + layer * 0.048, 0], rot: [0, (rnd() - 0.5) * 0.08, 0] });
      }
    }
    return { geometry: b.build(), height: 0.15 };
  }
  if (cook === COOK.cooked) {
    // Four-sided frustum turned 45 degrees reads as a folded paper carton.
    b.add(cyl(0.2, 0.14, 0.2, 4), FOOD.friesCarton, { pos: [0, 0.1, 0], rot: [0, Math.PI / 4, 0] });
    // A white band round the carton (a brand mark without lettering).
    b.add(cyl(0.181, 0.169, 0.04, 4), '#FFFFFF', { pos: [0, 0.11, 0], rot: [0, Math.PI / 4, 0] });
    for (let i = 0; i < 11; i++) {
      const x = (rnd() - 0.5) * 0.2;
      const z = (rnd() - 0.5) * 0.14;
      b.add(wobble(rbox(0.04, 0.3, 0.04, 0.01), 0.006, 6, i), FOOD.friesCooked, {
        pos: [x, 0.22 + rnd() * 0.06, z],
        rot: [(rnd() - 0.5) * 0.4, rnd() * 1.5, x * 1.6],
      });
    }
    return { geometry: b.build(), height: 0.38 };
  }
  for (let i = 0; i < 7; i++) {
    const a = rnd() * Math.PI * 2;
    const r = rnd() * 0.1;
    b.add(rbox(0.18 + rnd() * 0.06, 0.04, 0.04, 0.01), FOOD.friesBurnt, {
      pos: [Math.cos(a) * r, 0.02 + (i % 3) * 0.03, Math.sin(a) * r],
      rot: [(rnd() - 0.5) * 0.5, rnd() * Math.PI, (rnd() - 0.5) * 0.6],
    });
  }
  return { geometry: b.build(), height: 0.1 };
}


/**
 * Onion. Whole: a purple-red teardrop bulb (wide shoulders, pointed top) with a dry golden tip,
 * pale vertical ridge lines and a tuft of root hairs, so it cannot be mistaken for a tomato or a
 * round potato. Chopped: loose HOLLOW rings with concentric layers (purple rim, white body, lilac
 * inner layer); the open hole is what separates it from tomato slices.
 * @param chopped - cut on a board yet
 * @returns the onion
 */
export function onion(chopped: boolean): FoodModel {
  const b = new ModelBuilder();
  if (!chopped) {
    // Teardrop profile (radius, height): round belly, tapering to a neck that ends in a point.
    b.add(
      wobble(
        lathe([[0, 0.005], [0.07, 0.01], [0.14, 0.05], [0.19, 0.13], [0.185, 0.2], [0.14, 0.27], [0.07, 0.34], [0.03, 0.39], [0, 0.42]], 14),
        0.008,
        4,
        21,
      ),
      FOOD.onionSkin,
      {},
    );
    // Lengthwise ridge lines: thin pale ellipsoids standing on the skin, ends buried in the bulb.
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      b.add(sphere(0.04, 5, 4), FOOD.onionRidge, { pos: [Math.cos(a) * 0.178, 0.17, Math.sin(a) * 0.178], rot: [0, -a, 0], scale: [0.45, 3.4, 0.45] });
    }
    // Dry papery tip, twisted a little to one side so the point reads as a tuft.
    b.add(cyl(0.004, 0.028, 0.1, 6), FOOD.onionDry, { pos: [0.006, 0.43, 0], rot: [0, 0, -0.18] });
    // Root plate and hairs splaying out at the base.
    b.add(cyl(0.05, 0.06, 0.02, 8), FOOD.onionDry, { pos: [0, 0.012, 0] });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      b.add(cyl(0.004, 0.006, 0.06, 4), FOOD.onionRoot, { pos: [Math.cos(a) * 0.04, 0.006, Math.sin(a) * 0.04], rot: [Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7] });
    }
    return { geometry: b.build(), height: 0.47 };
  }
  // Two loose rings, each three concentric layers; no centre disc so the hole shows.
  const rings: [number, number, number][] = [[-0.09, 0.03, 0.17], [0.17, -0.08, 0.12]];
  for (const [x, z, r] of rings) {
    const flat: [number, number, number] = [Math.PI / 2, 0, 0];
    b.add(ring(r, 0.016, 18), FOOD.onionSkin, { pos: [x, 0.02, z], rot: flat });
    b.add(ring(r * 0.78, 0.02, 18), FOOD.onionFlesh, { pos: [x, 0.02, z], rot: flat });
    b.add(ring(r * 0.5, 0.015, 16), FOOD.onionInner, { pos: [x, 0.02, z], rot: flat });
  }
  return { geometry: b.build(), height: 0.045 };
}

/**
 * Steak. Raw: a thick pink slab with a pale fat rim and a bone nub. Cooked: thinner and brown
 * with grill bars. Burnt: a flat, jagged black slab.
 * @param cook - cook state
 * @returns the steak
 */
export function steak(cook: CookState): FoodModel {
  const b = new ModelBuilder();
  if (cook === COOK.raw) {
    b.add(wobble(rbox(0.5, 0.1, 0.34, 0.04), 0.012, 4, 31), FOOD.steakRaw, { pos: [0, 0.05, 0] });
    b.add(rbox(0.5, 0.03, 0.05, 0.012), FOOD.steakFat, { pos: [0, 0.095, 0.17] });
    b.add(cyl(0.05, 0.05, 0.03, 10), FOOD.steakBone, { pos: [0.16, 0.105, -0.02] });
    return { geometry: b.build(), height: 0.11 };
  }
  if (cook === COOK.cooked) {
    b.add(wobble(rbox(0.46, 0.08, 0.31, 0.04), 0.012, 4, 32), FOOD.steakCooked, { pos: [0, 0.04, 0] });
    for (let i = -1; i <= 1; i++) b.add(rbox(0.036, 0.012, 0.3, 0.005), FOOD.pattyGrillMark, { pos: [i * 0.1, 0.085, 0], rot: [0, 0.5, 0] });
    b.add(cyl(0.05, 0.05, 0.02, 10), FOOD.steakBone, { pos: [0.15, 0.09, -0.02] });
    return { geometry: b.build(), height: 0.09 };
  }
  b.add(wobble(rbox(0.4, 0.05, 0.26, 0.02), 0.03, 4, 33), FOOD.steakBurnt, { pos: [0, 0.025, 0] });
  b.add(rbox(0.16, 0.01, 0.022, 0.004), FOOD.pattyEmber, { pos: [0, 0.052, 0], rot: [0, 0.7, 0] });
  return { geometry: b.build(), height: 0.055 };
}

/**
 * Sauce: a flat red squiggle, so a plate with sauce on it reads without adding height.
 * @returns the sauce
 */
export function sauce(): FoodModel {
  const b = new ModelBuilder();
  for (let i = 0; i < 5; i++) {
    b.add(sphere(0.06, 8, 5), FOOD.sauceRed, { pos: [(i - 2) * 0.09, 0.02, Math.sin(i * 1.7) * 0.05], scale: [1.2, 0.4, 0.9] });
  }
  return { geometry: b.build(), height: 0.03 };
}

