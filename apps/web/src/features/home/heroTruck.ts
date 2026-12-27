import type { BufferGeometry } from 'three';
import { ModelBuilder, cyl, flag, rbox, sphere } from '../../rendering/models/build';

/**
 * The title-screen food truck: a bigger, more detailed cousin of the little map truck. One merged,
 * vertex-coloured geometry (one draw call). The front is +z, the serving hatches face +x and -x,
 * and the wheels touch y = 0. About 3.1 long, 1.7 wide and 2.2 tall.
 */

const CORAL = '#F26B3A';
const CREAM = '#F6F1E6';
const NAVY = '#1D2B4F';
const GOLD = '#F4B23E';
const TURQUOISE = '#2BB7C4';
const WARM_LIGHT = '#FDE08A';
/** Bunting colours along the roof edge, cycled. */
const BUNTING = [CORAL, TURQUOISE, GOLD, CREAM];

/**
 * Build the truck.
 * @returns merged geometry with vertex colours
 */
export function buildHeroTruck(): BufferGeometry {
  const b = new ModelBuilder();
  // Chassis, box body with a gold stripe, cream roof, and the cab at the front.
  b.add(rbox(1.66, 0.2, 3.1, 0.06), NAVY, { pos: [0, 0.52, 0] });
  // The box body is a hollow shell (floor, ceiling, back and front walls, and side walls with a
  // hatch opening cut into them) so the chef can stand inside and be seen through the hatch.
  b.add(rbox(1.64, 0.08, 2.1, 0.02), CREAM, { pos: [0, 0.66, -0.55] });
  b.add(rbox(1.64, 0.08, 2.1, 0.02), CORAL, { pos: [0, 1.79, -0.55] });
  b.add(rbox(1.64, 1.2, 0.08, 0.03), CORAL, { pos: [0, 1.22, -1.57] });
  b.add(rbox(1.64, 1.2, 0.08, 0.03), CORAL, { pos: [0, 1.22, 0.46] });
  b.add(rbox(1.5, 1.0, 0.02, 0.01), WARM_LIGHT, { pos: [0, 1.2, -1.5] });
  for (const side of [-1, 1]) {
    // Side wall around the opening (z -1.15..0.15, y 1.0..1.6): below, above, and the two posts.
    b.add(rbox(0.07, 0.4, 2.1, 0.02), CORAL, { pos: [side * 0.785, 0.82, -0.55] });
    b.add(rbox(0.07, 0.22, 2.1, 0.02), CORAL, { pos: [side * 0.785, 1.71, -0.55] });
    b.add(rbox(0.07, 1.2, 0.45, 0.02), CORAL, { pos: [side * 0.785, 1.22, -1.375] });
    b.add(rbox(0.07, 1.2, 0.31, 0.02), CORAL, { pos: [side * 0.785, 1.22, 0.305] });
  }
  b.add(rbox(1.68, 0.16, 2.14, 0.04), GOLD, { pos: [0, 0.78, -0.55] });
  b.add(rbox(1.72, 0.1, 2.2, 0.04), CREAM, { pos: [0, 1.86, -0.55] });
  b.add(rbox(1.56, 0.9, 1.0, 0.2), CORAL, { pos: [0, 0.98, 1.0] });
  b.add(rbox(1.6, 0.08, 1.0, 0.03), CREAM, { pos: [0, 1.45, 1.0] });
  // Windshield frame (the glass itself is in buildHeroTruckGlass, a separate transparent mesh).
  b.add(rbox(1.42, 0.52, 0.05, 0.03), NAVY, { pos: [0, 1.12, 1.485], rot: [-0.2, 0, 0] });
  b.add(rbox(1.64, 0.2, 0.18, 0.06), CREAM, { pos: [0, 0.5, 1.56] });
  // Roof: a vent and a little sign board over the cab.
  b.add(rbox(0.5, 0.16, 0.5, 0.05), '#C9C4B8', { pos: [-0.3, 1.99, -1.0] });
  b.add(rbox(1.1, 0.36, 0.08, 0.03), NAVY, { pos: [0, 2.14, 0.3] });
  b.add(rbox(0.9, 0.2, 0.09, 0.02), CORAL, { pos: [0, 2.14, 0.3] });
  for (const side of [-1, 1]) {
    // Headlight, cab window, wheels with hubs.
    b.add(sphere(0.11), GOLD, { pos: [side * 0.5, 0.72, 1.52], scale: [1, 1, 0.6] });
    b.add(rbox(0.05, 0.5, 0.7, 0.03), NAVY, { pos: [side * 0.785, 1.12, 1.0] });
    for (const z of [-0.9, 1.05]) {
      b.add(cyl(0.36, 0.36, 0.26, 18), NAVY, { pos: [side * 0.8, 0.36, z], rot: [0, 0, Math.PI / 2] });
      b.add(cyl(0.17, 0.17, 0.28, 12), CREAM, { pos: [side * 0.8, 0.36, z], rot: [0, 0, Math.PI / 2] });
    }
    // Serving hatch: dark frame, warm lit opening, a counter ledge.
    // Trim bars around the opening (z -1.15..0.15, y 1.0..1.6).
    b.add(rbox(0.09, 0.05, 1.34, 0.015), NAVY, { pos: [side * 0.8, 0.99, -0.5] });
    b.add(rbox(0.09, 0.05, 1.34, 0.015), NAVY, { pos: [side * 0.8, 1.61, -0.5] });
    b.add(rbox(0.09, 0.6, 0.05, 0.015), NAVY, { pos: [side * 0.8, 1.3, -1.16] });
    b.add(rbox(0.09, 0.6, 0.05, 0.015), NAVY, { pos: [side * 0.8, 1.3, 0.16] });
    b.add(rbox(0.34, 0.07, 1.34, 0.02), CREAM, { pos: [side * 0.98, 0.95, -0.5] });
    // Striped awning sloping down and out, with a bulb at the lower edge of each stripe.
    for (let i = 0; i < 6; i++) {
      const z = -1.1 + i * 0.2;
      b.add(rbox(0.55, 0.05, 0.2, 0.015), i % 2 === 0 ? TURQUOISE : CREAM, { pos: [side * 1.12, 1.62, z], rot: [0, 0, -side * 0.4] });
      b.add(sphere(0.04, 6, 5), WARM_LIGHT, { pos: [side * 1.36, 1.49, z] });
    }
  }
  // Front: grille, bumper, plate and the dark wheel arches, then the rear lamps and bumper.
  b.add(rbox(0.9, 0.2, 0.05, 0.02), NAVY, { pos: [0, 0.74, 1.54] });
  for (let i = 0; i < 4; i++) b.add(rbox(0.8, 0.02, 0.03, 0.008), CREAM, { pos: [0, 0.68 + i * 0.045, 1.575] });
  b.add(rbox(1.78, 0.1, 0.16, 0.05), '#C9C4B8', { pos: [0, 0.47, 1.62] });
  b.add(rbox(0.34, 0.1, 0.02, 0.01), CREAM, { pos: [0, 0.47, 1.71] });
  b.add(rbox(1.78, 0.12, 0.14, 0.05), '#C9C4B8', { pos: [0, 0.48, -1.62] });
  // Roof rack of three small pennant poles and a rooftop vent grille.
  for (let i = 0; i < 4; i++) b.add(rbox(0.5, 0.02, 0.03, 0.008), NAVY, { pos: [-0.3, 2.075, -1.14 + i * 0.1] });
  // Small signage: a menu board beside each hatch, with coloured price bars (no lettering).
  for (const side of [-1, 1]) {
    b.add(rbox(0.05, 0.62, 0.34, 0.02), NAVY, { pos: [side * 0.84, 1.34, 0.28] });
    for (let i = 0; i < 4; i++) b.add(rbox(0.06, 0.04, 0.22 - (i % 2) * 0.06, 0.01), i % 2 ? GOLD : CREAM, { pos: [side * 0.865, 1.5 - i * 0.12, 0.28] });
    // Side mirror, door handle, wheel arch and a coral side stripe below the gold one.
    b.add(rbox(0.1, 0.18, 0.04, 0.015), NAVY, { pos: [side * 0.98, 1.2, 1.3] });
    b.add(rbox(0.05, 0.04, 0.16, 0.015), CREAM, { pos: [side * 0.82, 0.98, 1.2] });
    for (const z of [-0.9, 1.05]) {
      b.add(cyl(0.43, 0.43, 0.08, 18), '#141E3A', { pos: [side * 0.74, 0.38, z], rot: [0, 0, Math.PI / 2] });
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        b.add(rbox(0.03, 0.2, 0.03, 0.01), '#9AA3B2', { pos: [side * 0.945, 0.36 + Math.cos(a) * 0.09, z + Math.sin(a) * 0.09], rot: [a, 0, 0] });
      }
      b.add(sphere(0.045, 8, 6), GOLD, { pos: [side * 0.95, 0.36, z], scale: [0.5, 1, 1] });
    }
    // Tail lamp and headlight trim ring.
    b.add(rbox(0.16, 0.2, 0.04, 0.02), '#D8452F', { pos: [side * 0.66, 0.9, -1.61] });
    b.add(cyl(0.14, 0.14, 0.03, 14), CREAM, { pos: [side * 0.5, 0.72, 1.52], rot: [Math.PI / 2, 0, 0] });
    // Props on the counter ledge: a plant pot and a pair of cups.
    b.add(cyl(0.07, 0.05, 0.1, 8), '#B4783C', { pos: [side * 0.98, 1.035, -0.95] });
    b.add(sphere(0.09, 8, 6), '#4A9A3A', { pos: [side * 0.98, 1.13, -0.95] });
    b.add(cyl(0.04, 0.03, 0.08, 8), CREAM, { pos: [side * 0.98, 1.0, -0.3] });
    b.add(cyl(0.04, 0.03, 0.08, 8), CORAL, { pos: [side * 0.98, 1.0, -0.2] });
    // Scalloped awning valance: little half-discs hanging off the lower edge.
    for (let i = 0; i < 6; i++) b.add(cyl(0.1, 0.1, 0.03, 10), i % 2 === 0 ? TURQUOISE : CREAM, { pos: [side * 1.37, 1.455, -1.1 + i * 0.2], rot: [0, 0, Math.PI / 2 - side * 0.4], scale: [1, 1, 0.6] });
  }
  // Roof beacon lamps and a chimney-style exhaust.
  b.add(sphere(0.07, 8, 6), WARM_LIGHT, { pos: [-0.6, 2.0, 0.3] });
  b.add(sphere(0.07, 8, 6), WARM_LIGHT, { pos: [0.6, 2.0, 0.3] });
  b.add(cyl(0.05, 0.05, 0.3, 8), '#C9C4B8', { pos: [0.55, 2.02, -1.3] });
  // Sign: a small gold burger-bun dome and a coral plate on the roof board.
  b.add(sphere(0.12, 10, 6), GOLD, { pos: [0, 2.33, 0.3], scale: [1.4, 0.7, 0.5] });
  b.add(rbox(0.34, 0.04, 0.08, 0.015), CREAM, { pos: [0, 2.28, 0.3] });
  // Bunting along the +x roof edge.
  for (let i = 0; i < 7; i++) {
    b.add(flag(0.26, 0.3), BUNTING[i % BUNTING.length]!, { pos: [0.88, 1.9, -1.45 + i * 0.3], rot: [0, Math.PI / 2, 0] });
  }
  return b.build();
}

/**
 * The truck's glass: windshield, cab side windows and a pane over each serving hatch, as one
 * geometry for a single semi-transparent material (one extra draw call). Each pane sits a hair
 * proud of its frame so nothing is coplanar.
 * @returns merged geometry with white vertex colours
 */
export function buildHeroTruckGlass(): BufferGeometry {
  const b = new ModelBuilder();
  b.add(rbox(1.3, 0.4, 0.03, 0.02), '#FFFFFF', { pos: [0, 1.12, 1.515], rot: [-0.2, 0, 0] });
  for (const side of [-1, 1]) {
    b.add(rbox(0.03, 0.4, 0.6, 0.02), '#FFFFFF', { pos: [side * 0.81, 1.12, 1.0] });
    b.add(rbox(0.02, 0.58, 1.28, 0.01), '#FFFFFF', { pos: [side * 0.83, 1.3, -0.5] });
  }
  return b.build();
}
