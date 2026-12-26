import * as THREE from 'three';
import type { CookState } from '@loco/shared';
import { foodMat, foodPerfectMat } from '../materials';
import { FOOD } from '../theme';
import { COOK, INGREDIENT } from '../ids';
import type { IngredientId } from '../ids';
import { ModelBuilder, cyl, decoRandom, dome, lathe, rbox, sphere, wobble } from './build';

/**
 * Food models, keyed by ingredient id. Accessibility rule: every state change changes the SHAPE,
 * not just the color (raw thick puck -> cooked thinner puck with grill marks -> burnt flat jagged
 * crisp; whole head -> flat ruffled layer; neat raw sticks -> golden fries standing in a carton
 * -> short charred heap). Each model is one merged, vertex-colored geometry, so any food item is
 * exactly one draw call. Geometries are cached at module level and shared by every instance.
 */

/**
 * What the renderer needs to know about an ingredient. Structural on purpose: `chopped` is
 * optional so this accepts engine items with or without the chopping fields.
 */
export interface FoodItem {
  id: string;
  cook: CookState;
  perfect: boolean;
  chopped?: boolean;
}

/** A built food model: its geometry and how tall it is when stacked. */
interface FoodModel {
  geometry: THREE.BufferGeometry;
  height: number;
}

/**
 * Bun: rounded golden heel. Its crown is a separate model so a plated burger can be drawn as
 * heel, fillings, crown, which reads as a burger from any angle.
 * @returns the heel
 */
function bunHeel(): FoodModel {
  const b = new ModelBuilder();
  b.add(cyl(0.27, 0.25, 0.06, 18), FOOD.bun, { pos: [0, 0.03, 0] });
  b.add(cyl(0.265, 0.27, 0.012, 18), FOOD.bunCrumb, { pos: [0, 0.066, 0] });
  // A darker baked band and a paler middle to the crumb.
  b.add(cyl(0.266, 0.262, 0.016, 18), FOOD.bunTop, { pos: [0, 0.018, 0] });
  b.add(cyl(0.17, 0.17, 0.004, 14), '#FFF0C9', { pos: [0, 0.072, 0] });
  return { geometry: b.build(), height: 0.072 };
}

/**
 * Bun crown: a sesame-topped dome.
 * @returns the crown
 */
function bunCrown(): FoodModel {
  const b = new ModelBuilder();
  b.add(cyl(0.27, 0.27, 0.012, 18), FOOD.bunCrumb, { pos: [0, 0.006, 0] });
  b.add(dome(0.285, 18), FOOD.bunTop, { pos: [0, 0.01, 0], scale: [1, 0.52, 1] });
  const rnd = decoRandom(42);
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 0.05 + rnd() * 0.17;
    // Seeds follow the dome surface: y of a squashed sphere at radius r.
    const y = 0.01 + 0.52 * Math.sqrt(Math.max(0, 0.285 ** 2 - r * r));
    b.add(sphere(0.022, 6, 4), FOOD.sesame, { pos: [Math.cos(a) * r, y, Math.sin(a) * r], rot: [0, a, 0], scale: [1.4, 0.5, 0.8] });
  }
  return { geometry: b.build(), height: 0.16 };
}

/**
 * A loose bun: heel and crown together.
 * @returns the whole bun
 */
function bunWhole(): FoodModel {
  const b = new ModelBuilder();
  b.addBaked(part(PART.bunHeel).geometry);
  b.addBaked(part(PART.bunCrown).geometry, { pos: [0, 0.072, 0] });
  return { geometry: b.build(), height: 0.23 };
}

/**
 * Patty. Raw: thick smooth pink puck with fat specks. Cooked: thinner, shrunk, brown, with dark
 * grill bars across the top. Burnt: flat, small, jagged black crisp with ember cracks.
 * @param cook - cook state
 * @returns the patty
 */
function patty(cook: CookState): FoodModel {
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
function lettuce(chopped: boolean): FoodModel {
  const b = new ModelBuilder();
  if (!chopped) {
    b.add(sphere(0.17, 12, 9), FOOD.lettuceDark, { pos: [0, 0.16, 0], scale: [1, 0.9, 1] });
    const rnd = decoRandom(3);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rnd() * 0.4;
      b.add(sphere(0.11, 10, 8), i % 2 === 0 ? FOOD.lettuce : FOOD.lettuceDark, {
        pos: [Math.cos(a) * 0.12, 0.12 + rnd() * 0.06, Math.sin(a) * 0.12],
        scale: [1, 1.1, 0.7],
        rot: [0, -a, 0.3],
      });
    }
    b.add(sphere(0.1, 10, 8), FOOD.lettuceRib, { pos: [0, 0.28, 0], scale: [1, 0.6, 1] });
    return { geometry: b.build(), height: 0.33 };
  }
  b.add(wobble(cyl(0.3, 0.3, 0.035, 32), 0.03, 9, 0.5), FOOD.lettuce, { pos: [0, 0.0175, 0] });
  b.add(wobble(cyl(0.2, 0.2, 0.012, 20), 0.02, 7, 2), FOOD.lettuceRib, { pos: [0, 0.04, 0] });
  return { geometry: b.build(), height: 0.045 };
}

/**
 * Tomato. Whole: a round fruit with a green star calyx and stem. Chopped: two overlapping slices
 * showing pale flesh and seeds, flat enough to stack.
 * @param chopped - cut on a board yet
 * @returns the tomato
 */
function tomato(chopped: boolean): FoodModel {
  const b = new ModelBuilder();
  if (!chopped) {
    b.add(sphere(0.19, 16, 12), FOOD.tomato, { pos: [0, 0.165, 0], scale: [1, 0.85, 1] });
  // A painted-on glint, so the skin reads as glossy.
  b.add(sphere(0.035, 6, 4), '#FFD9CF', { pos: [-0.08, 0.29, 0.085], scale: [1.3, 0.5, 0.9] });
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
function cheese(): FoodModel {
  const b = new ModelBuilder();
  b.add(rbox(0.42, 0.025, 0.42, 0.008), FOOD.cheese, { pos: [0, 0.0125, 0], rot: [0, Math.PI / 4, 0] });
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
function fries(cook: CookState): FoodModel {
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
      b.add(rbox(0.04, 0.3, 0.04, 0.01), FOOD.friesCooked, {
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
 * Plate: a turned dish with a raised rim.
 * @returns the plate
 */
function plate(): FoodModel {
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
function cached(key: string, build: () => FoodModel): FoodModel {
  let m = cache.get(key);
  if (!m) {
    m = build();
    cache.set(key, m);
  }
  return m;
}

/** Models that are not an ingredient look of their own: bun halves, the plate, the fallback. */
const PART = {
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
 * A shared part model.
 * @param key - part key
 * @returns the cached model
 */
function part(key: PartKey): FoodModel {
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
  [INGREDIENT.bun]: { varies: VARIES.none, build: bunWhole },
  [INGREDIENT.patty]: { varies: VARIES.cook, build: (i) => patty(i.cook) },
  [INGREDIENT.lettuce]: { varies: VARIES.chop, build: (i) => lettuce(!!i.chopped) },
  [INGREDIENT.tomato]: { varies: VARIES.chop, build: (i) => tomato(!!i.chopped) },
  [INGREDIENT.cheese]: { varies: VARIES.none, build: cheese },
  [INGREDIENT.fries]: { varies: VARIES.cook, build: (i) => fries(i.cook) },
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
function modelFor(item: FoodItem): FoodModel {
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

/** Height of the plate's eating surface above its base. */
export const PLATE_SURFACE = 0.03;

/**
 * Items served beside the stack instead of on it (a carton of fries next to a burger).
 * @param item - the ingredient
 * @returns true when it sits to the side of the plate
 */
export function isSideItem(item: FoodItem): boolean {
  return item.id === INGREDIENT.fries;
}

/**
 * One food item, one draw call.
 * @param props.item - the ingredient
 * @param props.y - height of its base
 * @param props.shadow - cast a shadow (off for small decorative copies)
 */
export function FoodMesh({ item, y, shadow = true }: { item: FoodItem; y: number; shadow?: boolean }) {
  return (
    <mesh
      geometry={modelFor(item).geometry}
      material={item.perfect ? foodPerfectMat : foodMat}
      position={[0, y, 0]}
      castShadow={shadow}
      raycast={() => null}
    />
  );
}

/**
 * A plate with its contents. Purely presentational ordering: a bun is split into heel (bottom)
 * and crown (top) around the fillings, and side items stand next to the stack. The engine's
 * plate contents are unchanged; this only decides where each item is drawn.
 * @param props.items - plate contents in plating order
 * @param props.y - base height
 */
export function PlateMesh({ items, y = 0 }: { items: readonly FoodItem[]; y?: number }) {
  const hasBun = items.some((i) => i.id === INGREDIENT.bun);
  const fillings = items.filter((i) => i.id !== INGREDIENT.bun && !isSideItem(i));
  const sides = items.filter((i) => isSideItem(i));
  // Shift the stack off-centre when something stands beside it, so neither hides the other.
  const sx = sides.length > 0 ? -0.08 : 0;
  const nodes: React.ReactNode[] = [];
  let top = y + PLATE_SURFACE;
  if (hasBun) {
    const heel = part(PART.bunHeel);
    nodes.push(<mesh key="heel" geometry={heel.geometry} material={foodMat} position={[sx, top, 0]} castShadow raycast={() => null} />);
    top += heel.height;
  }
  fillings.forEach((item, i) => {
    nodes.push(
      <group key={`f${i}`} position={[sx, 0, 0]}>
        <FoodMesh item={item} y={top} />
      </group>,
    );
    top += foodHeight(item);
  });
  if (hasBun) {
    nodes.push(<mesh key="crown" geometry={part(PART.bunCrown).geometry} material={foodMat} position={[sx, top, 0]} castShadow raycast={() => null} />);
  }
  sides.forEach((item, i) => {
    nodes.push(
      <group key={`s${i}`} position={[0.17, 0, 0.12 - i * 0.18]} scale={0.75}>
        <FoodMesh item={item} y={(y + PLATE_SURFACE) / 0.75} />
      </group>,
    );
  });
  return (
    <group>
      <mesh geometry={part(PART.plate).geometry} material={foodMat} position={[0, y, 0]} castShadow receiveShadow raycast={() => null} />
      {nodes}
    </group>
  );
}

const crateCache = new Map<string, THREE.BufferGeometry>();
/** How far below the crate rim its heap starts. */
const CRATE_SINK = 0.16;
/** Items at least this tall are heaped loosely; shorter ones are stacked. */
const CRATE_TALL_ITEM = 0.2;

/**
 * What a crate shows: a small heap of its fresh ingredient, merged into one geometry so a crate
 * costs one draw call no matter how many items it shows.
 * @param props.ingredient - ingredient id the crate hands out
 */
export function CrateContents({ ingredient }: { ingredient: string }) {
  let geometry = crateCache.get(ingredient);
  if (!geometry) {
    const item: FoodItem = { id: ingredient, cook: COOK.raw, perfect: false, chopped: false };
    const m = modelFor(item);
    const b = new ModelBuilder();
    if (m.height >= CRATE_TALL_ITEM) {
      // Round items: two side by side and one behind, sunk into the crate so only tops show.
      const s = 0.72;
      const base = -CRATE_SINK;
      b.addBaked(m.geometry, { pos: [-0.17, base, 0.1], rot: [0, 0.4, 0], scale: [s, s, s] });
      b.addBaked(m.geometry, { pos: [0.17, base, 0.06], rot: [0, -0.7, 0], scale: [s, s, s] });
      b.addBaked(m.geometry, { pos: [0, base + 0.02, -0.15], rot: [0.12, 1.1, 0], scale: [s, s, s] });
    } else {
      // Flat items (slices, patties, sticks): a neat stack that rises to the rim, so the crate
      // reads as full instead of showing one sliver at the bottom.
      const s = 0.8;
      const layers = Math.max(2, Math.min(6, Math.round(CRATE_SINK / (m.height * s))));
      for (let i = 0; i < layers; i++) {
        b.addBaked(m.geometry, { pos: [(i % 2) * 0.04 - 0.02, -CRATE_SINK + i * m.height * s * 1.05, (i % 2) * 0.03], rot: [0, i * (ingredient === INGREDIENT.cheese ? 0.07 : 0.5), 0], scale: [s, s, s] });
      }
    }
    geometry = b.build();
    crateCache.set(ingredient, geometry);
  }
  return <mesh geometry={geometry} material={foodMat} castShadow raycast={() => null} />;
}
