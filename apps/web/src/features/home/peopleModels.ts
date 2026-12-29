import * as THREE from 'three';
import { ModelBuilder, MOTION } from '../../rendering/models/build';
import type { BackdropModel } from './backdropModels';

/**
 * The little people of the title screen's seafront: strollers, cyclists, e-scooter riders and
 * sunbathers, as low-poly vertex-coloured models in the same style as the rest of the backdrop.
 * Every model is about 0.56 tall, base on y = 0, nose toward +x, so one scale places them all.
 */

/** Clothes, skin and hair of one person. */
interface Look {
  shirt: string;
  pants: string;
  skin: string;
  hair: string;
}

/** A handful of looks, cycled by index: bright beach clothes, a mix of skin and hair tones. */
const LOOKS: readonly Look[] = [
  { shirt: '#F26B3A', pants: '#20376B', skin: '#E8B58A', hair: '#3A2A20' },
  { shirt: '#1FA3A0', pants: '#F4EFE6', skin: '#C98E64', hair: '#1E1A1A' },
  { shirt: '#F2C230', pants: '#2C6FB7', skin: '#F0C8A0', hair: '#B5651D' },
  { shirt: '#E86A9A', pants: '#3B3254', skin: '#8D5A3C', hair: '#161212' },
  { shirt: '#F6F1E6', pants: '#D6453D', skin: '#E8B58A', hair: '#5B3A1E' },
  { shirt: '#2C6FB7', pants: '#E2CBA3', skin: '#B97A52', hair: '#2A2018' },
];

/**
 * The look for an index, wrapping around the list.
 * @param i - any whole number
 * @returns a look
 */
function lookOf(i: number): Look {
  return LOOKS[((i % LOOKS.length) + LOOKS.length) % LOOKS.length]!;
}

/**
 * Add a head with a cap of hair.
 * @param b - baker
 * @param look - the person
 * @param x - head centre x
 * @param y - head centre y
 */
function head(b: ModelBuilder, look: Look, x: number, y: number): void {
  b.add(new THREE.SphereGeometry(0.055, 6, 5), look.skin, { pos: [x, y, 0] });
  b.add(new THREE.SphereGeometry(0.06, 6, 4), look.hair, { pos: [x - 0.004, y + 0.022, 0], scale: [1, 0.6, 1] });
}

/**
 * A person standing or mid-stride. The same mesh is rocked and bobbed in motion, so the legs are
 * set slightly apart like a step.
 * @param b - baker
 * @param look - the person
 * @param x - offset along the model's x
 * @param y - base height
 */
function standing(b: ModelBuilder, look: Look, x = 0, y = 0): void {
  b.add(new THREE.BoxGeometry(0.055, 0.22, 0.06), look.pants, { pos: [x + 0.022, y + 0.11, 0.03], rot: [0, 0, 0.12] });
  b.add(new THREE.BoxGeometry(0.055, 0.22, 0.06), look.pants, { pos: [x - 0.022, y + 0.11, -0.03], rot: [0, 0, -0.12] });
  b.add(new THREE.BoxGeometry(0.12, 0.21, 0.08), look.shirt, { pos: [x, y + 0.32, 0] });
  b.add(new THREE.BoxGeometry(0.035, 0.18, 0.04), look.shirt, { pos: [x + 0.01, y + 0.31, 0.075], rot: [0, 0, 0.25] });
  b.add(new THREE.BoxGeometry(0.035, 0.18, 0.04), look.shirt, { pos: [x - 0.01, y + 0.31, -0.075], rot: [0, 0, -0.25] });
  head(b, look, x, y + 0.5);
}

/**
 * A person walking, for the animated strollers.
 * @param i - look index
 * @returns geometry
 */
export function walkerGeo(i: number): THREE.BufferGeometry {
  const b = new ModelBuilder(MOTION);
  standing(b, lookOf(i));
  return b.build();
}

/**
 * A sunbather sitting on a towel with the knees up, as a baked backdrop model.
 * @param i - look index
 * @returns model
 */
export function sitter(i: number): BackdropModel {
  const look = lookOf(i);
  const b = new ModelBuilder(MOTION);
  const towel = [look.shirt, '#F6F1E6', '#F2C230', '#1FA3A0'][i % 4]!;
  b.add(new THREE.BoxGeometry(0.46, 0.012, 0.3), towel, { pos: [0.02, 0.006, 0] });
  b.add(new THREE.BoxGeometry(0.2, 0.05, 0.055), look.pants, { pos: [0.14, 0.04, 0.03] });
  b.add(new THREE.BoxGeometry(0.2, 0.05, 0.055), look.pants, { pos: [0.14, 0.04, -0.03] });
  b.add(new THREE.BoxGeometry(0.12, 0.2, 0.08), look.shirt, { pos: [0, 0.14, 0], rot: [0, 0, -0.12] });
  head(b, look, 0.01, 0.34);
  return { solid: b.build() };
}

/**
 * Two beach friends sitting side by side: a pair for the quiet corners.
 * @param i - look index of the first
 * @returns model
 */
export function sitterPair(i: number): BackdropModel {
  const a = sitter(i).solid;
  const c = sitter(i + 3).solid;
  c.translate(-0.05, 0, 0.32);
  return { solid: mergeTwo(a, c) };
}

/**
 * Merge two non-indexed vertex-coloured geometries of the same attribute set.
 * @param a - first
 * @param b - second
 * @returns a new geometry; the inputs are disposed
 */
function mergeTwo(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(a.attributes)) {
    const x = a.attributes[name] as THREE.BufferAttribute;
    const y = b.attributes[name] as THREE.BufferAttribute;
    const arr = new Float32Array(x.array.length + y.array.length);
    arr.set(x.array as Float32Array, 0);
    arr.set(y.array as Float32Array, x.array.length);
    out.setAttribute(name, new THREE.BufferAttribute(arr, x.itemSize));
  }
  a.dispose();
  b.dispose();
  return out;
}

/** Wheel radius of the bike (the scooter's wheels are smaller); the rolling maths in the scene uses these. */
export const BIKE_WHEEL = 0.13;
export const SCOOTER_WHEEL = 0.06;

/**
 * One spoked bike wheel in the xy plane, so it spins about z.
 * @param r - radius
 * @returns geometry with a baked colour
 */
export function wheelGeo(r: number): THREE.BufferGeometry {
  const b = new ModelBuilder(MOTION);
  b.add(new THREE.TorusGeometry(r, r * 0.12, 4, 12), '#2A2F4A', {});
  b.add(new THREE.BoxGeometry(r * 1.9, r * 0.06, r * 0.06), '#9AA3B2', {});
  b.add(new THREE.BoxGeometry(r * 0.06, r * 1.9, r * 0.06), '#9AA3B2', {});
  return b.build();
}

/**
 * A cyclist: frame, seat, bars and a rider leaning forward with bent legs (the wheels are separate
 * meshes so they can turn).
 * @param i - look index
 * @returns geometry
 */
export function cyclistGeo(i: number): THREE.BufferGeometry {
  const look = lookOf(i);
  const b = new ModelBuilder(MOTION);
  const frame = ['#E0483B', '#1FA3A0', '#F2C230'][i % 3]!;
  b.add(new THREE.BoxGeometry(0.4, 0.02, 0.02), frame, { pos: [0, 0.2, 0], rot: [0, 0, 0.12] });
  b.add(new THREE.BoxGeometry(0.02, 0.22, 0.02), frame, { pos: [-0.1, 0.2, 0], rot: [0, 0, 0.1] });
  b.add(new THREE.BoxGeometry(0.02, 0.24, 0.02), '#2A2F4A', { pos: [0.2, 0.2, 0], rot: [0, 0, -0.25] });
  b.add(new THREE.BoxGeometry(0.02, 0.02, 0.12), '#2A2F4A', { pos: [0.24, 0.33, 0] });
  b.add(new THREE.BoxGeometry(0.1, 0.02, 0.05), '#2A2F4A', { pos: [-0.1, 0.33, 0] });
  // Rider: bent legs to the pedals, torso leaning forward, arms to the bars.
  b.add(new THREE.BoxGeometry(0.2, 0.055, 0.06), look.pants, { pos: [0.02, 0.27, 0.035], rot: [0, 0, -0.55] });
  b.add(new THREE.BoxGeometry(0.2, 0.055, 0.06), look.pants, { pos: [0.02, 0.27, -0.035], rot: [0, 0, -0.35] });
  b.add(new THREE.BoxGeometry(0.2, 0.1, 0.08), look.shirt, { pos: [0.02, 0.43, 0], rot: [0, 0, -0.9] });
  b.add(new THREE.BoxGeometry(0.17, 0.035, 0.04), look.shirt, { pos: [0.14, 0.43, 0.07], rot: [0, 0, -0.35] });
  b.add(new THREE.BoxGeometry(0.17, 0.035, 0.04), look.shirt, { pos: [0.14, 0.43, -0.07], rot: [0, 0, -0.35] });
  head(b, look, 0.12, 0.55);
  b.add(new THREE.SphereGeometry(0.06, 6, 4), '#F2C230', { pos: [0.115, 0.575, 0], scale: [1, 0.6, 1] });
  return b.build();
}

/**
 * An electric-scooter rider: a long deck, a stem and bars, and the rider standing upright on it.
 * @param i - look index
 * @returns geometry
 */
export function scooterGeo(i: number): THREE.BufferGeometry {
  const look = lookOf(i);
  const b = new ModelBuilder(MOTION);
  b.add(new THREE.BoxGeometry(0.36, 0.025, 0.09), '#2A2F4A', { pos: [0, 0.07, 0] });
  b.add(new THREE.BoxGeometry(0.025, 0.5, 0.025), '#9AA3B2', { pos: [0.19, 0.31, 0], rot: [0, 0, -0.12] });
  b.add(new THREE.BoxGeometry(0.025, 0.025, 0.14), '#2A2F4A', { pos: [0.22, 0.56, 0] });
  b.add(new THREE.BoxGeometry(0.06, 0.05, 0.05), '#E0483B', { pos: [0.19, 0.12, 0] });
  standing(b, look, -0.04, 0.08);
  return b.build();
}
