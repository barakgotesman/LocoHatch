import type * as THREE from 'three';
import type { CookState } from '@loco/shared';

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
export interface FoodModel {
  geometry: THREE.BufferGeometry;
  height: number;
}

/** How a bun is coloured: the plain bun, or a toasted bun at one of its cook states. */
export type BunLook = 'normal' | CookState;
