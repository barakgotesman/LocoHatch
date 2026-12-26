import * as THREE from 'three';
import { ModelBuilder, cyl, rbox, sphere } from './build';

/**
 * Character bodies as single merged geometries (one draw call each). Chunky toy proportions: a
 * fat capsule body, an oversized round head with big eyes, rosy cheeks and a smile; chefs wear a
 * puffy hat, an apron with a pocket and a neckerchief; everyone has hands and boots. Faces look
 * along +z, which is the direction the chef walks (Scene turns the group to the heading).
 */

const SKIN = '#F6CFA9';
const EYE = '#1A1A2A';
const CHEEK = '#FF8E8E';
const BOOT = '#3A2A55';

/**
 * Face on the +z side of a head: big white eyes with pupils and glints, rosy cheeks, and a smile.
 * @param b - builder
 * @param y - head centre height
 * @param r - head radius
 * @param open - draw an open (surprised or hungry) mouth instead of a smile
 */
function face(b: ModelBuilder, y: number, r: number, open: boolean): void {
  for (const x of [-0.085, 0.085]) {
    b.add(sphere(0.055, 10, 8), '#FFFFFF', { pos: [x, y + 0.03, r * 0.86], scale: [1, 1.15, 0.6] });
    b.add(sphere(0.032, 8, 6), EYE, { pos: [x, y + 0.025, r * 0.86 + 0.025], scale: [1, 1.15, 0.6] });
    b.add(sphere(0.012, 5, 4), '#FFFFFF', { pos: [x + 0.012, y + 0.045, r * 0.86 + 0.045] });
    b.add(sphere(0.04, 8, 6), CHEEK, { pos: [x * 1.9, y - 0.05, r * 0.78], scale: [1, 0.6, 0.4] });
  }
  if (open) b.add(sphere(0.045, 8, 6), '#7A2430', { pos: [0, y - 0.085, r * 0.9], scale: [1.2, 0.9, 0.5] });
  else b.add(rbox(0.1, 0.022, 0.03, 0.01), '#7A2430', { pos: [0, y - 0.08, r * 0.92] });
}

const chefCache = new Map<string, THREE.BufferGeometry>();

/**
 * A chef in a colored jacket with a white apron, neckerchief and puffy hat. Each player gets a
 * distinct jacket.
 * @param jacket - jacket color (the player's color)
 * @returns cached geometry, feet at y = 0
 */
export function chefGeometry(jacket: string): THREE.BufferGeometry {
  let g = chefCache.get(jacket);
  if (!g) {
    const b = new ModelBuilder();
    // Boots and legs.
    for (const x of [-0.11, 0.11]) b.add(sphere(0.1, 10, 8), BOOT, { pos: [x, 0.07, 0.03], scale: [1, 0.7, 1.25] });
    b.add(new THREE.CapsuleGeometry(0.28, 0.3, 6, 14), jacket, { pos: [0, 0.46, 0] });
    // Double-breasted buttons and a white collar ring.
    for (const dy of [0.5, 0.38]) b.add(sphere(0.022, 6, 5), '#FFFFFF', { pos: [-0.12, dy, 0.265] });
    // Apron: rounded panel with a pocket, and a neckerchief in the accent color.
    b.add(rbox(0.42, 0.4, 0.07, 0.035), '#FFFFFF', { pos: [0, 0.34, 0.24], rot: [0.08, 0, 0] });
    b.add(rbox(0.2, 0.1, 0.03, 0.015), '#D9E4F2', { pos: [0.05, 0.28, 0.285] });
    b.add(rbox(0.3, 0.05, 0.06, 0.02), '#FFD23F', { pos: [0, 0.6, 0.2] });
    b.add(cyl(0.1, 0.16, 0.12, 8), '#FFD23F', { pos: [0, 0.6, 0.16], rot: [0.6, 0, 0], scale: [1.3, 0.6, 0.6] });
    // Head, a little oversized for the toy look.
    b.add(sphere(0.25, 18, 14), SKIN, { pos: [0, 0.92, 0] });
    face(b, 0.92, 0.25, false);
    // Hat: band, puffy crown and a pleat ball on top.
    b.add(cyl(0.235, 0.24, 0.1, 16), '#FFFFFF', { pos: [0, 1.1, 0] });
    b.add(sphere(0.27, 16, 10), '#FFFFFF', { pos: [0, 1.25, 0], scale: [1, 0.78, 1] });
    b.add(sphere(0.11, 10, 8), '#FFFFFF', { pos: [0.1, 1.38, 0.02] });
    b.add(sphere(0.09, 10, 8), '#F1F4F9', { pos: [-0.1, 1.37, -0.04] });
    b.add(rbox(0.5, 0.035, 0.07, 0.015), jacket, { pos: [0, 1.07, 0.0], scale: [1, 1, 1] });
    // Arms with round gloved hands, out to the sides so the silhouette is not just a pill.
    for (const x of [-0.34, 0.34]) {
      b.add(new THREE.CapsuleGeometry(0.085, 0.18, 4, 8), jacket, { pos: [x, 0.46, 0.05], rot: [0.3, 0, x > 0 ? 0.35 : -0.35] });
      b.add(sphere(0.09, 8, 6), '#FFFFFF', { pos: [x * 1.28, 0.33, 0.12] });
    }
    g = b.build();
    chefCache.set(jacket, g);
  }
  return g;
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
    b.add(sphere(0.25, 16, 12), SKIN, { pos: [0, 1.06, 0] });
    // Hair cap sits back on the head so it never covers the face; a bun or a tuft adds variety.
    b.add(sphere(0.265, 14, 8), hair, { pos: [0, 1.15, -0.05], scale: [1, 0.78, 1] });
    if (hair.charCodeAt(1) % 2 === 0) b.add(sphere(0.1, 8, 6), hair, { pos: [0, 1.38, -0.05] });
    else b.add(sphere(0.07, 8, 6), hair, { pos: [0.08, 1.37, 0.05] });
    face(b, 1.06, 0.25, true);
    for (const x of [-0.33, 0.33]) {
      b.add(new THREE.CapsuleGeometry(0.08, 0.2, 4, 8), coat, { pos: [x, 0.58, 0.05], rot: [0.2, 0, x > 0 ? 0.3 : -0.3] });
      b.add(sphere(0.075, 8, 6), SKIN, { pos: [x * 1.25, 0.43, 0.1] });
    }
    g = b.build();
    customerCache.set(key, g);
  }
  return g;
}
