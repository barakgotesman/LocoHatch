import { RECIPES } from '@loco/shared';
import type { CookState } from '@loco/shared';
import { foodMat } from '../../materials';
import { FOOD } from '../../theme';
import { COOK, INGREDIENT } from '../../ids';
import { ModelBuilder, cyl, rbox, sphere, wobble } from '../build';
import type { BunLook, FoodItem, FoodModel } from './types';
import { patty } from './burger';
import { PART, bunPart, cached, modelFor, part } from './registry';

/** How far the crown is raised, tilted toward the camera and shifted back over fillings (see stackModel). */
const CROWN_LIFT = 0.06;
const CROWN_TILT = -0.2;
const CROWN_SHIFT_Z = -0.03;

/**
 * Lettuce as it sits in a burger: a flat ruffled layer wider than the bun, with a scalloped edge
 * that spills out, so it reads as lettuce from the side as well as from above.
 * @returns the layer
 */
function platedLettuce(): FoodModel {
  const b = new ModelBuilder();
  b.add(wobble(cyl(0.3, 0.3, 0.03, 28), 0.03, 11, 0.5), FOOD.lettuce, { pos: [0, 0.015, 0] });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    b.add(sphere(0.075, 6, 4), i % 2 === 0 ? FOOD.lettuceDark : FOOD.lettuce, { pos: [Math.cos(a) * 0.3, 0.03, Math.sin(a) * 0.3], rot: [0, -a, 0], scale: [1, 0.5, 1.2] });
  }
  b.add(wobble(cyl(0.18, 0.18, 0.012, 16), 0.02, 7, 2), FOOD.lettuceRib, { pos: [0, 0.04, 0] });
  return { geometry: b.build(), height: 0.05 };
}

/**
 * Tomato as it sits in a burger: a ring of three thick red slices with pale flesh and seeds,
 * reaching past the bun's edge. A red rim with a lighter middle is unlike every other layer.
 * @returns the layer
 */
function platedTomato(): FoodModel {
  const b = new ModelBuilder();
  for (let s = 0; s < 3; s++) {
    const a = (s / 3) * Math.PI * 2 + 0.5;
    const x = Math.cos(a) * 0.14;
    const z = Math.sin(a) * 0.14;
    // A tiny height step per slice so overlapping tops never fight for the same pixels.
    const lift = s * 0.006;
    b.add(cyl(0.17, 0.17, 0.04, 18), FOOD.tomato, { pos: [x, 0.02 + lift, z] });
    b.add(cyl(0.125, 0.125, 0.01, 18), FOOD.tomatoFlesh, { pos: [x, 0.043 + lift, z] });
    for (let i = 0; i < 4; i++) {
      const sa = (i / 4) * Math.PI * 2 + 0.4;
      b.add(sphere(0.018, 5, 4), FOOD.tomatoSeed, { pos: [x + Math.cos(sa) * 0.065, 0.049 + lift, z + Math.sin(sa) * 0.065], scale: [1.4, 0.4, 0.9] });
    }
  }
  return { geometry: b.build(), height: 0.058 };
}

/**
 * Cheese as it sits in a burger: a bigger diamond whose four corners hang over the bun and droop.
 * @returns the slice
 */
function platedCheese(): FoodModel {
  const b = new ModelBuilder();
  b.add(wobble(rbox(0.5, 0.028, 0.5, 0.008), 0.006, 5, 2), FOOD.cheese, { pos: [0, 0.014, 0], rot: [0, Math.PI / 4, 0] });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    b.add(rbox(0.09, 0.022, 0.09, 0.006), FOOD.cheese, { pos: [Math.cos(a) * 0.35, -0.006, Math.sin(a) * 0.35], rot: [0, -a, 0.6] });
  }
  for (const [x, z, r] of [[0.07, 0.06, 0.04], [-0.09, -0.02, 0.028], [0.02, -0.12, 0.022]] as const) {
    b.add(cyl(r, r, 0.006, 10), FOOD.cheeseHole, { pos: [x, 0.03, z] });
  }
  return { geometry: b.build(), height: 0.03 };
}

/**
 * A cooked patty on a bun: nearly as wide as the bun, a thick brown band with grill marks.
 * @param cook - cook state
 * @returns the patty
 */
function platedPatty(cook: CookState): FoodModel {
  const base = patty(cook);
  if (cook !== COOK.cooked) return base;
  const b = new ModelBuilder();
  b.addBaked(base.geometry, { scale: [1.14, 1.15, 1.14] });
  return { geometry: b.build(), height: base.height * 1.15 };
}

/**
 * One filling as it is drawn inside a burger: wider layers that peek out of the bun. Anything
 * without a special layer keeps its normal model.
 * @param item - the filling
 * @returns the layer
 */
function platedFilling(item: FoodItem): FoodModel {
  switch (item.id) {
    case INGREDIENT.lettuce:
      return item.chopped ? cached('plated:lettuce', platedLettuce) : modelFor(item);
    case INGREDIENT.tomato:
      return item.chopped ? cached('plated:tomato', platedTomato) : modelFor(item);
    case INGREDIENT.cheese:
      return cached('plated:cheese', platedCheese);
    case INGREDIENT.patty:
      return cached(`plated:patty:${item.cook}`, () => platedPatty(item.cook));
    default:
      return modelFor(item);
  }
}

/**
 * Fillings in the order of the first dish on the menu that contains them all, so a plate looks the
 * same whichever order the chef added them in (patty, lettuce, cheese = patty, cheese, lettuce).
 * Ordered dishes already enforce their order when plating, so this changes nothing for them.
 * Falls back to plating order when no dish matches (a plate on its way to the bin).
 * @param fillings - the non-bun, non-side items, in plating order
 * @returns the same items in dish order
 */
function canonicalOrder(fillings: readonly FoodItem[]): FoodItem[] {
  const ids = fillings.map((i) => i.id);
  const dish = Object.values(RECIPES).find((r) => {
    const rest = [...(r.order ?? r.items)];
    return ids.every((id) => {
      const at = rest.indexOf(id);
      if (at < 0) return false;
      rest.splice(at, 1);
      return true;
    });
  });
  if (!dish) return [...fillings];
  const order = dish.order ?? dish.items;
  const pool = [...fillings];
  const out: FoodItem[] = [];
  for (const id of order) {
    const at = pool.findIndex((i) => i.id === id);
    if (at >= 0) out.push(...pool.splice(at, 1));
  }
  return [...out, ...pool];
}

const stackCache = new Map<string, FoodModel>();

/**
 * Everything standing on a plate (bun heel, fillings, crown and side items)
 * merged into ONE cached geometry per distinct contents. The crown is lifted and tilted toward
 * the camera when there are fillings, so the layers show; an empty bun stays closed. Presentation
 * only: the engine's plate contents are unchanged.
 * @param items - plate contents in plating order
 * @returns the merged stack, with its base at the plate's base (y = 0)
 */
function stackModel(items: readonly FoodItem[]): FoodModel {
  const key = items.map((i) => `${i.id}.${i.cook}.${i.chopped ? 1 : 0}`).sort().join('|');
  const hit = stackCache.get(key);
  if (hit) return hit;
  const bun = items.find(isBun);
  // A pita is the base the others sit on, whatever order they were plated in.
  const fillings = canonicalOrder(items.filter((i) => !isBun(i) && !isSideItem(i))).sort((a, c) => Number(c.id === INGREDIENT.pita) - Number(a.id === INGREDIENT.pita));
  const sides = items.filter((i) => isSideItem(i));
  // Shift the stack off-centre when something stands beside it, so neither hides the other. A
  // plate holding only a side item (a drink, fries) puts it in the middle.
  const hasStack = bun !== undefined || fillings.length > 0;
  const sx = sides.length > 0 && hasStack ? -0.08 : 0;
  const b = new ModelBuilder();
  let top = PLATE_SURFACE;
  const look = bun ? bunLookOf(bun) : 'normal';
  if (bun) {
    const heel = bunPart('heel', look);
    b.addBaked(heel.geometry, { pos: [sx, top, 0] });
    top += heel.height;
  }
  for (const item of fillings) {
    const layer = platedFilling(item);
    b.addBaked(layer.geometry, { pos: [sx, top, 0] });
    top += layer.height;
  }
  if (bun) {
    const crown = bunPart('crown', look);
    const open = fillings.length > 0;
    b.addBaked(crown.geometry, open ? { pos: [sx, top + CROWN_LIFT, CROWN_SHIFT_Z], rot: [CROWN_TILT, 0, 0] } : { pos: [sx, top, 0] });
  }
  sides.forEach((item, i) => {
    const m = modelFor(item);
    const at: [number, number, number] = hasStack ? [0.17, PLATE_SURFACE, 0.12 - i * 0.18] : [0, PLATE_SURFACE, (i - (sides.length - 1) / 2) * 0.2];
    b.addBaked(m.geometry, { pos: at, scale: [0.75, 0.75, 0.75] });
  });
  const model = { geometry: b.build(), height: top };
  stackCache.set(key, model);
  return model;
}

/** Height of the plate's eating surface above its base. */
const PLATE_SURFACE = 0.03;

/**
 * Items served beside the stack instead of on it (a carton of fries next to a burger).
 * @param item - the ingredient
 * @returns true when it sits to the side of the plate
 */
function isSideItem(item: FoodItem): boolean {
  return SIDE_ITEMS.has(item.id);
}

/** Things served beside a stack: fries and every drink. */
const SIDE_ITEMS: ReadonlySet<string> = new Set([
  INGREDIENT.fries,
  INGREDIENT.lemonade,
  INGREDIENT.strawberryShake,
  INGREDIENT.chocolateShake,
]);

/**
 * Whether an item is the bun of a plate, whose heel goes under the fillings and crown on top.
 * @param item - any plated ingredient
 * @returns true for the plain bun and the toasted bun
 */
function isBun(item: FoodItem): boolean {
  return item.id === INGREDIENT.bun || item.id === INGREDIENT.toastedBun;
}

/**
 * Colouring of a plated bun: plain, or the toasted bun's cook state.
 * @param item - a bun item
 * @returns the look
 */
function bunLookOf(item: FoodItem): BunLook {
  return item.id === INGREDIENT.toastedBun ? item.cook : 'normal';
}

/**
 * A plate with its contents: the plate and one merged stack mesh (see stackModel), so a burger
 * with any number of layers is two meshes. The engine's plate contents are unchanged; this only
 * decides how they are drawn.
 * @param props.items - plate contents in plating order
 * @param props.y - base height
 */
export function PlateMesh({ items, y = 0 }: { items: readonly FoodItem[]; y?: number }) {
  return (
    <group>
      <mesh geometry={part(PART.plate).geometry} material={foodMat} position={[0, y, 0]} castShadow receiveShadow raycast={() => null} />
      {items.length > 0 && <mesh geometry={stackModel(items).geometry} material={foodMat} position={[0, y, 0]} castShadow raycast={() => null} />}
    </group>
  );
}
