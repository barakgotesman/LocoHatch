import * as THREE from 'three';
import { ModelBuilder, cyl, rbox, sphere } from './build';

/**
 * Character bodies as single merged geometries (one draw call each). Compact stylized adults:
 * capsule body, round head, small dot eyes; chefs wear a cap and an apron. Faces look along +z,
 * which is the direction the chef walks (Scene turns the group to the heading).
 */

const SKIN = '#F1C9A5';
const EYE = '#1A1A2A';

const chefCache = new Map<string, THREE.BufferGeometry>();

/**
 * A chef in a colored jacket with a white apron and cap. Each player gets a distinct jacket.
 * @param jacket - jacket color (the player's color)
 * @returns cached geometry, feet at y = 0
 */
export function chefGeometry(jacket: string): THREE.BufferGeometry {
  let g = chefCache.get(jacket);
  if (!g) {
    const b = new ModelBuilder();
    b.add(new THREE.CapsuleGeometry(0.24, 0.3, 6, 14), jacket, { pos: [0, 0.42, 0] });
    // Apron: a rounded panel on the front of the body, with a neck strap.
    b.add(rbox(0.36, 0.38, 0.06, 0.03), '#FAFAF5', { pos: [0, 0.36, 0.215], rot: [0.08, 0, 0] });
    b.add(rbox(0.22, 0.03, 0.04, 0.012), '#FAFAF5', { pos: [0, 0.57, 0.2] });
    b.add(sphere(0.2, 16, 12), SKIN, { pos: [0, 0.86, 0] });
    for (const x of [-0.07, 0.07]) b.add(sphere(0.028, 8, 6), EYE, { pos: [x, 0.88, 0.18] });
    // Cap: crown plus a short brim over the eyes.
    b.add(cyl(0.2, 0.21, 0.12, 16), '#FFFFFF', { pos: [0, 1.04, 0] });
    b.add(sphere(0.2, 16, 8), '#FFFFFF', { pos: [0, 1.1, 0], scale: [1, 0.45, 1] });
    b.add(rbox(0.26, 0.025, 0.14, 0.01), '#FFFFFF', { pos: [0, 0.99, 0.2] });
    // Arms as little capsules at the sides, so the silhouette is not just a pill.
    for (const x of [-0.27, 0.27]) b.add(new THREE.CapsuleGeometry(0.07, 0.2, 4, 8), jacket, { pos: [x, 0.42, 0.04], rot: [0.2, 0, x > 0 ? 0.15 : -0.15] });
    g = b.build();
    chefCache.set(jacket, g);
  }
  return g;
}

const customerCache = new Map<string, THREE.BufferGeometry>();

/**
 * A customer: colored coat, head with hair, dot eyes. One color per customer.
 * @param coat - coat color
 * @param hair - hair color
 * @returns cached geometry, feet at y = 0
 */
export function customerGeometry(coat: string, hair: string): THREE.BufferGeometry {
  const key = `${coat}|${hair}`;
  let g = customerCache.get(key);
  if (!g) {
    const b = new ModelBuilder();
    b.add(new THREE.CapsuleGeometry(0.25, 0.4, 6, 14), coat, { pos: [0, 0.5, 0] });
    b.add(sphere(0.2, 14, 12), SKIN, { pos: [0, 1.0, 0] });
    // Hair sits back on the head so it never covers the eyes.
    b.add(sphere(0.21, 14, 8), hair, { pos: [0, 1.1, -0.06], scale: [1, 0.75, 1] });
    // They face the truck (+z), so the eyes are on the +z side.
    for (const x of [-0.07, 0.07]) b.add(sphere(0.026, 8, 6), EYE, { pos: [x, 1.0, 0.18] });
    g = b.build();
    customerCache.set(key, g);
  }
  return g;
}
