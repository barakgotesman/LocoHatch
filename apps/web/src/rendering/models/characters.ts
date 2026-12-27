import * as THREE from 'three';
import type { ChefSkinId, HatColorId } from '@loco/shared';
import { ModelBuilder, cyl, rbox, shade, sphere } from './build';
import { BODY_AO, BOOT, SKIN_TONE, face } from './chefParts';
import { skinGeometry } from './skins';

/**
 * Character bodies as single merged geometries (one draw call each). Chunky toy proportions: a
 * fat capsule body, an oversized round head with big eyes, rosy cheeks and a smile. Chef skins
 * live in skins.ts; customers are built here. Faces look along +z, which is the direction the
 * person walks (Scene turns the group to the heading).
 */

/**
 * A chef in a colored jacket wearing one of the skins. Each player gets a distinct jacket and
 * may choose their own skin and hat color.
 * @param jacket - jacket color (the player's seat color)
 * @param skin - skin id
 * @param hat - hat color id
 * @returns cached geometry, feet at y = 0
 */
export function chefGeometry(jacket: string, skin: ChefSkinId = 'classic', hat: HatColorId = 'white'): THREE.BufferGeometry {
  return skinGeometry(skin, hat, jacket);
}

const customerCache = new Map<string, THREE.BufferGeometry>();

/**
 * A customer: colored coat, big head with hair, open hungry mouth, hands up. Hair style varies
 * with the hair color so the queue does not look cloned.
 * @param coat - coat color
 * @param hair - hair color
 * @returns cached geometry, feet at y = 0
 */
export function customerGeometry(coat: string, hair: string): THREE.BufferGeometry {
  const key = `${coat}|${hair}`;
  let g = customerCache.get(key);
  if (!g) {
    const b = new ModelBuilder();
    for (const x of [-0.12, 0.12]) b.add(sphere(0.1, 10, 8), BOOT, { pos: [x, 0.07, 0.03], scale: [1, 0.7, 1.25] });
    b.add(new THREE.CapsuleGeometry(0.28, 0.4, 6, 14), coat, { pos: [0, 0.54, 0] });
    b.add(rbox(0.5, 0.05, 0.1, 0.02), '#FFFFFF', { pos: [0, 0.4, 0.24] });
    // Collar, coat buttons and a satchel strap across the chest.
    b.add(cyl(0.13, 0.2, 0.07, 12), '#FFFFFF', { pos: [0, 0.84, 0.02] });
    for (const y of [0.68, 0.56]) b.add(sphere(0.024, 6, 5), '#FFF4DA', { pos: [0, y, 0.285] });
    b.add(rbox(0.05, 0.56, 0.02, 0.008), '#6B4A33', { pos: [0.02, 0.57, 0.285], rot: [0, 0, 0.65] });
    b.add(sphere(0.25, 16, 12), SKIN_TONE, { pos: [0, 1.06, 0] });
    // Hair cap sits back on the head so it never covers the face; a bun or a tuft adds variety.
    b.add(sphere(0.265, 14, 8), hair, { pos: [0, 1.15, -0.05], scale: [1, 0.78, 1] });
    if (hair.charCodeAt(1) % 2 === 0) b.add(sphere(0.1, 8, 6), hair, { pos: [0, 1.38, -0.05] });
    else b.add(sphere(0.07, 8, 6), hair, { pos: [0.08, 1.37, 0.05] });
    face(b, 1.06, 0.25, true);
    for (const x of [-0.33, 0.33]) {
      b.add(new THREE.CapsuleGeometry(0.08, 0.2, 4, 8), coat, { pos: [x, 0.58, 0.05], rot: [0.2, 0, x > 0 ? 0.3 : -0.3] });
      b.add(sphere(0.075, 8, 6), SKIN_TONE, { pos: [x * 1.25, 0.43, 0.1] });
    }
    g = shade(b.build(), BODY_AO);
    customerCache.set(key, g);
  }
  return g;
}
