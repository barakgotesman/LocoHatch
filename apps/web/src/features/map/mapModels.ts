import * as THREE from 'three';
import { cyl, decoRandom, dome, rbox, sphere } from '../../rendering/models/build';
import { Baker, bands, stripes } from './bake';
import type { Motion, Paint } from './bake';

/**
 * The map's prop models: Tel Aviv's coast, White City, open-air market and old port town, all
 * modelled from primitives. Every model has its base on y = 0; one world unit is about a small
 * building. The camera looks from the front (+z) and above, so faces, roofs and silhouettes are
 * where the detail goes.
 */

/** A prop split by material: solid paint, plus optional unlit glowing parts. */
export interface PropModel {
  solid: THREE.BufferGeometry;
  glow?: THREE.BufferGeometry;
}

/** Shared palette, from warm Mediterranean light. */
export const C = {
  stucco: '#F6F1E6',
  stuccoCream: '#EFE0C2',
  stuccoShade: '#D8D0C0',
  window: '#3F5E78',
  glass: '#8DB6CC',
  glassDark: '#5F8DA8',
  stone: '#D9B177',
  stoneLight: '#E8C794',
  stoneDark: '#B48D5E',
  navy: '#1D2B4F',
  orange: '#F26B3A',
  red: '#D8392F',
  coral: '#FF8A65',
  blue: '#2C6FB7',
  sea: '#2BB7C4',
  yellow: '#F2B93B',
  palm: '#4E8B4A',
  palmLight: '#69A552',
  trunk: '#9C7A52',
  trunkDark: '#7C5E3C',
  wood: '#B9854F',
  woodDark: '#8A5F38',
  rock: '#A79478',
  rockDark: '#8C7A62',
  roofTile: '#C0603F',
  white: '#FFFFFF',
} as const;

/**
 * Build a prop from a solid and a glow baker.
 * @param fn - fills the bakers
 * @returns the prop model
 */
function model(fn: (s: Baker, g: Baker) => void): PropModel {
  const s = new Baker();
  const g = new Baker();
  fn(s, g);
  return { solid: s.build(), glow: g.empty ? undefined : g.build() };
}

/**
 * A slab with fully rounded left and right ends (the Bauhaus streamline).
 * @param b - baker
 * @param w - total width
 * @param h - height
 * @param d - depth
 * @param color - paint
 * @param y - base height
 */
function pill(b: Baker, w: number, h: number, d: number, color: Paint, y: number): void {
  b.add(new THREE.BoxGeometry(w - d, h, d), color, { pos: [0, y + h / 2, 0] });
  for (const sd of [-1, 1]) {
    // Half cylinders only: the flat half would be hidden inside the box.
    const end = new THREE.CylinderGeometry(d / 2, d / 2, h, 8, 1, false, sd > 0 ? 0 : Math.PI, Math.PI);
    b.add(end, color, { pos: [(sd * (w - d)) / 2, y + h / 2, 0] });
  }
}

/** What sets one fill block apart from the next, beyond its size. */
export interface BlockStyle {
  /** Window ribbon and ground-floor color. */
  glazing?: string;
  /** Stair strip and roof parapet color. */
  trim?: string;
  /** Streamlined ends or a crisp box. */
  round?: boolean;
  /** What is on the roof. */
  roof?: 'heater' | 'pergola' | 'garden';
}

/**
 * White City apartment block: stacked balcony bands, a flat roof and pilotis at street level.
 * @param floors - number of floors
 * @param wall - stucco color
 * @param w - width
 * @param d - depth
 * @param style - plan, colors and roof
 * @returns model
 */
export function bauhaus(floors: number, wall: string, w: number, d: number, style: BlockStyle = {}): PropModel {
  const { glazing = C.window, trim = wall, round = true, roof = 'heater' } = style;
  return model((s) => {
    const windowH = 0.09;
    const bandH = 0.1;
    const slab = (sw: number, h: number, sd: number, color: string, y: number): void => {
      if (round) pill(s, sw, h, sd, color, y);
      else s.add(new THREE.BoxGeometry(sw, h, sd), color, { pos: [0, y + h / 2, 0] });
    };
    for (const x of [-w / 2 + d / 2, 0, w / 2 - d / 2]) s.add(cyl(0.025, 0.025, 0.1, 5), C.stuccoShade, { pos: [x, 0.05, d * 0.3] });
    s.add(new THREE.BoxGeometry(w - d, 0.1, d * 0.6), glazing, { pos: [0, 0.05, -d * 0.1] });
    let y = 0.1;
    for (let i = 0; i < floors; i++) {
      slab(w - 0.06, windowH, d - 0.06, glazing, y);
      y += windowH;
      slab(w, bandH, d, wall, y);
      y += bandH;
    }
    // Stairwell strip breaking the horizontals on the front, left or right of centre.
    const sx = w * (floors % 2 ? 0.18 : -0.18);
    s.add(rbox(0.14, y - 0.02, 0.05, 0.015), trim, { pos: [sx, y / 2 + 0.05, d / 2] });
    for (let i = 0; i < floors; i++) s.add(rbox(0.05, 0.05, 0.02, 0.004), glazing, { pos: [sx, 0.2 + i * (windowH + bandH), d / 2 + 0.03] });
    s.add(new THREE.BoxGeometry(w - d, 0.03, d * 0.85), trim, { pos: [0, y + 0.015, 0] });
    s.add(rbox(0.2, 0.14, 0.18, 0.02), wall, { pos: [-sx, y + 0.08, -d * 0.1] });
    if (roof === 'heater') {
      // Solar water heater: tank over a tilted panel.
      s.add(rbox(0.16, 0.015, 0.14, 0.004), C.navy, { pos: [sx, y + 0.06, 0.04], rot: [0.55, 0, 0] });
      s.add(cyl(0.04, 0.04, 0.17, 8), C.white, { pos: [sx, y + 0.11, -0.06], rot: [0, 0, Math.PI / 2] });
    } else if (roof === 'pergola') {
      for (const x of [-0.13, 0.13]) for (const z of [-0.1, 0.12]) s.add(new THREE.BoxGeometry(0.018, 0.17, 0.018), C.woodDark, { pos: [sx + x, y + 0.11, z] });
      for (let i = 0; i < 5; i++) s.add(new THREE.BoxGeometry(0.3, 0.014, 0.025), C.wood, { pos: [sx, y + 0.2, -0.1 + i * 0.055] });
    } else {
      for (const x of [-0.09, 0.03, 0.13]) s.add(sphere(0.06, 6, 4), x > 0 ? C.palmLight : C.palm, { pos: [sx + x, y + 0.06, 0.05] });
    }
  });
}

/**
 * Slim high-rise of the skyline behind the beach: glass and white floor bands.
 * @param floors - number of floors
 * @param glass - glass tint
 * @param w - footprint side
 * @param round - cylindrical plan
 * @returns model
 */
export function tower(floors: number, glass: string, w: number, round: boolean): PropModel {
  return model((s) => {
    const fh = 0.2;
    const slab = (size: number, h: number): THREE.BufferGeometry => (round ? cyl(size / 2, size / 2, h, 12) : new THREE.BoxGeometry(size, h, size * 0.8));
    s.add(slab(w + 0.14, 0.14), C.stucco, { pos: [0, 0.07, 0] });
    for (let i = 0; i < floors; i++) {
      const y = 0.14 + i * fh;
      s.add(slab(w, fh - 0.04), i % 4 === 2 ? C.glassDark : glass, { pos: [0, y + (fh - 0.04) / 2, 0] });
      s.add(slab(w + 0.035, 0.04), C.stucco, { pos: [0, y + fh - 0.02, 0] });
    }
    const top = 0.14 + floors * fh;
    s.add(slab(w * 0.6, 0.12), C.stuccoShade, { pos: [0, top + 0.06, 0] });
    s.add(cyl(0.012, 0.012, 0.36, 4), C.stucco, { pos: [w * 0.15, top + 0.3, 0] });
  });
}

/**
 * Date palm with a curved ringed trunk, drooping fronds and fruit.
 * @param lean - trunk lean direction (radians around y)
 * @returns model
 */
export function palm(lean: number): PropModel {
  return model((s) => {
    const sway: Motion = { sway: 0.04 };
    let x = 0;
    let y = 0;
    for (let i = 0; i < 6; i++) {
      const tilt = 0.05 + i * 0.045;
      s.add(cyl(0.038, 0.05, 0.19, 5), i % 2 ? C.trunk : C.trunkDark, { pos: [x * Math.cos(lean), y + 0.095, x * Math.sin(lean)], rot: [0, -lean, -tilt] }, { sway: 0.025 });
      x += Math.sin(tilt) * 0.19;
      y += Math.cos(tilt) * 0.185;
    }
    const tx = x * Math.cos(lean);
    const tz = x * Math.sin(lean);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      // Two segments per frond: out and up, then down, so the crown arches.
      const inner = cyl(0.06, 0.02, 0.26, 4);
      inner.scale(1, 1, 0.25);
      inner.translate(0, 0.13, 0);
      inner.rotateZ(-1.15);
      inner.rotateY(a);
      s.add(inner, C.palm, { pos: [tx, y, tz] }, sway);
      const outer = cyl(0.0, 0.06, 0.3, 4);
      outer.scale(1, 1, 0.25);
      outer.translate(0, 0.15, 0);
      outer.rotateZ(-2.15);
      outer.translate(Math.sin(1.15) * 0.26, Math.cos(1.15) * 0.26, 0);
      outer.rotateY(a);
      s.add(outer, k % 2 ? C.palmLight : C.palm, { pos: [tx, y, tz] }, sway);
    }
    for (const [dx, dz] of [[0.04, 0.04], [-0.04, 0.02], [0, -0.04]] as const) s.add(sphere(0.035, 5, 4), C.orange, { pos: [tx + dx, y - 0.02, tz + dz] }, sway);
  });
}

/**
 * Low clipped shrub for planters and verges.
 * @param leaf - color
 * @returns model
 */
export function bush(leaf: string): PropModel {
  return model((s) => {
    const sway: Motion = { sway: 0.03 };
    s.add(sphere(0.14, 7, 5), leaf, { pos: [0, 0.09, 0], scale: [1, 0.8, 1] }, sway);
    s.add(sphere(0.1, 6, 4), leaf, { pos: [0.13, 0.07, 0.04] }, sway);
  });
}

/**
 * Street tree of the boulevards: a broad, flat crown.
 * @param leaf - crown color
 * @returns model
 */
export function streetTree(leaf: string): PropModel {
  return model((s) => {
    const sway: Motion = { sway: 0.025 };
    s.add(cyl(0.04, 0.06, 0.38, 5), C.trunkDark, { pos: [0, 0.19, 0] });
    s.add(sphere(0.27, 8, 6), leaf, { pos: [0, 0.52, 0], scale: [1.1, 0.75, 1] }, sway);
    s.add(sphere(0.18, 7, 5), C.palmLight, { pos: [0.12, 0.62, 0.05], scale: [1, 0.75, 1] }, sway);
  });
}

/**
 * Tall dark cypress of the old town.
 * @returns model
 */
export function cypress(): PropModel {
  return model((s) => {
    s.add(cyl(0.02, 0.03, 0.12, 4), C.trunkDark, { pos: [0, 0.06, 0] });
    s.add(sphere(0.13, 7, 8), '#3E6B45', { pos: [0, 0.48, 0], scale: [1, 3, 1] }, { sway: 0.02 });
  });
}

/**
 * Beach volleyball court: rope lines, a net between two posts and the ball.
 * @returns model
 */
export function volleyball(): PropModel {
  return model((s) => {
    for (const x of [-0.5, 0.5]) s.add(new THREE.BoxGeometry(0.02, 0.012, 1.3), C.blue, { pos: [x, 0.008, 0] });
    for (const z of [-0.65, 0.65]) s.add(new THREE.BoxGeometry(1.02, 0.012, 0.02), C.blue, { pos: [0, 0.008, z] });
    for (const x of [-0.56, 0.56]) s.add(cyl(0.018, 0.018, 0.52, 5), C.navy, { pos: [x, 0.26, 0] });
    for (const y of [0.3, 0.38, 0.46]) s.add(new THREE.BoxGeometry(1.12, 0.012, 0.012), y > 0.4 ? C.white : C.navy, { pos: [0, y, 0] });
    for (let i = -5; i <= 5; i++) s.add(new THREE.BoxGeometry(0.008, 0.17, 0.008), C.navy, { pos: [i * 0.095, 0.38, 0] });
    s.add(sphere(0.06, 8, 6), C.yellow, { pos: [0.18, 0.62, 0.22] });
  });
}

/**
 * Beach cafe: a timber deck with a striped shade, a counter and two tables.
 * @returns model
 */
export function beachCafe(): PropModel {
  return model((s, g) => {
    s.add(rbox(1.1, 0.07, 0.8, 0.01), C.wood, { pos: [0, 0.035, 0] });
    s.add(rbox(0.6, 0.34, 0.28, 0.025), C.stucco, { pos: [-0.2, 0.24, -0.22] });
    s.add(rbox(0.64, 0.035, 0.34, 0.008), C.woodDark, { pos: [-0.2, 0.42, -0.2] });
    for (const x of [-0.52, 0.12]) s.add(cyl(0.012, 0.012, 0.62, 4), C.navy, { pos: [x, 0.38, -0.34] });
    s.add(new THREE.BoxGeometry(0.74, 0.025, 0.38, 8, 1, 1), bands(C.sea, C.stucco, 0.0925, 'x'), { pos: [-0.2, 0.7, -0.26], rot: [0.22, 0, 0] });
    for (let i = 0; i < 5; i++) g.add(sphere(0.018, 5, 4), '#FFE9B0', { pos: [-0.46 + i * 0.13, 0.62, -0.08] });
    for (const [x, z] of [[0.33, -0.12], [0.2, 0.22]] as const) {
      s.add(cyl(0.11, 0.11, 0.02, 10), C.white, { pos: [x, 0.24, z] });
      s.add(cyl(0.012, 0.012, 0.18, 4), C.navy, { pos: [x, 0.15, z] });
      for (const sd of [-1, 1]) s.add(rbox(0.08, 0.1, 0.08, 0.01), C.coral, { pos: [x + sd * 0.17, 0.12, z] });
    }
  });
}

/**
 * Sea-front lamp post with a swan-neck head.
 * @returns model
 */
export function lamp(): PropModel {
  return model((s, g) => {
    s.add(cyl(0.018, 0.028, 0.8, 5), C.navy, { pos: [0, 0.4, 0] });
    s.add(rbox(0.2, 0.025, 0.025, 0.004), C.navy, { pos: [0.08, 0.8, 0] });
    s.add(cyl(0.02, 0.07, 0.05, 8), C.navy, { pos: [0.18, 0.78, 0] });
    g.add(sphere(0.035, 6, 4), '#FFE9B0', { pos: [0.18, 0.75, 0] });
  });
}

/**
 * Promenade bench: slatted wood on dark legs.
 * @returns model
 */
export function bench(): PropModel {
  return model((s) => {
    s.add(rbox(0.42, 0.035, 0.14, 0.008), C.wood, { pos: [0, 0.13, 0] });
    s.add(rbox(0.42, 0.09, 0.03, 0.008), C.wood, { pos: [0, 0.22, -0.065], rot: [-0.2, 0, 0] });
    for (const x of [-0.17, 0.17]) s.add(rbox(0.03, 0.13, 0.13, 0.004), C.navy, { pos: [x, 0.065, 0] });
  });
}

/**
 * City car facing +x.
 * @param color - paint
 * @returns model
 */
export function car(color: string): PropModel {
  return model((s) => {
    s.add(rbox(0.5, 0.13, 0.26, 0.05), color, { pos: [0, 0.11, 0] });
    s.add(rbox(0.28, 0.12, 0.23, 0.045), C.window, { pos: [-0.03, 0.22, 0] });
    s.add(rbox(0.22, 0.03, 0.24, 0.01), color, { pos: [-0.04, 0.29, 0] });
    for (const x of [-0.15, 0.15]) for (const z of [-0.13, 0.13]) s.add(cyl(0.055, 0.055, 0.04, 8), '#2B2B33', { pos: [x, 0.055, z], rot: [Math.PI / 2, 0, 0] });
  });
}

/**
 * Sun lounger of the city beach: orange sling on a white frame, back raised.
 * @returns model
 */
export function lounger(): PropModel {
  return model((s) => {
    s.add(rbox(0.16, 0.035, 0.3, 0.008), C.orange, { pos: [0, 0.075, 0.05] });
    s.add(rbox(0.16, 0.035, 0.2, 0.008), C.orange, { pos: [0, 0.14, -0.17], rot: [0.75, 0, 0] });
    for (const x of [-0.085, 0.085]) {
      s.add(rbox(0.02, 0.02, 0.4, 0.004), C.white, { pos: [x, 0.055, 0.02] });
      s.add(rbox(0.02, 0.06, 0.02, 0.004), C.white, { pos: [x, 0.03, 0.17] });
      s.add(rbox(0.02, 0.06, 0.02, 0.004), C.white, { pos: [x, 0.03, -0.12] });
    }
  });
}

/**
 * The red-and-white striped beach umbrella.
 * @param canopy - stripe color paired with white
 * @returns model
 */
export function umbrella(canopy: string): PropModel {
  return model((s) => {
    s.add(cyl(0.012, 0.012, 0.5, 4), C.woodDark, { pos: [0, 0.25, 0] });
    s.add(cyl(0.02, 0.32, 0.14, 12), stripes(canopy, C.stucco, 12), { pos: [0, 0.52, 0] }, { sway: 0.015 });
    s.add(cyl(0.325, 0.325, 0.035, 12), stripes(canopy, C.stucco, 12), { pos: [0, 0.435, 0] }, { sway: 0.015 });
    s.add(sphere(0.022, 5, 4), canopy, { pos: [0, 0.6, 0] });
  });
}

/** Mural palettes of the lifeguard towers, each a different painted look. */
export const MURALS: readonly (readonly [string, string, string, string])[] = [
  [C.yellow, C.sea, C.red, C.navy],
  [C.sea, C.coral, C.yellow, C.blue],
  [C.coral, C.blue, C.stucco, C.red],
];

/**
 * A painted lifeguard station: a boxy cabin on stilts, mural walls, overhanging roof with a
 * loudspeaker mast and flag, and a white ramp down to the sand. The beach's landmark.
 * @param mural - four paints: base and three shapes
 * @returns model
 */
export function lifeguardTower(mural: readonly [string, string, string, string]): PropModel {
  return model((s) => {
    const [base, a, b, c] = mural;
    for (const x of [-0.27, 0.27]) {
      for (const z of [-0.2, 0.2]) s.add(cyl(0.028, 0.035, 0.46, 5), C.stucco, { pos: [x, 0.23, z] });
      s.add(rbox(0.025, 0.55, 0.025, 0.004), C.stucco, { pos: [x, 0.23, 0], rot: [0.72, 0, 0] });
    }
    s.add(rbox(0.74, 0.05, 0.6, 0.012), C.stucco, { pos: [0, 0.48, 0] });
    s.add(rbox(0.6, 0.42, 0.46, 0.02), base, { pos: [0, 0.72, -0.03] });
    // Mural: a face-like composition of blocks and discs on the front and sides.
    const front = 0.205;
    s.add(rbox(0.19, 0.42, 0.015, 0.004), a, { pos: [-0.2, 0.72, front] });
    s.add(new THREE.CircleGeometry(0.13, 14), b, { pos: [0.07, 0.76, front + 0.005] });
    s.add(new THREE.CircleGeometry(0.05, 10), c, { pos: [0.1, 0.78, front + 0.012] });
    s.add(rbox(0.22, 0.07, 0.012, 0.003), c, { pos: [0.16, 0.57, front], rot: [0, 0, 0.35] });
    s.add(rbox(0.09, 0.16, 0.012, 0.003), a, { pos: [0.26, 0.82, front], rot: [0, 0, -0.5] });
    for (const sd of [-1, 1]) {
      s.add(rbox(0.015, 0.2, 0.44, 0.004), sd > 0 ? c : a, { pos: [sd * 0.3, 0.62, -0.03] });
      s.add(rbox(0.018, 0.11, 0.18, 0.004), C.window, { pos: [sd * 0.3, 0.82, -0.03] });
    }
    // Roof, mast and flag.
    s.add(rbox(0.68, 0.04, 0.54, 0.012), C.stucco, { pos: [0, 0.95, -0.02] });
    s.add(cyl(0.1, 0.44, 0.12, 4), C.sea, { pos: [0, 1.03, -0.02], rot: [0, Math.PI / 4, 0], scale: [1, 1, 0.8] });
    s.add(cyl(0.01, 0.01, 0.4, 4), C.stucco, { pos: [0.18, 1.28, 0] });
    s.add(rbox(0.18, 0.11, 0.012, 0.003), C.red, { pos: [0.28, 1.42, 0] }, { sway: 0.07 });
    // Ramp with rails, running down toward the viewer.
    s.add(rbox(0.22, 0.03, 0.66, 0.006), C.stucco, { pos: [-0.16, 0.24, 0.55], rot: [0.74, 0, 0] });
    for (const x of [-0.27, -0.05]) s.add(rbox(0.015, 0.02, 0.68, 0.003), C.stuccoShade, { pos: [x, 0.36, 0.55], rot: [0.74, 0, 0] });
  });
}

/**
 * Surfboard stuck upright in the sand.
 * @param color - board color
 * @returns model
 */
export function surfboard(color: string): PropModel {
  return model((s) => {
    s.add(sphere(0.2, 8, 6), color, { pos: [0, 0.18, 0], scale: [0.3, 1, 0.1], rot: [0, 0, 0.12] });
    s.add(rbox(0.02, 0.3, 0.02, 0.004), C.stucco, { pos: [-0.002, 0.19, 0.02], rot: [0, 0, 0.12] });
  });
}

/**
 * Beach towel.
 * @param color - stripe color
 * @returns model
 */
export function towel(color: string): PropModel {
  return model((s) => {
    s.add(new THREE.BoxGeometry(0.2, 0.012, 0.36, 1, 1, 4), bands(color, C.stucco, 0.09, 'z'), { pos: [0, 0.008, 0] });
  });
}

/**
 * Beach-bat players' ball and two wooden paddles lying crossed on the sand.
 * @returns model
 */
export function paddles(): PropModel {
  return model((s) => {
    for (const sd of [-1, 1]) {
      s.add(cyl(0.085, 0.085, 0.015, 10), C.wood, { pos: [sd * 0.08, 0.012, -0.04], scale: [1, 1, 1.15] });
      s.add(rbox(0.035, 0.015, 0.13, 0.003), C.woodDark, { pos: [sd * 0.05, 0.012, 0.08], rot: [0, sd * -0.45, 0] });
    }
    s.add(sphere(0.035, 6, 5), '#222228', { pos: [0, 0.035, 0.02] });
  });
}

/**
 * A run of breakwater boulders along z.
 * @param seed - shape seed
 * @param n - number of boulders
 * @returns model, centred on the origin
 */
export function breakwater(seed: number, n: number): PropModel {
  return model((s) => {
    const rnd = decoRandom(seed);
    for (let i = 0; i < n; i++) {
      const z = (i - n / 2) * 0.19;
      s.add(new THREE.DodecahedronGeometry(0.11 + rnd() * 0.07, 0), rnd() > 0.5 ? C.rock : C.rockDark, {
        pos: [(rnd() - 0.5) * 0.12, 0.03 + rnd() * 0.04, z],
        rot: [rnd() * 3, rnd() * 3, 0],
        scale: [1, 0.75, 1],
      });
    }
    // White surf where the swell hits, on the open side.
    s.add(new THREE.BoxGeometry(0.07, 0.01, n * 0.19), C.white, { pos: [-0.2, 0.01, -0.1] }, { bob: 0.008 });
  });
}

/**
 * Sailing dinghy that bobs on the water.
 * @param hull - hull color
 * @returns model
 */
export function sailboat(hull: string): PropModel {
  return model((s) => {
    const bob: Motion = { bob: 0.02 };
    const h = cyl(0.13, 0.07, 0.6, 6);
    h.rotateZ(Math.PI / 2);
    h.scale(1, 0.75, 1);
    s.add(h, hull, { pos: [0, 0.05, 0] }, bob);
    s.add(rbox(0.5, 0.025, 0.19, 0.008), C.wood, { pos: [0, 0.13, 0] }, bob);
    s.add(cyl(0.01, 0.01, 0.6, 4), C.woodDark, { pos: [0, 0.42, 0] }, bob);
    for (const flip of [1, -1]) {
      const sail = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0.02, 0.2, 0),
        new THREE.Vector3(flip > 0 ? 0.3 : 0.02, flip > 0 ? 0.2 : 0.7, 0),
        new THREE.Vector3(flip > 0 ? 0.02 : 0.3, flip > 0 ? 0.7 : 0.2, 0),
      ]);
      sail.computeVertexNormals();
      s.add(sail, C.stucco, {}, bob);
    }
  });
}

/**
 * Wooden harbour fishing boat with a little wheelhouse.
 * @param hull - hull color
 * @returns model, bow toward +x
 */
export function fishingBoat(hull: string): PropModel {
  return model((s) => {
    const bob: Motion = { bob: 0.015 };
    s.add(rbox(0.48, 0.12, 0.24, 0.05), hull, { pos: [-0.05, 0.05, 0] }, bob);
    const bow = cyl(0, 0.12, 0.18, 4);
    bow.rotateZ(-Math.PI / 2);
    bow.scale(1, 0.55, 1);
    s.add(bow, hull, { pos: [0.27, 0.05, 0] }, bob);
    s.add(rbox(0.5, 0.025, 0.26, 0.008), C.stucco, { pos: [-0.05, 0.12, 0] }, bob);
    s.add(rbox(0.14, 0.13, 0.15, 0.02), C.stucco, { pos: [-0.14, 0.19, 0] }, bob);
    s.add(rbox(0.16, 0.025, 0.17, 0.006), C.blue, { pos: [-0.14, 0.27, 0] }, bob);
    s.add(cyl(0.008, 0.008, 0.34, 4), C.woodDark, { pos: [0.1, 0.3, 0] }, bob);
  });
}

/**
 * A heap of produce: rows of little round fruit stacked into a low pyramid.
 * @param b - baker
 * @param color - fruit color
 * @param x - centre x
 * @param y - base
 * @param z - centre z
 */
function heap(b: Baker, color: string, x: number, y: number, z: number): void {
  for (const [dx, dz] of [[-0.045, -0.045], [0.045, -0.045], [-0.045, 0.045], [0.045, 0.045]] as const) b.add(sphere(0.047, 5, 4), color, { pos: [x + dx, y + 0.04, z + dz] });
  b.add(sphere(0.047, 5, 4), color, { pos: [x, y + 0.1, z] });
}

/**
 * Market stall: wooden counter tilted toward the lane with crates of produce, under a striped
 * fabric awning on poles.
 * @param awning - awning stripe color
 * @param produce - three fruit colors
 * @returns model
 */
export function stall(awning: string, produce: readonly [string, string, string]): PropModel {
  return model((s) => {
    s.add(rbox(0.72, 0.2, 0.34, 0.015), C.woodDark, { pos: [0, 0.1, 0.04] });
    s.add(rbox(0.74, 0.04, 0.4, 0.008), C.wood, { pos: [0, 0.22, 0.06], rot: [0.14, 0, 0] });
    produce.forEach((col, i) => heap(s, col, -0.24 + i * 0.24, 0.22, 0.14));
    for (const x of [-0.35, 0.35]) s.add(cyl(0.016, 0.016, 0.64, 4), C.navy, { pos: [x, 0.32, -0.14] });
    // Awning stays behind the produce so the heaps are visible from above.
    s.add(new THREE.BoxGeometry(0.82, 0.025, 0.32, 8, 1, 1), bands(awning, C.stucco, 0.1025, 'x'), { pos: [0, 0.66, -0.14], rot: [0.3, 0, 0] });
    s.add(new THREE.BoxGeometry(0.82, 0.07, 0.012, 8, 1, 1), bands(awning, C.stucco, 0.1025, 'x'), { pos: [0, 0.57, 0.015] }, { sway: 0.01 });
  });
}

/**
 * Sacks of spice heaped into cones.
 * @returns model
 */
export function spices(): PropModel {
  return model((s) => {
    const sacks: [number, number, string][] = [[-0.14, 0, C.red], [0.03, 0.08, C.yellow], [0.14, -0.08, '#8A9A3C'], [-0.04, -0.13, C.orange]];
    for (const [x, z, col] of sacks) {
      s.add(cyl(0.085, 0.07, 0.11, 9), '#CBB08A', { pos: [x, 0.055, z] });
      s.add(cyl(0, 0.078, 0.11, 9), col, { pos: [x, 0.165, z] });
    }
  });
}

/**
 * Wooden fruit crates, stacked.
 * @param color - fruit color in the top crate
 * @returns model
 */
export function crates(color: string): PropModel {
  return model((s) => {
    s.add(rbox(0.22, 0.14, 0.2, 0.015), C.wood, { pos: [0, 0.07, 0] });
    s.add(rbox(0.22, 0.14, 0.2, 0.015), C.woodDark, { pos: [0.24, 0.07, 0.03] });
    s.add(rbox(0.22, 0.14, 0.2, 0.015), C.wood, { pos: [0.1, 0.21, 0.01], rot: [0, 0.3, 0] });
    heap(s, color, 0.1, 0.27, 0.01);
  });
}

/**
 * Café table with a parasol-less top and two chairs.
 * @returns model
 */
export function cafeTable(): PropModel {
  return model((s) => {
    s.add(cyl(0.13, 0.13, 0.02, 10), C.stucco, { pos: [0, 0.2, 0] });
    s.add(cyl(0.015, 0.05, 0.2, 5), C.navy, { pos: [0, 0.1, 0] });
    for (const sd of [-1, 1]) {
      s.add(rbox(0.11, 0.02, 0.11, 0.004), C.blue, { pos: [sd * 0.22, 0.11, 0] });
      s.add(rbox(0.02, 0.12, 0.11, 0.004), C.blue, { pos: [sd * 0.275, 0.17, 0] });
      s.add(cyl(0.012, 0.012, 0.11, 4), C.navy, { pos: [sd * 0.22, 0.055, 0] });
    }
  });
}

/**
 * Arched opening (window or door) on a wall facing +z.
 * @param b - baker
 * @param x - centre x
 * @param y - sill height
 * @param z - wall plane
 * @param w - width
 * @param h - height to the spring of the arch
 */
function arch(b: Baker, x: number, y: number, z: number, w: number, h: number): void {
  b.add(new THREE.PlaneGeometry(w, h), C.window, { pos: [x, y + h / 2, z] });
  b.add(new THREE.CircleGeometry(w / 2, 8, 0, Math.PI), C.window, { pos: [x, y + h, z] });
}

/**
 * Old-town house of honey limestone: arched windows, flat or domed or tiled roof.
 * @param stone - wall color
 * @param w - width
 * @param h - height
 * @param roof - roof style
 * @returns model
 */
export function stoneHouse(stone: string, w: number, h: number, roof: 'flat' | 'dome' | 'tile'): PropModel {
  return model((s) => {
    const d = 0.46;
    s.add(rbox(w, h, d, 0.02), stone, { pos: [0, h / 2, 0] });
    arch(s, -w * 0.22, 0, d / 2 + 0.003, 0.12, 0.13);
    arch(s, w * 0.2, h * 0.45, d / 2 + 0.003, 0.09, 0.09);
    arch(s, -w * 0.18, h * 0.55, d / 2 + 0.003, 0.09, 0.08);
    if (roof === 'tile') {
      s.add(cyl(0.02, w * 0.75, 0.2, 4), C.roofTile, { pos: [0, h + 0.1, 0], rot: [0, Math.PI / 4, 0], scale: [1, 1, (d + 0.08) / w] });
      return;
    }
    s.add(rbox(w + 0.05, 0.05, d + 0.05, 0.012), C.stoneLight, { pos: [0, h + 0.02, 0] });
    if (roof === 'dome') s.add(dome(0.16, 10), C.stucco, { pos: [w * 0.12, h + 0.04, 0] });
    else s.add(rbox(0.16, 0.1, 0.16, 0.012), C.stoneDark, { pos: [-w * 0.2, h + 0.09, -0.05] });
  });
}

/**
 * The old port's clock tower: square limestone tiers with arched openings, a clock face on the
 * front, a small balcony and a dark spire.
 * @returns model, about 3 units tall
 */
export function clockTower(): PropModel {
  return model((s) => {
    s.add(rbox(1.0, 0.16, 1.0, 0.03), C.stoneDark, { pos: [0, 0.08, 0] });
    const tiers: [number, number][] = [[0.66, 0.72], [0.58, 0.62], [0.5, 0.56]];
    let y = 0.16;
    for (const [w, h] of tiers) {
      s.add(rbox(w, h, w, 0.015), C.stone, { pos: [0, y + h / 2, 0] });
      arch(s, 0, y + 0.1, w / 2 + 0.004, w * 0.28, h * 0.4);
      // Lighter corner stones and a cornice between tiers.
      for (const x of [-1, 1]) s.add(rbox(0.07, h, 0.07, 0.008), C.stoneLight, { pos: [(x * (w - 0.05)) / 2, y + h / 2, (w - 0.05) / 2] });
      y += h;
      s.add(rbox(w + 0.1, 0.07, w + 0.1, 0.015), C.stoneLight, { pos: [0, y + 0.02, 0] });
      y += 0.05;
    }
    // Clock stage.
    s.add(rbox(0.44, 0.44, 0.44, 0.02), C.stoneLight, { pos: [0, y + 0.22, 0] });
    s.add(new THREE.CircleGeometry(0.17, 20), C.navy, { pos: [0, y + 0.22, 0.224] });
    s.add(new THREE.CircleGeometry(0.14, 20), C.white, { pos: [0, y + 0.22, 0.227] });
    s.add(rbox(0.018, 0.1, 0.004, 0.001), C.navy, { pos: [0, y + 0.265, 0.231] });
    s.add(rbox(0.07, 0.018, 0.004, 0.001), C.navy, { pos: [0.03, y + 0.22, 0.231] });
    y += 0.44;
    s.add(rbox(0.54, 0.07, 0.54, 0.012), C.stone, { pos: [0, y + 0.03, 0] });
    y += 0.06;
    s.add(cyl(0, 0.32, 0.5, 4), C.navy, { pos: [0, y + 0.25, 0], rot: [0, Math.PI / 4, 0] });
    s.add(cyl(0.01, 0.01, 0.2, 4), C.yellow, { pos: [0, y + 0.55, 0] });
    s.add(sphere(0.035, 6, 5), C.yellow, { pos: [0, y + 0.66, 0] });
  });
}

/**
 * Entrance gate over the road: two posts and a lintel, carrying a modelled emblem of the stretch
 * of coast ahead (an umbrella, a heap of market fruit or a clock), so the stop reads by shape.
 * @param kind - emblem
 * @param half - half the gate's width
 * @param accent - paint of the lintel
 * @returns model, spanning x
 */
export function gate(kind: 'beach' | 'market' | 'port', half: number, accent: string): PropModel {
  return model((s) => {
    for (const sd of [-1, 1]) {
      s.add(rbox(0.11, 0.95, 0.11, 0.025), C.stucco, { pos: [sd * half, 0.475, 0] });
      s.add(sphere(0.075, 8, 6), accent, { pos: [sd * half, 1.02, 0] });
    }
    s.add(rbox(half * 2, 0.11, 0.09, 0.02), accent, { pos: [0, 0.9, 0] });
    if (kind === 'beach') {
      // Big tilted umbrella with a wave under it.
      const lean = 0.55;
      s.add(cyl(0.025, 0.42, 0.17, 12), stripes(C.red, C.stucco, 12), { pos: [0, 1.24, 0.05], rot: [lean, 0, 0] });
      s.add(sphere(0.04, 6, 4), C.red, { pos: [0, 1.33, 0.1] });
      s.add(cyl(0.018, 0.018, 0.34, 4), C.woodDark, { pos: [0, 1.06, -0.04], rot: [lean, 0, 0] });
      for (let i = -2; i <= 2; i++) s.add(sphere(0.06, 6, 4), C.sea, { pos: [i * 0.11, 0.9 + (i % 2) * 0.025, 0.07] });
    } else if (kind === 'market') {
      s.add(cyl(0.3, 0.22, 0.14, 10), C.wood, { pos: [0, 1.04, 0] });
      const fruit: [number, number, number, string][] = [[-0.16, 1.17, 0.05, C.orange], [0, 1.18, 0.1, C.red], [0.16, 1.17, 0.05, C.yellow], [-0.08, 1.27, 0, C.red], [0.08, 1.27, 0, C.orange], [0, 1.36, -0.02, C.yellow]];
      for (const [x, y, z, col] of fruit) s.add(sphere(0.09, 8, 6), col, { pos: [x, y, z] });
      s.add(rbox(0.05, 0.11, 0.02, 0.004), C.palm, { pos: [0, 1.47, -0.02], rot: [0, 0, 0.5] });
    } else {
      s.add(cyl(0.3, 0.3, 0.09, 20), C.stone, { pos: [0, 1.22, 0], rot: [Math.PI / 2 - 0.5, 0, 0] });
      s.add(new THREE.CircleGeometry(0.23, 20), C.white, { pos: [0, 1.245, 0.045], rot: [-0.5, 0, 0] });
      s.add(rbox(0.03, 0.17, 0.008, 0.002), C.navy, { pos: [0, 1.31, 0.02], rot: [-0.5, 0, 0] });
      s.add(rbox(0.13, 0.03, 0.008, 0.002), C.navy, { pos: [0.055, 1.248, 0.06], rot: [-0.5, 0, 0] });
      s.add(cyl(0, 0.13, 0.18, 4), C.navy, { pos: [0, 1.57, -0.15] });
    }
  });
}
