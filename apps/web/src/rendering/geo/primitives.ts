import * as THREE from 'three';
import type { ModelBuilder, Motion, Paint } from '../models/build';

/**
 * Shared primitive helpers for the baked scenery models (landmarks, props). Both helpers add a
 * plain 12-triangle box; they differ only in where the position points, so call sites read
 * naturally for what they are building (a stack of floors vs a free-standing part).
 */

/** A 3-vector as a tuple. */
export type V3 = [number, number, number];

/**
 * A plain box positioned by its centre.
 * @param b - builder
 * @param size - w, h, d
 * @param pos - centre
 * @param color - paint
 * @param rot - euler rotation
 * @param motion - sway/bob
 */
export function box(b: ModelBuilder, size: V3, pos: V3, color: Paint, rot: V3 = [0, 0, 0], motion: Motion = {}): void {
  b.add(new THREE.BoxGeometry(...size), color, { pos, rot }, motion);
}

/**
 * A plain box standing on a base height: x and z are the centre, y is the bottom.
 * @param b - builder
 * @param w - width
 * @param h - height
 * @param d - depth
 * @param paint - paint
 * @param x - centre x
 * @param y - base height
 * @param z - centre z
 */
export function groundBox(b: ModelBuilder, w: number, h: number, d: number, paint: Paint, x: number, y: number, z: number): void {
  b.add(new THREE.BoxGeometry(w, h, d), paint, { pos: [x, y + h / 2, z] });
}
