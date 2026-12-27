import * as THREE from 'three';
import { ModelBuilder, cyl, rbox, shade, sphere } from '../models/build';

/**
 * Geometry of the decorative street life: passers-by, a dog on a lead, cars, bikes and birds.
 * Same toy style as the chefs and customers (capsule bodies, oversized round heads) but a size
 * smaller, with arms down and a calm face, so nobody mistakes a passer-by for a customer in the
 * queue. Each is one merged geometry (one draw call), feet at y = 0, facing +z.
 */

const SKIN = ['#F6CFA9', '#E0A97C', '#B77A52', '#8A5A3A'];
const BOOT = '#3A2A55';
const AO = { floor: 0, reach: 0.7, strength: 0.3, tint: '#7A5AB8' };

/** What a passer-by carries or wears on top. */
export type Accessory = 'none' | 'cap' | 'hat' | 'umbrella' | 'bag' | 'phone';

/** Look of one passer-by. */
export interface WalkerLook {
  coat: string;
  hair: string;
  skin: number;
  accessory: Accessory;
  /** Umbrella colour, when carried. */
  brolly?: string;
}

const walkerCache = new Map<string, THREE.BufferGeometry>();

/**
 * A passer-by: boots, a coat, a round head with hair and two dot eyes, arms down, plus an
 * accessory that gives variety (cap, sun hat, umbrella, shoulder bag, phone).
 * @param look - colours and accessory
 * @returns cached geometry
 */
export function walkerGeometry(look: WalkerLook): THREE.BufferGeometry {
  const key = `${look.coat}|${look.hair}|${look.skin}|${look.accessory}|${look.brolly ?? ''}`;
  let g = walkerCache.get(key);
  if (!g) {
    const b = new ModelBuilder();
    const skin = SKIN[look.skin % SKIN.length]!;
    for (const x of [-0.1, 0.1]) b.add(sphere(0.09, 7, 5), BOOT, { pos: [x, 0.06, 0.03], scale: [1, 0.7, 1.25] });
    b.add(new THREE.CapsuleGeometry(0.25, 0.36, 4, 10), look.coat, { pos: [0, 0.5, 0] });
    b.add(sphere(0.23, 12, 9), skin, { pos: [0, 0.98, 0] });
    b.add(sphere(0.24, 10, 6), look.hair, { pos: [0, 1.06, -0.05], scale: [1, 0.78, 1] });
    for (const x of [-0.08, 0.08]) b.add(sphere(0.026, 5, 4), '#1A1A2A', { pos: [x, 1.0, 0.2] });
    for (const x of [-0.3, 0.3]) {
      b.add(new THREE.CapsuleGeometry(0.07, 0.22, 3, 6), look.coat, { pos: [x, 0.5, 0.02], rot: [0, 0, x > 0 ? 0.12 : -0.12] });
      b.add(sphere(0.065, 6, 5), skin, { pos: [x * 1.05, 0.34, 0.02] });
    }
    switch (look.accessory) {
      case 'cap':
        b.add(sphere(0.25, 10, 6), '#E8432E', { pos: [0, 1.1, -0.03], scale: [1, 0.55, 1] });
        b.add(rbox(0.28, 0.025, 0.2, 0.01), '#E8432E', { pos: [0, 1.06, 0.24] });
        break;
      case 'hat':
        b.add(cyl(0.38, 0.38, 0.03, 12), '#F2CC8F', { pos: [0, 1.14, 0] });
        b.add(cyl(0.2, 0.22, 0.14, 10), '#F2CC8F', { pos: [0, 1.22, 0] });
        break;
      case 'umbrella':
        b.add(cyl(0.015, 0.015, 0.9, 5), '#3A3F4B', { pos: [0.3, 0.9, 0.05] });
        b.add(new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), look.brolly ?? '#E8432E', { pos: [0.3, 1.34, 0.05], scale: [1, 0.55, 1] });
        break;
      case 'bag':
        b.add(rbox(0.3, 0.26, 0.12, 0.03), '#8A4B2A', { pos: [-0.3, 0.32, 0.03] });
        b.add(rbox(0.04, 0.5, 0.02, 0.01), '#8A4B2A', { pos: [0, 0.6, 0.23], rot: [0, 0, -0.7] });
        break;
      case 'phone':
        b.add(rbox(0.1, 0.16, 0.02, 0.01), '#1A1A2A', { pos: [0.18, 0.62, 0.3], rot: [0.5, 0, 0] });
        break;
      case 'none':
        break;
    }
    g = shade(b.build(), AO);
    walkerCache.set(key, g);
  }
  return g;
}

let dogCache: THREE.BufferGeometry | null = null;

/**
 * A small dog trotting on a lead. The lead rises toward +z, where its walker stands.
 * @returns cached geometry
 */
export function dogGeometry(): THREE.BufferGeometry {
  if (!dogCache) {
    const b = new ModelBuilder();
    const fur = '#C98B4E';
    b.add(new THREE.CapsuleGeometry(0.1, 0.28, 3, 8), fur, { pos: [0, 0.27, 0], rot: [Math.PI / 2, 0, 0] });
    b.add(sphere(0.11, 8, 6), fur, { pos: [0, 0.38, 0.27] });
    b.add(sphere(0.045, 5, 4), '#3B2A20', { pos: [0, 0.35, 0.38] });
    for (const x of [-0.07, 0.07]) {
      b.add(sphere(0.045, 5, 4), '#8A4B2A', { pos: [x, 0.45, 0.24], scale: [0.6, 1.2, 0.8] });
      b.add(sphere(0.02, 4, 3), '#1A1A2A', { pos: [x * 0.8, 0.4, 0.36] });
    }
    for (const x of [-0.06, 0.06]) for (const z of [-0.14, 0.14]) b.add(cyl(0.025, 0.025, 0.17, 5), fur, { pos: [x, 0.09, z] });
    b.add(cyl(0.02, 0.03, 0.18, 5), fur, { pos: [0, 0.36, -0.28], rot: [-0.9, 0, 0] });
    // The lead: a thin strip from the collar up to the walker's hand.
    b.add(new THREE.BoxGeometry(0.015, 0.012, 0.75), '#E8432E', { pos: [0, 0.42, 0.62], rot: [-0.14, 0, 0] });
    dogCache = shade(b.build(), AO);
  }
  return dogCache;
}

const carCache = new Map<string, THREE.BufferGeometry>();

/**
 * A small hatchback driving toward +z, with a glass cabin, wheels and head and tail lights.
 * @param paint - body colour
 * @returns cached geometry
 */
export function carGeometry(paint: string): THREE.BufferGeometry {
  let g = carCache.get(paint);
  if (!g) {
    const b = new ModelBuilder();
    b.add(rbox(0.9, 0.3, 1.9, 0.1), paint, { pos: [0, 0.28, 0] });
    b.add(rbox(0.8, 0.26, 1.0, 0.1), paint, { pos: [0, 0.5, -0.1] });
    b.add(new THREE.BoxGeometry(0.82, 0.14, 0.86), '#3B4A6B', { pos: [0, 0.5, -0.1] });
    for (const dx of [-0.44, 0.44]) for (const dz of [-0.6, 0.6]) b.add(cyl(0.15, 0.15, 0.1, 8), '#25262D', { pos: [dx, 0.15, dz], rot: [0, 0, Math.PI / 2] });
    for (const dx of [-0.3, 0.3]) {
      b.add(new THREE.BoxGeometry(0.16, 0.08, 0.04), '#FFF3C4', { pos: [dx, 0.28, 0.96] });
      b.add(new THREE.BoxGeometry(0.16, 0.08, 0.04), '#D8392F', { pos: [dx, 0.28, -0.96] });
    }
    g = shade(b.build(), AO);
    carCache.set(paint, g);
  }
  return g;
}

const bikeCache = new Map<string, THREE.BufferGeometry>();

/**
 * A cyclist riding toward +z: two wheels, a frame, a rider in a coloured jacket with a helmet.
 * @param jacket - rider jacket colour
 * @returns cached geometry
 */
export function bikeGeometry(jacket: string): THREE.BufferGeometry {
  let g = bikeCache.get(jacket);
  if (!g) {
    const b = new ModelBuilder();
    for (const z of [-0.45, 0.45]) b.add(new THREE.TorusGeometry(0.2, 0.03, 5, 12), '#25262D', { pos: [0, 0.2, z], rot: [0, Math.PI / 2, 0] });
    b.add(new THREE.BoxGeometry(0.04, 0.04, 0.9), '#3FB8E8', { pos: [0, 0.38, 0], rot: [0.15, 0, 0] });
    b.add(new THREE.BoxGeometry(0.3, 0.03, 0.03), '#3A3F4B', { pos: [0, 0.62, 0.42] });
    b.add(new THREE.CapsuleGeometry(0.13, 0.26, 3, 8), jacket, { pos: [0, 0.75, -0.05], rot: [0.5, 0, 0] });
    b.add(sphere(0.14, 8, 6), SKIN[1]!, { pos: [0, 1.08, 0.12] });
    b.add(sphere(0.15, 8, 5), '#FFC857', { pos: [0, 1.13, 0.1], scale: [1, 0.7, 1.1] });
    g = shade(b.build(), AO);
    bikeCache.set(jacket, g);
  }
  return g;
}

let birdCache: THREE.BufferGeometry | null = null;

/**
 * A small bird: round body, head, beak and tail.
 * @returns cached geometry, facing +z
 */
export function birdGeometry(): THREE.BufferGeometry {
  if (!birdCache) {
    const b = new ModelBuilder();
    b.add(sphere(0.1, 7, 5), '#9AA3B2', { pos: [0, 0.12, 0], scale: [1, 0.85, 1.3] });
    b.add(sphere(0.06, 6, 5), '#7E8794', { pos: [0, 0.2, 0.12] });
    b.add(new THREE.ConeGeometry(0.025, 0.07, 4), '#F4A81D', { pos: [0, 0.2, 0.19], rot: [Math.PI / 2, 0, 0] });
    b.add(new THREE.BoxGeometry(0.08, 0.02, 0.12), '#6E7684', { pos: [0, 0.15, -0.17], rot: [0.3, 0, 0] });
    birdCache = b.build();
  }
  return birdCache;
}
