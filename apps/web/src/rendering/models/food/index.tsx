import { useMemo } from 'react';
import type * as THREE from 'three';
import { foodMat } from '../../materials';
import { COOK, INGREDIENT } from '../../ids';
import { ModelBuilder } from '../build';
import type { FoodItem } from './types';
import { modelFor } from './registry';

export { foodHeight } from './registry';
export { PlateMesh } from './plate';
export type { FoodItem } from './types';

/**
 * One food item, one draw call. Its colour depends on its cook state only, never on where it is.
 * @param props.item - the ingredient
 * @param props.y - height of its base
 * @param props.shadow - cast a shadow (off for small decorative copies)
 */
export function FoodMesh({ item, y, shadow = true }: { item: FoodItem; y: number; shadow?: boolean }) {
  return (
    <mesh
      geometry={modelFor(item).geometry}
      material={foodMat}
      position={[0, y, 0]}
      castShadow={shadow}
      raycast={() => null}
    />
  );
}

const crateCache = new Map<string, THREE.BufferGeometry>();
/** How far below the crate rim its heap starts. */
const CRATE_SINK = 0.16;
/** Items at least this tall are heaped loosely; shorter ones are stacked. */
const CRATE_TALL_ITEM = 0.2;

/**
 * The heap a crate shows for one ingredient, built once and cached.
 * @param ingredient - ingredient id the crate hands out
 * @returns the merged geometry, positioned relative to the crate's top surface
 */
function crateGeometry(ingredient: string): THREE.BufferGeometry {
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
  return geometry;
}

/**
 * What a crate shows: a small heap of its fresh ingredient, merged into one geometry so a crate
 * costs one draw call no matter how many items it shows.
 * @param props.ingredient - ingredient id the crate hands out
 */
export function CrateContents({ ingredient }: { ingredient: string }) {
  return <mesh geometry={crateGeometry(ingredient)} material={foodMat} castShadow raycast={() => null} />;
}

/**
 * Every crate heap of a level merged into ONE mesh. Crates never change, so there is no reason
 * to pay a draw call (two with shadows) per crate; with a dozen crates this is the cheapest
 * saving in the kitchen, and it keeps levels with many ingredients inside the draw-call budget.
 * @param props.crates - crate stations (position and ingredient)
 * @param props.top - height of a crate's top surface; the heap sits just above it
 */
export function AllCrateContents({ crates, top }: { crates: readonly { pos: { x: number; y: number }; ingredient?: string }[]; top: number }) {
  const geometry = useMemo(() => {
    const b = new ModelBuilder();
    for (const c of crates) {
      if (c.ingredient) b.addBaked(crateGeometry(c.ingredient), { pos: [c.pos.x, top + 0.03, c.pos.y] });
    }
    return b.build();
  }, [crates, top]);
  return <mesh geometry={geometry} material={foodMat} castShadow raycast={() => null} />;
}
