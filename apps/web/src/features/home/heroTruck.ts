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
const GLASS = '#CDEFF2';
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
  b.add(rbox(1.64, 1.2, 2.1, 0.16), CORAL, { pos: [0, 1.22, -0.55] });
  b.add(rbox(1.68, 0.16, 2.14, 0.04), GOLD, { pos: [0, 0.78, -0.55] });
  b.add(rbox(1.72, 0.1, 2.2, 0.04), CREAM, { pos: [0, 1.86, -0.55] });
  b.add(rbox(1.56, 0.9, 1.0, 0.2), CORAL, { pos: [0, 0.98, 1.0] });
  b.add(rbox(1.6, 0.08, 1.0, 0.03), CREAM, { pos: [0, 1.45, 1.0] });
  b.add(rbox(1.3, 0.42, 0.06, 0.03), GLASS, { pos: [0, 1.12, 1.5], rot: [-0.2, 0, 0] });
  b.add(rbox(1.64, 0.2, 0.18, 0.06), CREAM, { pos: [0, 0.5, 1.56] });
  // Roof: a vent and a little sign board over the cab.
  b.add(rbox(0.5, 0.16, 0.5, 0.05), '#C9C4B8', { pos: [-0.3, 1.99, -1.0] });
  b.add(rbox(1.1, 0.36, 0.08, 0.03), NAVY, { pos: [0, 2.14, 0.3] });
  b.add(rbox(0.9, 0.2, 0.09, 0.02), CORAL, { pos: [0, 2.14, 0.3] });
  for (const side of [-1, 1]) {
    // Headlight, cab window, wheels with hubs.
    b.add(sphere(0.11), GOLD, { pos: [side * 0.5, 0.72, 1.52], scale: [1, 1, 0.6] });
    b.add(rbox(0.06, 0.4, 0.6, 0.03), GLASS, { pos: [side * 0.79, 1.12, 1.0] });
    for (const z of [-0.9, 1.05]) {
      b.add(cyl(0.36, 0.36, 0.26, 18), NAVY, { pos: [side * 0.8, 0.36, z], rot: [0, 0, Math.PI / 2] });
      b.add(cyl(0.17, 0.17, 0.28, 12), CREAM, { pos: [side * 0.8, 0.36, z], rot: [0, 0, Math.PI / 2] });
    }
    // Serving hatch: dark frame, warm lit opening, a counter ledge.
    b.add(rbox(0.05, 0.7, 1.3, 0.02), NAVY, { pos: [side * 0.82, 1.3, -0.5] });
    b.add(rbox(0.06, 0.6, 1.2, 0.02), WARM_LIGHT, { pos: [side * 0.845, 1.3, -0.5] });
    b.add(rbox(0.34, 0.07, 1.34, 0.02), CREAM, { pos: [side * 0.98, 0.95, -0.5] });
    // Striped awning sloping down and out, with a bulb at the lower edge of each stripe.
    for (let i = 0; i < 6; i++) {
      const z = -1.1 + i * 0.2;
      b.add(rbox(0.55, 0.05, 0.2, 0.015), i % 2 === 0 ? TURQUOISE : CREAM, { pos: [side * 1.12, 1.62, z], rot: [0, 0, -side * 0.4] });
      b.add(sphere(0.04, 6, 5), WARM_LIGHT, { pos: [side * 1.36, 1.49, z] });
    }
  }
  // Bunting along the +x roof edge.
  for (let i = 0; i < 7; i++) {
    b.add(flag(0.26, 0.3), BUNTING[i % BUNTING.length]!, { pos: [0.88, 1.9, -1.45 + i * 0.3], rot: [0, Math.PI / 2, 0] });
  }
  return b.build();
}
