import * as THREE from 'three';
import { cyl, rbox, sphere } from './build';
import type { ModelBuilder } from './build';

/**
 * Pieces shared by every person model (chefs in all their skins, and customers): skin tone,
 * face, boots, arms and the occlusion tint. All people stand with their feet at y = 0 and look
 * along +z; the head is a sphere of radius 0.25 centred at y 0.92 (customers: 1.06).
 */

export const SKIN_TONE = '#F6CFA9';
export const EYE = '#1A1A2A';
export const CHEEK = '#FF8E8E';
export const BOOT = '#3A2A55';
/** Occlusion towards the feet, so bodies look round and grounded. */
export const BODY_AO = { floor: 0, reach: 0.75, strength: 0.34, tint: '#7A5AB8' };

/** Head height of a chef and its radius, shared by every skin so hats line up. */
export const HEAD_Y = 0.92;
export const HEAD_R = 0.25;

/**
 * Face on the +z side of a head: big white eyes with pupils and glints, rosy cheeks, and a smile.
 * @param b - builder
 * @param y - head centre height
 * @param r - head radius
 * @param open - draw an open (surprised or hungry) mouth instead of a smile
 */
export function face(b: ModelBuilder, y: number, r: number, open: boolean): void {
  for (const x of [-0.085, 0.085]) {
    // Brow and ear on each side.
    b.add(rbox(0.07, 0.018, 0.02, 0.006), '#5A3A28', { pos: [x, y + 0.11, r * 0.89], rot: [0, 0, x > 0 ? -0.12 : 0.12] });
    b.add(sphere(0.055, 8, 6), SKIN_TONE, { pos: [(x > 0 ? 1 : -1) * r * 0.97, y, 0], scale: [0.55, 1, 0.8] });
    b.add(sphere(0.055, 10, 8), '#FFFFFF', { pos: [x, y + 0.03, r * 0.86], scale: [1, 1.15, 0.6] });
    b.add(sphere(0.032, 8, 6), EYE, { pos: [x, y + 0.025, r * 0.86 + 0.025], scale: [1, 1.15, 0.6] });
    b.add(sphere(0.012, 5, 4), '#FFFFFF', { pos: [x + 0.012, y + 0.045, r * 0.86 + 0.045] });
    b.add(sphere(0.04, 8, 6), CHEEK, { pos: [x * 1.9, y - 0.05, r * 0.78], scale: [1, 0.6, 0.4] });
  }
  if (open) b.add(sphere(0.045, 8, 6), '#7A2430', { pos: [0, y - 0.085, r * 0.9], scale: [1.2, 0.9, 0.5] });
  else b.add(rbox(0.1, 0.022, 0.03, 0.01), '#7A2430', { pos: [0, y - 0.08, r * 0.92] });
}

/**
 * Round boots under the body.
 * @param b - builder
 * @param color - boot colour
 * @param skipRight - leave out the right boot (a skin supplies its own, like a peg leg)
 */
export function boots(b: ModelBuilder, color = BOOT, skipRight = false): void {
  for (const x of [-0.11, 0.11]) {
    if (skipRight && x > 0) continue;
    b.add(sphere(0.1, 10, 8), color, { pos: [x, 0.07, 0.03], scale: [1, 0.7, 1.25] });
  }
}

/**
 * The jacket: a fat capsule in the player's seat colour, so seats stay told apart whatever skin
 * is worn.
 * @param b - builder
 * @param jacket - jacket colour
 */
export function torso(b: ModelBuilder, jacket: string): void {
  b.add(new THREE.CapsuleGeometry(0.28, 0.3, 6, 14), jacket, { pos: [0, 0.46, 0] });
}

/**
 * Arms with round hands, out to the sides so the silhouette is not just a pill.
 * @param b - builder
 * @param jacket - sleeve colour
 * @param glove - hand colour
 */
export function arms(b: ModelBuilder, jacket: string, glove = '#FFFFFF'): void {
  for (const x of [-0.34, 0.34]) {
    b.add(new THREE.CapsuleGeometry(0.085, 0.18, 4, 8), jacket, { pos: [x, 0.46, 0.05], rot: [0.3, 0, x > 0 ? 0.35 : -0.35] });
    b.add(sphere(0.09, 8, 6), glove, { pos: [x * 1.28, 0.33, 0.12] });
  }
}

/**
 * The bare head with a face.
 * @param b - builder
 */
export function head(b: ModelBuilder): void {
  b.add(sphere(HEAD_R, 18, 14), SKIN_TONE, { pos: [0, HEAD_Y, 0] });
  face(b, HEAD_Y, HEAD_R, false);
}

/**
 * Lerp a colour towards another, to get a darker or lighter shade of a player-chosen colour.
 * @param hex - base colour
 * @param towards - colour to move to (black darkens, white lightens)
 * @param t - 0..1
 * @returns a CSS hex colour
 */
export function mixColor(hex: string, towards: string, t: number): string {
  return `#${new THREE.Color(hex).lerp(new THREE.Color(towards), t).getHexString()}`;
}

/**
 * A readable accent against a chosen colour: gold on dark colours, brown on light ones.
 * @param hex - the colour to contrast with
 * @returns a CSS hex colour
 */
export function contrastColor(hex: string): string {
  const c = new THREE.Color(hex);
  const luma = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  return luma > 0.45 ? '#6B4226' : '#FFD23F';
}

/**
 * A box tilted up around its outer end, pre-transformed so it can then be spun around the y axis
 * with a placement (a tricorn flap, a hat wing). The box starts centred on the origin and ends up
 * `out` away along +z, pitched by `tilt`.
 * @param w - width
 * @param h - height
 * @param d - depth (along the outward direction)
 * @param tilt - pitch in radians; negative lifts the outer edge
 * @param out - distance of its centre from the axis
 * @returns geometry ready for ModelBuilder.add
 */
export function flap(w: number, h: number, d: number, tilt: number, out: number): THREE.BufferGeometry {
  const g = rbox(w, h, d, 0.02);
  g.rotateX(tilt);
  g.translate(0, 0, out);
  return g;
}

/**
 * Cone or cylinder grown from a base point along a bent direction, used for horns and tails.
 * @param rTop - tip radius
 * @param rBottom - base radius
 * @param len - length
 * @param angle - lean from vertical around z, radians
 * @returns geometry with its base on the origin
 */
export function spike(rTop: number, rBottom: number, len: number, angle: number): THREE.BufferGeometry {
  const g = cyl(rTop, rBottom, len, 8);
  g.translate(0, len / 2, 0);
  g.rotateZ(angle);
  return g;
}
