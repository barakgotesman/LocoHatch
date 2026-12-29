import { FOOD } from '../../theme';
import { ModelBuilder, cyl, rbox, sphere, wobble } from '../build';
import type { FoodModel } from './types';

/**
 * A paper cup, tapered, with a coloured band.
 * @returns the cup
 */
export function cup(): FoodModel {
  const b = new ModelBuilder();
  b.add(cyl(0.15, 0.1, 0.24, 14), FOOD.cup, { pos: [0, 0.12, 0] });
  b.add(cyl(0.135, 0.12, 0.07, 14), FOOD.cupBand, { pos: [0, 0.12, 0] });
  return { geometry: b.build(), height: 0.24 };
}

/**
 * Lemon. Whole: a yellow ellipsoid with a nub at each end and a leaf. Chopped: two slices.
 * @param chopped - cut on a board yet
 * @returns the lemon
 */
export function lemon(chopped: boolean): FoodModel {
  const b = new ModelBuilder();
  if (!chopped) {
    b.add(wobble(sphere(0.15, 12, 9), 0.008, 3, 41), FOOD.lemon, { pos: [0, 0.13, 0], scale: [1.35, 0.95, 1] });
    b.add(sphere(0.04, 6, 4), FOOD.lemon, { pos: [0.2, 0.13, 0] });
    b.add(sphere(0.04, 6, 4), FOOD.lemon, { pos: [-0.2, 0.13, 0] });
    b.add(rbox(0.1, 0.012, 0.05, 0.005), FOOD.strawberryLeaf, { pos: [0.1, 0.27, 0], rot: [0, 0.3, 0.3] });
    return { geometry: b.build(), height: 0.28 };
  }
  for (const [x, z] of [[-0.1, 0.03], [0.1, -0.03]] as const) {
    b.add(cyl(0.15, 0.15, 0.03, 16), FOOD.lemonRind, { pos: [x, 0.015, z] });
    b.add(cyl(0.125, 0.125, 0.012, 16), FOOD.lemon, { pos: [x, 0.034, z] });
    for (let i = 0; i < 4; i++) b.add(rbox(0.1, 0.006, 0.01, 0.002), FOOD.lemonRind, { pos: [x, 0.042, z], rot: [0, (i * Math.PI) / 4, 0] });
  }
  return { geometry: b.build(), height: 0.045 };
}

/**
 * Lemonade: a cup of yellow drink with a straw and a lemon wheel on the rim.
 * @returns the drink
 */
export function lemonade(): FoodModel {
  const b = new ModelBuilder();
  b.add(cyl(0.15, 0.1, 0.26, 14), FOOD.cup, { pos: [0, 0.13, 0] });
  b.add(cyl(0.14, 0.11, 0.2, 14), FOOD.lemonade, { pos: [0, 0.12, 0] });
  b.add(rbox(0.03, 0.34, 0.03, 0.01), FOOD.straw, { pos: [0.03, 0.3, 0], rot: [0, 0, -0.15] });
  b.add(cyl(0.08, 0.08, 0.02, 12), FOOD.lemon, { pos: [-0.13, 0.26, 0], rot: [0, 0, 1.2] });
  return { geometry: b.build(), height: 0.42 };
}

/**
 * Ice cream: a tub topped with two scoops.
 * @returns the tub
 */
export function iceCream(): FoodModel {
  const b = new ModelBuilder();
  b.add(cyl(0.15, 0.12, 0.14, 14), FOOD.cupBand, { pos: [0, 0.07, 0] });
  b.add(sphere(0.14, 10, 8), FOOD.iceCream, { pos: [0, 0.19, 0] });
  b.add(sphere(0.1, 10, 8), FOOD.strawberryShake, { pos: [0.02, 0.31, 0.01] });
  return { geometry: b.build(), height: 0.4 };
}

/**
 * Strawberry. Whole: a red berry with a green cap. Chopped: slices with a pale heart.
 * @param chopped - cut on a board yet
 * @returns the strawberry
 */
export function strawberry(chopped: boolean): FoodModel {
  const b = new ModelBuilder();
  if (!chopped) {
    b.add(cyl(0.17, 0.05, 0.26, 10), FOOD.strawberry, { pos: [0, 0.14, 0] });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      b.add(rbox(0.09, 0.012, 0.035, 0.005), FOOD.strawberryLeaf, { pos: [Math.cos(a) * 0.07, 0.275, Math.sin(a) * 0.07], rot: [0, -a, 0.2] });
    }
    return { geometry: b.build(), height: 0.3 };
  }
  for (const [x, z] of [[-0.11, 0.02], [0.1, -0.03], [0, 0.12]] as const) {
    b.add(cyl(0.1, 0.1, 0.03, 12), FOOD.strawberry, { pos: [x, 0.015, z] });
    b.add(cyl(0.045, 0.045, 0.01, 8), FOOD.iceCream, { pos: [x, 0.034, z] });
  }
  return { geometry: b.build(), height: 0.045 };
}

/**
 * A chocolate bar with a grid of squares.
 * @returns the bar
 */
export function chocolate(): FoodModel {
  const b = new ModelBuilder();
  b.add(rbox(0.4, 0.05, 0.28, 0.015), FOOD.chocolate, { pos: [0, 0.025, 0] });
  for (const x of [-0.1, 0, 0.1]) b.add(rbox(0.012, 0.012, 0.28, 0.003), FOOD.chocolateDark, { pos: [x, 0.052, 0] });
  b.add(rbox(0.4, 0.012, 0.012, 0.003), FOOD.chocolateDark, { pos: [0, 0.052, 0] });
  return { geometry: b.build(), height: 0.06 };
}

/**
 * A milkshake: a tall tapered cup, a swirl of cream, a cherry and a straw. The flavour is the
 * colour; the shared silhouette says "shake".
 * @param color - shake colour
 * @returns the shake
 */
export function shake(color: string): FoodModel {
  const b = new ModelBuilder();
  b.add(cyl(0.16, 0.1, 0.3, 14), color, { pos: [0, 0.15, 0] });
  b.add(cyl(0.165, 0.158, 0.05, 14), FOOD.cream, { pos: [0, 0.2, 0] });
  b.add(sphere(0.13, 10, 8), FOOD.cream, { pos: [0, 0.33, 0], scale: [1, 0.7, 1] });
  b.add(sphere(0.06, 8, 6), FOOD.cream, { pos: [0, 0.4, 0] });
  b.add(sphere(0.03, 6, 5), FOOD.cherry, { pos: [0, 0.45, 0] });
  b.add(rbox(0.025, 0.4, 0.025, 0.008), FOOD.straw, { pos: [0.05, 0.4, 0], rot: [0, 0, -0.18] });
  return { geometry: b.build(), height: 0.46 };
}

