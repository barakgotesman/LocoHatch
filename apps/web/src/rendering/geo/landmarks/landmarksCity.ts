import * as THREE from 'three';
import { cyl, dome, sphere, ModelBuilder, MOTION, bands, stripes } from '../../models/build';
import type { Paint } from '../../models/build';
import { groundBox } from '../primitives';

/**
 * One-of-a-kind Tel Aviv landmarks of the road-trip map, so the city does not read as the same
 * few blocks repeated. Same conventions as the other map models: merged vertex-colour geometry,
 * base on y = 0, front toward +z, one world unit is about a small building. Because every model
 * is baked into its region's mesh, none of them adds a draw call.
 */

/** A landmark split by material: solid paint, plus optional unlit glowing parts. */
export interface LandmarkModel {
  solid: THREE.BufferGeometry;
  glow?: THREE.BufferGeometry;
}

/** Landmark palette: the map's warm Mediterranean colours plus soft pastel trims. */
const P = {
  stucco: '#F6F1E6',
  cream: '#EFE0C2',
  shade: '#D8D0C0',
  window: '#3F5E78',
  glass: '#8DB6CC',
  glassDark: '#5F8DA8',
  steel: '#C9D3DA',
  mint: '#8FC7B4',
  powder: '#7FAAD6',
  blush: '#EE9C86',
  butter: '#F2C75C',
  stone: '#D9B177',
  stoneLight: '#E8C794',
  stoneDark: '#B48D5E',
  shadow: '#6B5138',
  ochre: '#D79A62',
  navy: '#1D2B4F',
  red: '#D8392F',
  orange: '#F26B3A',
  yellow: '#F2B93B',
  green: '#4E8B4A',
  leaf: '#7FA83A',
  bloom: '#C9477F',
  sea: '#2BB7C4',
  water: '#BDE8EE',
  wood: '#B9854F',
  woodDark: '#8A5F38',
  tile: '#C0603F',
  concrete: '#CDBFA8',
  metal: '#A9B4BA',
  domeGreen: '#6E9C8E',
  white: '#FFFFFF',
  lit: '#FFE9B0',
} as const;

/**
 * Build a landmark from a solid and a glow baker.
 * @param fn - fills the bakers
 * @returns the model
 */
function model(fn: (s: ModelBuilder, g: ModelBuilder) => void): LandmarkModel {
  const s = new ModelBuilder(MOTION);
  const g = new ModelBuilder(MOTION);
  fn(s, g);
  return { solid: s.build(), glow: g.empty ? undefined : g.build() };
}

/**
 * A floor plate whose two front corners can be rounded: the streamline shape of the White City.
 * @param b - baker
 * @param w - width
 * @param d - depth
 * @param h - thickness
 * @param left - radius of the front-left corner (0 = square)
 * @param right - radius of the front-right corner (0 = square)
 * @param paint - paint
 * @param x - centre x
 * @param y - base height
 * @param z - centre z
 */
function plate(b: ModelBuilder, w: number, d: number, h: number, left: number, right: number, paint: Paint, x: number, y: number, z: number): void {
  // Drawn in xy and laid flat: shape -y becomes the front (+z).
  const hw = w / 2;
  const hd = d / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw, hd);
  s.lineTo(-hw, -hd + left);
  if (left > 0) s.absarc(-hw + left, -hd + left, left, Math.PI, Math.PI * 1.5, false);
  s.lineTo(hw - right, -hd);
  if (right > 0) s.absarc(hw - right, -hd + right, right, Math.PI * 1.5, Math.PI * 2, false);
  s.lineTo(hw, hd);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 5 });
  g.rotateX(-Math.PI / 2);
  b.add(g, paint, { pos: [x, y, z] });
}

/**
 * Arched opening on a wall facing +z.
 * @param b - baker
 * @param x - centre x
 * @param y - sill height
 * @param z - wall plane
 * @param w - width
 * @param h - height to the spring of the arch
 * @param paint - paint
 */
function arch(b: ModelBuilder, x: number, y: number, z: number, w: number, h: number, paint: Paint = P.window): void {
  b.add(new THREE.PlaneGeometry(w, h), paint, { pos: [x, y + h / 2, z] });
  b.add(new THREE.CircleGeometry(w / 2, 8, 0, Math.PI), paint, { pos: [x, y + h, z] });
}

/**
 * Rooftop solar water heater: tilted panel with a white tank behind it.
 * @param b - baker
 * @param x - x
 * @param y - roof height
 * @param z - z
 */
function heater(b: ModelBuilder, x: number, y: number, z: number): void {
  b.add(new THREE.BoxGeometry(0.15, 0.012, 0.13), P.navy, { pos: [x, y + 0.05, z + 0.05], rot: [0.55, 0, 0] });
  b.add(cyl(0.035, 0.035, 0.15, 7), P.white, { pos: [x, y + 0.1, z - 0.04], rot: [0, 0, Math.PI / 2] });
}

// --- Bauhaus houses -----------------------------------------------------------------------

/**
 * "Ship" house: one deeply rounded prow corner, mint-edged balcony bands, a porthole, a railing
 * on the roof deck and a mast.
 * @returns model, about 1.3 x 0.7
 */
export function bauhausShip(): LandmarkModel {
  return model((s) => {
    const floors = 4;
    plate(s, 1.1, 0.56, 0.06, 0.05, 0.28, P.shade, 0, 0, 0);
    let y = 0.06;
    for (let i = 0; i < floors; i++) {
      plate(s, 1.14, 0.58, 0.13, 0.04, 0.29, P.window, 0, y, -0.01);
      y += 0.13;
      plate(s, 1.24, 0.66, 0.085, 0.04, 0.33, P.stucco, 0, y, 0.01);
      plate(s, 1.26, 0.675, 0.018, 0.045, 0.335, P.mint, 0, y + 0.085, 0.012);
      y += 0.103;
    }
    // Solid stair bay on the flat end, with a porthole.
    groundBox(s, 0.34, y + 0.12, 0.62, P.stucco, -0.47, 0, 0);
    s.add(new THREE.CircleGeometry(0.075, 12), P.mint, { pos: [-0.47, y + 0.01, 0.312] });
    s.add(new THREE.CircleGeometry(0.052, 12), P.window, { pos: [-0.47, y + 0.01, 0.314] });
    groundBox(s, 0.1, 0.17, 0.01, P.window, -0.47, 0, 0.312);
    // Ship's rail and mast.
    for (let i = 0; i < 6; i++) groundBox(s, 0.012, 0.09, 0.012, P.navy, -0.16 + i * 0.12, y, 0.27);
    groundBox(s, 0.62, 0.012, 0.012, P.navy, 0.14, y + 0.09, 0.27);
    groundBox(s, 0.36, 0.12, 0.26, P.stucco, 0.08, y, -0.1);
    s.add(cyl(0.008, 0.008, 0.4, 4), P.navy, { pos: [0.08, y + 0.3, -0.1] });
    groundBox(s, 0.12, 0.07, 0.008, P.red, 0.15, y + 0.4, -0.1);
    heater(s, -0.47, y + 0.12, -0.08);
  });
}

/**
 * "Thermometer" house: a tall glazed stair slot with rungs and a lit bulb window splits a
 * powder-blue block of short balconies.
 * @returns model, about 1.15 x 0.65
 */
export function bauhausThermometer(): LandmarkModel {
  return model((s, g) => {
    const h = 1.3;
    groundBox(s, 1.1, h, 0.52, P.cream, 0, 0, -0.02);
    groundBox(s, 1.14, 0.05, 0.56, P.powder, 0, h, -0.02);
    // Stair tower standing proud of the facade and above the roof.
    groundBox(s, 0.3, h + 0.24, 0.16, P.stucco, -0.12, 0, 0.22);
    groundBox(s, 0.1, h - 0.14, 0.01, P.window, -0.12, 0.26, 0.303);
    g.add(new THREE.CircleGeometry(0.09, 14), P.lit, { pos: [-0.12, 0.26, 0.31] });
    for (let y = 0.45; y < h + 0.08; y += 0.11) groundBox(s, 0.11, 0.018, 0.012, P.stucco, -0.12, y, 0.31);
    groundBox(s, 0.34, 0.05, 0.2, P.powder, -0.12, h + 0.24, 0.22);
    for (let i = 0; i < 4; i++) {
      const y = 0.22 + i * 0.28;
      // Wide balconies on the right, small square windows on the left.
      groundBox(s, 0.5, 0.11, 0.014, P.window, 0.3, y + 0.05, 0.245);
      plate(s, 0.54, 0.2, 0.08, 0, 0.1, P.stucco, 0.3, y - 0.02, 0.31);
      plate(s, 0.55, 0.21, 0.016, 0, 0.105, P.powder, 0.3, y + 0.06, 0.312);
      groundBox(s, 0.13, 0.1, 0.014, P.window, -0.41, y + 0.05, 0.245);
      groundBox(s, 0.17, 0.02, 0.04, P.powder, -0.41, y + 0.03, 0.25);
    }
    groundBox(s, 0.13, 0.17, 0.014, P.navy, 0.3, 0, 0.245);
    groundBox(s, 0.3, 0.025, 0.14, P.powder, 0.3, 0.19, 0.3);
    heater(s, 0.2, h + 0.05, -0.05);
    heater(s, 0.4, h + 0.05, -0.12);
  });
}

/**
 * House on pilotis: the block floats on slim columns over a small garden, with long ribbon
 * windows, deep sun hoods in blush and a rounded corner on the left.
 * @returns model, about 1.45 x 0.75
 */
export function bauhausPilotis(): LandmarkModel {
  return model((s) => {
    for (const x of [-0.6, -0.2, 0.2, 0.6]) for (const z of [-0.2, 0.22]) s.add(cyl(0.028, 0.028, 0.32, 6), P.stucco, { pos: [x, 0.16, z] });
    groundBox(s, 0.3, 0.32, 0.3, P.window, 0.05, 0, -0.1);
    for (const x of [-0.42, -0.3, 0.42]) s.add(sphere(0.09, 6, 4), x > 0 ? P.green : P.leaf, { pos: [x, 0.07, 0.06] });
    let y = 0.32;
    for (let i = 0; i < 3; i++) {
      plate(s, 1.4, 0.6, 0.12, 0.22, 0, P.stucco, 0, y, 0);
      y += 0.12;
      plate(s, 1.36, 0.56, 0.1, 0.2, 0, P.window, 0, y, -0.005);
      for (let x = -0.4; x < 0.6; x += 0.22) groundBox(s, 0.02, 0.1, 0.01, P.stucco, x, y, 0.28);
      groundBox(s, 0.12, 0.1, 0.02, P.stucco, 0.62, y, 0.275);
      y += 0.1;
      plate(s, 1.46, 0.67, 0.02, 0.25, 0, P.blush, 0, y, 0.015);
      y += 0.02;
    }
    plate(s, 1.4, 0.6, 0.09, 0.22, 0, P.stucco, 0, y, 0);
    y += 0.09;
    groundBox(s, 0.3, 0.2, 0.26, P.blush, 0.4, y, -0.08);
    heater(s, -0.1, y, -0.05);
    heater(s, -0.34, y, -0.02);
  });
}

/**
 * Pergola house: two rounded wings around a recessed centre, butter-yellow trim, and a roof
 * garden under a slatted pergola.
 * @returns model, about 1.4 x 0.75
 */
export function bauhausPergola(): LandmarkModel {
  return model((s) => {
    groundBox(s, 0.5, 0.96, 0.4, P.cream, 0, 0, -0.1);
    for (let i = 0; i < 3; i++) {
      const y = 0.06 + i * 0.31;
      for (const sd of [-1, 1]) {
        plate(s, 0.46, 0.6, 0.18, 0.2, 0.2, P.stucco, sd * 0.45, y - 0.06, 0);
        plate(s, 0.42, 0.56, 0.11, 0.18, 0.18, P.window, sd * 0.45, y + 0.12, -0.01);
        plate(s, 0.48, 0.62, 0.02, 0.21, 0.21, P.butter, sd * 0.45, y + 0.23, 0.005);
      }
      groundBox(s, 0.34, 0.14, 0.012, P.window, 0, y + 0.1, 0.105);
      groundBox(s, 0.46, 0.06, 0.12, P.butter, 0, y + 0.02, 0.15);
    }
    const top = 1.0;
    for (const sd of [-1, 1]) plate(s, 0.48, 0.62, 0.1, 0.21, 0.21, P.stucco, sd * 0.45, top - 0.06, 0);
    groundBox(s, 0.5, 0.04, 0.5, P.shade, 0, top - 0.04, -0.06);
    groundBox(s, 0.11, 0.19, 0.01, P.navy, 0, 0, 0.106);
    for (const x of [-0.58, -0.2, 0.2, 0.58]) for (const z of [-0.2, 0.18]) groundBox(s, 0.025, 0.28, 0.025, P.woodDark, x, top, z);
    for (const z of [-0.2, 0.18]) groundBox(s, 1.26, 0.03, 0.03, P.wood, 0, top + 0.28, z);
    for (let x = -0.58; x <= 0.59; x += 0.116) groundBox(s, 0.035, 0.025, 0.5, P.wood, x, top + 0.31, -0.01);
    for (const [x, c] of [[-0.44, P.green], [-0.3, P.bloom], [0.32, P.leaf], [0.46, P.green]] as const) s.add(sphere(0.07, 6, 4), c, { pos: [x, top + 0.1, 0.05] });
  });
}

// --- Three glass towers -------------------------------------------------------------------

/**
 * A glass high-rise of a regular plan: floor bands, vertical fins at the corners, roof crown.
 * @param sides - 3, 4 or 24 (round)
 * @param r - circumradius
 * @param floors - floor count
 * @returns model
 */
function glassTower(sides: number, r: number, floors: number): LandmarkModel {
  return model((s, g) => {
    const fh = 0.15;
    const top = 0.22 + floors * fh;
    // A corner points back on the triangle and a face points at the viewer on the square.
    const turn = sides === 4 ? Math.PI / 4 : sides === 3 ? Math.PI / 3 : 0;
    const prism = (radius: number, h: number, y: number, paint: Paint, open = false): void => {
      s.add(new THREE.CylinderGeometry(radius, radius, h, sides, 1, open, turn), paint, { pos: [0, y + h / 2, 0] });
    };
    prism(r * 1.2, 0.1, 0, P.stoneLight);
    prism(r * 0.86, 0.12, 0.1, P.window);
    prism(r, floors * fh, 0.22, P.glass, true);
    for (let i = 0; i <= floors; i++) prism(r * 1.025, 0.03, 0.22 + i * fh - 0.015, i % 6 === 0 ? P.stucco : P.steel, true);
    // Mullions on the corners (or around the drum) so the plan shape reads from far.
    const fins = sides > 8 ? 12 : sides * 3;
    for (let i = 0; i < fins; i++) {
      const u = (i / fins) * sides;
      const k = Math.floor(u);
      const t = u - k;
      const at = (n: number): [number, number] => {
        const a = turn + (n / sides) * Math.PI * 2;
        return [Math.sin(a) * r * 1.02, Math.cos(a) * r * 1.02];
      };
      const [x0, z0] = at(k);
      const [x1, z1] = at(k + 1);
      groundBox(s, 0.018, floors * fh, 0.018, P.stucco, x0 + (x1 - x0) * t, 0.22, z0 + (z1 - z0) * t);
    }
    prism(r * 1.04, 0.07, top, P.stucco);
    prism(r * 0.7, 0.14, top + 0.07, P.glassDark);
    prism(r * 0.76, 0.035, top + 0.21, P.stucco);
    s.add(cyl(0.01, 0.014, 0.42, 4), P.navy, { pos: [0, top + 0.45, 0] });
    g.add(sphere(0.025, 5, 4), P.red, { pos: [0, top + 0.67, 0] });
  });
}

/**
 * The round tower of the three, the tallest.
 * @returns model, about 1.05 x 1.05 and 3.9 tall
 */
export function towerRound(): LandmarkModel {
  return glassTower(24, 0.42, 20);
}

/**
 * The triangular tower, one face edge toward the viewer.
 * @returns model, about 1.1 x 1.0 and 3.6 tall
 */
export function towerTriangle(): LandmarkModel {
  return glassTower(3, 0.54, 18);
}

/**
 * The square tower, the lowest of the three.
 * @returns model, about 0.85 x 0.85 and 3.1 tall
 */
export function towerSquare(): LandmarkModel {
  return glassTower(4, 0.5, 15);
}

// --- Square, water tower, market ----------------------------------------------------------

/**
 * Round city square with a fountain: paved disc, basin, stacked colour drums with jets, benches
 * and planters around.
 * @returns model, about 2.0 x 2.0
 */
export function fountainSquare(): LandmarkModel {
  return model((s, g) => {
    s.add(cyl(1.0, 1.0, 0.04, 28), P.cream, { pos: [0, 0.02, 0] });
    s.add(cyl(0.78, 0.78, 0.006, 28), stripes(P.shade, P.stucco, 16), { pos: [0, 0.043, 0] });
    s.add(cyl(0.52, 0.55, 0.13, 24), P.stucco, { pos: [0, 0.1, 0] });
    s.add(cyl(0.47, 0.47, 0.012, 24), P.sea, { pos: [0, 0.167, 0] });
    // Kinetic centrepiece: ribbed drums in bright paints.
    const drums: [number, number, string, string][] = [[0.3, 0.12, P.yellow, P.red], [0.23, 0.1, P.sea, P.stucco], [0.17, 0.1, P.orange, P.yellow], [0.11, 0.09, P.navy, P.sea]];
    let y = 0.17;
    for (const [r, h, a, b] of drums) {
      s.add(cyl(r, r, h, 20), stripes(a, b, 10), { pos: [0, y + h / 2, 0] });
      y += h;
      s.add(cyl(r + 0.02, r + 0.02, 0.018, 20), P.stucco, { pos: [0, y, 0] });
    }
    g.add(cyl(0.012, 0.05, 0.28, 6), P.water, { pos: [0, y + 0.14, 0] }, { bob: 0.025 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      for (let k = 0; k < 4; k++) {
        const t = k / 3;
        const rr = 0.45 - t * 0.14;
        g.add(sphere(0.018, 5, 3), P.water, { pos: [Math.cos(a) * rr, 0.19 + Math.sin(t * Math.PI * 0.8) * 0.16, Math.sin(a) * rr] }, { bob: 0.015 });
      }
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = Math.cos(a) * 0.86;
      const z = Math.sin(a) * 0.86;
      if (i % 2) {
        s.add(cyl(0.11, 0.09, 0.08, 8), P.stoneLight, { pos: [x, 0.08, z] });
        s.add(sphere(0.1, 7, 4), P.green, { pos: [x, 0.16, z] }, { sway: 0.02 });
      } else {
        s.add(new THREE.BoxGeometry(0.3, 0.035, 0.1), P.wood, { pos: [x, 0.12, z], rot: [0, -a + Math.PI / 2, 0] });
        s.add(new THREE.BoxGeometry(0.26, 0.09, 0.07), P.navy, { pos: [x, 0.07, z], rot: [0, -a + Math.PI / 2, 0] });
      }
    }
  });
}

/**
 * Old neighbourhood water tower: a flared concrete tank on a ring of legs, with slit windows,
 * a ladder and a shallow cap.
 * @returns model, about 0.9 x 0.9 and 1.75 tall
 */
export function waterTower(): LandmarkModel {
  return model((s) => {
    s.add(cyl(0.44, 0.46, 0.06, 12), P.stoneDark, { pos: [0, 0.03, 0] });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      s.add(cyl(0.035, 0.05, 0.92, 5), P.concrete, { pos: [Math.cos(a) * 0.3, 0.5, Math.sin(a) * 0.3] });
    }
    s.add(cyl(0.11, 0.11, 0.94, 8), P.shade, { pos: [0, 0.5, 0] });
    for (const y of [0.42, 0.72]) s.add(new THREE.TorusGeometry(0.31, 0.022, 4, 12), P.concrete, { pos: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
    s.add(cyl(0.45, 0.28, 0.16, 12), P.concrete, { pos: [0, 1.02, 0] });
    s.add(cyl(0.45, 0.45, 0.42, 12), P.cream, { pos: [0, 1.31, 0] });
    for (const y of [1.11, 1.51]) s.add(cyl(0.47, 0.47, 0.045, 12), P.concrete, { pos: [0, y, 0] });
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.5236;
      s.add(new THREE.BoxGeometry(0.035, 0.18, 0.02), P.window, { pos: [Math.sin(a) * 0.438, 1.3, Math.cos(a) * 0.438], rot: [0, a, 0] });
    }
    s.add(cyl(0.07, 0.46, 0.16, 12), P.tile, { pos: [0, 1.61, 0] });
    s.add(cyl(0.07, 0.07, 0.09, 8), P.concrete, { pos: [0, 1.72, 0] });
    for (const x of [-0.04, 0.04]) groundBox(s, 0.012, 1.0, 0.012, P.navy, x, 0.03, 0.47);
    for (let y = 0.1; y < 1.0; y += 0.11) groundBox(s, 0.09, 0.012, 0.012, P.navy, 0, y, 0.47);
  });
}

/**
 * A pyramid heap of round produce.
 * @param b - baker
 * @param color - fruit colour
 * @param x - centre x
 * @param y - base
 * @param z - centre z
 * @param r - fruit radius
 */
function heap(b: ModelBuilder, color: string, x: number, y: number, z: number, r = 0.042): void {
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) b.add(sphere(r, 5, 4), color, { pos: [x + dx * r, y + r * 0.8, z + dz * r] });
  b.add(sphere(r, 5, 4), color, { pos: [x, y + r * 2.1, z] });
}

/**
 * Gateway of the market lane: two striped kiosks-pillars, a wide arched canopy of red and white
 * cloth, a fruit emblem (no lettering) and strings of bulbs. The road passes between the posts.
 * @returns model, about 2.0 x 0.5, clear opening about 1.4
 */
export function marketEntrance(): LandmarkModel {
  return model((s, g) => {
    for (const sd of [-1, 1]) {
      groundBox(s, 0.2, 1.05, 0.22, P.stucco, sd * 0.84, 0, 0);
      groundBox(s, 0.24, 0.09, 0.26, P.red, sd * 0.84, 1.05, 0);
      groundBox(s, 0.28, 0.14, 0.24, P.woodDark, sd * 0.86, 0, 0.14);
      heap(s, sd < 0 ? P.orange : P.red, sd * 0.86, 0.14, 0.17);
    }
    // Arched canopy built from alternating cloth segments.
    const n = 11;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = -0.9 + t * 1.8;
      const y = 1.14 + Math.sin(t * Math.PI) * 0.34;
      const tilt = Math.atan((Math.cos(t * Math.PI) * 0.34 * Math.PI) / 1.8);
      const c = i % 2 ? P.stucco : P.red;
      s.add(new THREE.BoxGeometry(0.19, 0.06, 0.42), c, { pos: [x, y, 0], rot: [0, 0, tilt] });
      s.add(new THREE.CircleGeometry(0.082, 6, Math.PI, Math.PI), c, { pos: [x, y - 0.025, 0.212] }, { sway: 0.008 });
    }
    // Emblem: a basket of fruit on the crown of the arch.
    s.add(cyl(0.24, 0.17, 0.12, 10), P.wood, { pos: [0, 1.57, 0.05] });
    for (const [x, y, c] of [[-0.14, 1.68, P.orange], [0, 1.69, P.red], [0.14, 1.68, P.yellow], [-0.07, 1.77, P.leaf], [0.07, 1.77, P.orange]] as const) s.add(sphere(0.075, 7, 5), c, { pos: [x, y, 0.07] });
    for (let i = -5; i <= 5; i++) {
      const y = 0.98 + (i * i) / 25 * 0.1;
      groundBox(s, 0.15, 0.008, 0.008, P.navy, i * 0.14, y + 0.025, 0.12);
      g.add(sphere(0.024, 5, 3), P.lit, { pos: [i * 0.14, y, 0.12] }, { sway: 0.006 });
    }
  });
}

/**
 * Spice stall: open sacks and bins with tall cones of spice under a corrugated tin roof.
 * @returns model, about 0.9 x 0.65
 */
export function spiceStall(): LandmarkModel {
  return model((s) => {
    groundBox(s, 0.8, 0.2, 0.3, P.woodDark, 0, 0, -0.02);
    groundBox(s, 0.84, 0.03, 0.34, P.wood, 0, 0.2, -0.02);
    [P.red, P.yellow, P.leaf, P.orange, P.woodDark].forEach((c, i) => {
      const x = -0.32 + i * 0.16;
      s.add(cyl(0.07, 0.065, 0.05, 9), '#CBB08A', { pos: [x, 0.255, 0.04] });
      s.add(cyl(0, 0.064, 0.16, 9), c, { pos: [x, 0.36, 0.04] });
    });
    for (const [x, c] of [[-0.27, P.yellow], [0, P.red], [0.27, P.leaf]] as const) {
      s.add(cyl(0.09, 0.08, 0.14, 8), '#CBB08A', { pos: [x, 0.07, 0.23] });
      s.add(cyl(0, 0.085, 0.07, 8), c, { pos: [x, 0.175, 0.23] });
    }
    for (const x of [-0.4, 0.4]) groundBox(s, 0.03, 0.68, 0.03, P.navy, x, 0, -0.18);
    // Corrugations are real ridges, so the roof reads as tin, not cloth.
    for (let i = 0; i < 14; i++) s.add(cyl(0.033, 0.033, 0.34, 6), i % 2 ? P.metal : P.steel, { pos: [-0.42 + i * 0.0646, 0.69, -0.15], rot: [Math.PI / 2 + 0.28, 0, 0] });
    for (let i = 0; i < 5; i++) s.add(sphere(0.03, 5, 3), i % 2 ? P.red : P.leaf, { pos: [-0.28 + i * 0.14, 0.54, -0.02] }, { sway: 0.02 });
  });
}

/**
 * Fresh juice bar: a tiled round-fronted counter, pyramids of citrus and pomegranate, glasses
 * and a striped parasol.
 * @returns model, about 0.85 x 0.75
 */
export function juiceStall(): LandmarkModel {
  return model((s) => {
    plate(s, 0.76, 0.42, 0.24, 0.2, 0.2, bands(P.sea, P.stucco, 0.095, 'x'), 0, 0, 0.04);
    plate(s, 0.82, 0.47, 0.035, 0.22, 0.22, P.stucco, 0, 0.24, 0.05);
    heap(s, P.orange, -0.22, 0.275, 0.1, 0.05);
    heap(s, P.red, 0.01, 0.275, 0.14, 0.046);
    heap(s, P.yellow, 0.22, 0.275, 0.08, 0.042);
    for (const [x, c] of [[-0.09, P.orange], [0.12, P.red], [0.31, P.yellow]] as const) s.add(cyl(0.028, 0.02, 0.09, 7), c, { pos: [x, 0.32, 0.21] });
    s.add(cyl(0.015, 0.015, 0.62, 5), P.navy, { pos: [0, 0.55, -0.14] });
    s.add(cyl(0.02, 0.44, 0.18, 10), stripes(P.orange, P.butter, 10, 0, -0.14), { pos: [0, 0.9, -0.14] }, { sway: 0.012 });
    s.add(sphere(0.06, 7, 5), P.orange, { pos: [0, 1.02, -0.14] }, { sway: 0.012 });
    for (const x of [-0.46, 0.46]) {
      groundBox(s, 0.14, 0.11, 0.16, P.wood, x, 0, 0.05);
      heap(s, x < 0 ? P.leaf : P.orange, x, 0.11, 0.05, 0.032);
    }
  });
}

/**
 * Bakery stall: blue scalloped awning, bread rings on a rail, round loaves on trays.
 * @returns model, about 0.9 x 0.55
 */
export function breadStall(): LandmarkModel {
  return model((s) => {
    groundBox(s, 0.8, 0.22, 0.32, P.powder, 0, 0, 0);
    groundBox(s, 0.86, 0.03, 0.38, P.wood, 0, 0.22, 0.01);
    for (let i = 0; i < 4; i++) {
      const x = -0.3 + i * 0.2;
      for (let k = 0; k < 3 - (i % 2); k++) s.add(sphere(0.075, 7, 4), k % 2 ? P.ochre : P.stone, { pos: [x, 0.275 + k * 0.035, 0.07], scale: [1, 0.38, 1] });
    }
    for (const x of [-0.4, 0.4]) groundBox(s, 0.03, 0.72, 0.03, P.woodDark, x, 0, -0.15);
    groundBox(s, 0.8, 0.02, 0.02, P.woodDark, 0, 0.55, -0.11);
    for (let i = 0; i < 6; i++) s.add(new THREE.TorusGeometry(0.052, 0.018, 5, 10), i % 2 ? P.ochre : P.stoneDark, { pos: [-0.31 + i * 0.124, 0.48, -0.09] }, { sway: 0.008 });
    s.add(new THREE.BoxGeometry(0.9, 0.03, 0.34, 10, 1, 1), bands(P.navy, P.stucco, 0.09, 'x'), { pos: [0, 0.74, -0.09], rot: [0.32, 0, 0] });
    for (let i = 0; i < 9; i++) s.add(new THREE.CircleGeometry(0.048, 6, Math.PI, Math.PI), i % 2 ? P.stucco : P.navy, { pos: [-0.4 + i * 0.1, 0.685, 0.074] }, { sway: 0.01 });
  });
}

// --- Old town -----------------------------------------------------------------------------

/**
 * Old-town stone church: ochre nave with a gabled tile roof and rose window, and a tall bell
 * tower with arched openings, pyramid cap and cross.
 * @returns model, about 1.5 x 0.9 and 2.35 tall
 */
export function stoneChurch(): LandmarkModel {
  return model((s) => {
    groundBox(s, 1.5, 0.09, 0.86, P.stoneDark, 0, 0, 0);
    groundBox(s, 0.8, 0.82, 0.66, P.ochre, 0.3, 0.09, -0.04);
    // Gable roof: a triangular prism.
    const gable = new THREE.Shape([new THREE.Vector2(-0.45, 0), new THREE.Vector2(0.45, 0), new THREE.Vector2(0, 0.34)]);
    const roof = new THREE.ExtrudeGeometry(gable, { depth: 0.72, bevelEnabled: false });
    s.add(roof, P.tile, { pos: [0.3, 0.91, -0.41] });
    const face = 0.293;
    s.add(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.37, 0), new THREE.Vector2(0.37, 0), new THREE.Vector2(0, 0.28)])), P.ochre, { pos: [0.3, 0.92, 0.312] });
    groundBox(s, 0.84, 0.05, 0.05, P.stoneLight, 0.3, 0.89, face);
    s.add(new THREE.CircleGeometry(0.1, 14), P.stoneLight, { pos: [0.3, 0.72, face] });
    s.add(new THREE.CircleGeometry(0.072, 14), P.window, { pos: [0.3, 0.72, face + 0.003] });
    arch(s, 0.3, 0.09, face, 0.2, 0.22, P.woodDark);
    for (const x of [0.06, 0.54]) arch(s, x, 0.32, face, 0.1, 0.18);
    for (const x of [-0.06, 0.66]) groundBox(s, 0.07, 0.82, 0.05, P.stoneLight, x, 0.09, face);
    // Bell tower.
    const tx = -0.39;
    groundBox(s, 0.46, 1.3, 0.46, P.stone, tx, 0.09, 0.08);
    for (const y of [0.62, 1.39]) groundBox(s, 0.54, 0.06, 0.54, P.stoneLight, tx, y, 0.08);
    groundBox(s, 0.4, 0.42, 0.4, P.ochre, tx, 1.45, 0.08);
    for (const dx of [-0.09, 0.09]) arch(s, tx + dx, 1.52, 0.283, 0.1, 0.19, P.navy);
    s.add(sphere(0.045, 7, 5), P.yellow, { pos: [tx, 1.57, 0.27] });
    groundBox(s, 0.48, 0.06, 0.48, P.stoneLight, tx, 1.87, 0.08);
    s.add(cyl(0, 0.32, 0.3, 4), P.tile, { pos: [tx, 2.08, 0.08], rot: [0, Math.PI / 4, 0] });
    groundBox(s, 0.022, 0.18, 0.022, P.navy, tx, 2.21, 0.08);
    groundBox(s, 0.1, 0.022, 0.022, P.navy, tx, 2.31, 0.08);
    arch(s, tx, 0.85, 0.313, 0.12, 0.2);
    arch(s, tx, 0.2, 0.313, 0.1, 0.14);
  });
}

/**
 * Domed stone hall with a slender minaret: arched arcade along the front, drum and green-grey
 * dome, small side domes, and a minaret with one gallery and a pointed cap.
 * @returns model, about 1.6 x 0.9 and 2.2 tall
 */
export function domedHall(): LandmarkModel {
  return model((s, g) => {
    groundBox(s, 1.56, 0.08, 0.86, P.stoneDark, 0, 0, 0);
    groundBox(s, 1.1, 0.56, 0.68, P.stoneLight, -0.18, 0.08, -0.03);
    groundBox(s, 1.16, 0.06, 0.74, P.stone, -0.18, 0.64, -0.03);
    for (let i = 0; i < 4; i++) {
      const x = -0.57 + i * 0.26;
      arch(s, x, 0.08, 0.313, 0.17, 0.27, P.stoneDark);
      arch(s, x, 0.08, 0.316, 0.11, 0.25, P.window);
    }
    s.add(cyl(0.29, 0.29, 0.18, 14), P.stone, { pos: [-0.18, 0.79, -0.05] });
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.5;
      g.add(new THREE.PlaneGeometry(0.05, 0.08), P.lit, { pos: [-0.18 + Math.sin(a) * 0.293, 0.8, -0.05 + Math.cos(a) * 0.293], rot: [0, a, 0] });
    }
    s.add(dome(0.3, 16), P.domeGreen, { pos: [-0.18, 0.88, -0.05], scale: [1, 1.08, 1] });
    s.add(cyl(0.008, 0.012, 0.14, 5), P.yellow, { pos: [-0.18, 1.27, -0.05] });
    s.add(sphere(0.025, 6, 4), P.yellow, { pos: [-0.18, 1.3, -0.05] });
    for (const x of [-0.6, 0.24]) s.add(dome(0.11, 10), P.stucco, { pos: [x, 0.7, 0.14] });
    const mx = 0.58;
    groundBox(s, 0.28, 0.6, 0.28, P.stone, mx, 0.08, 0.06);
    s.add(cyl(0.095, 0.115, 0.86, 10), P.stoneLight, { pos: [mx, 1.11, 0.06] });
    s.add(cyl(0.17, 0.1, 0.09, 10), P.stone, { pos: [mx, 1.56, 0.06] });
    s.add(cyl(0.17, 0.17, 0.08, 10), P.stoneLight, { pos: [mx, 1.64, 0.06] });
    s.add(cyl(0.075, 0.085, 0.3, 10), P.stoneLight, { pos: [mx, 1.83, 0.06] });
    s.add(cyl(0.11, 0.11, 0.04, 10), P.stone, { pos: [mx, 1.99, 0.06] });
    s.add(cyl(0, 0.095, 0.26, 10), P.domeGreen, { pos: [mx, 2.14, 0.06] });
    s.add(sphere(0.022, 5, 4), P.yellow, { pos: [mx, 2.29, 0.06] });
    arch(s, mx, 1.74, 0.146, 0.05, 0.08, P.navy);
    for (const y of [0.3, 0.98]) arch(s, mx, y, y < 0.5 ? 0.203 : 0.172, 0.06, 0.1);
  });
}

/**
 * Limestone block pierced by a tall arched passage: voussoir stones, steps through, upper
 * windows with blue shutters, a parapet and climbing bougainvillea.
 * @returns model, about 1.45 x 0.75 and 1.45 tall
 */
export function stoneArchBlock(): LandmarkModel {
  return model((s) => {
    const outline = new THREE.Shape();
    outline.moveTo(-0.7, 0);
    outline.lineTo(-0.3, 0);
    outline.lineTo(-0.3, 0.46);
    outline.absarc(0, 0.46, 0.3, Math.PI, 0, true);
    outline.lineTo(0.3, 0);
    outline.lineTo(0.7, 0);
    outline.lineTo(0.7, 1.24);
    outline.lineTo(-0.7, 1.24);
    s.add(new THREE.ExtrudeGeometry(outline, { depth: 0.54, bevelEnabled: false, curveSegments: 10 }), P.stone, { pos: [0, 0, -0.27] });
    // A shaded back inside the passage, so the opening reads as a lane at map size.
    arch(s, 0, 0, -0.2, 0.6, 0.46, P.shadow);
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI;
      s.add(new THREE.BoxGeometry(0.12, 0.085, 0.03), i % 2 ? P.stoneLight : P.stoneDark, { pos: [Math.cos(a) * 0.355, 0.46 + Math.sin(a) * 0.355, 0.28], rot: [0, 0, a] });
    }
    for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) groundBox(s, i % 2 ? 0.09 : 0.13, 0.1, 0.03, i % 2 ? P.stoneDark : P.stoneLight, sd * 0.36, i * 0.115, 0.27);
    for (let i = 0; i < 4; i++) groundBox(s, 0.58, 0.04 * (i + 1), 0.11, i % 2 ? P.concrete : P.stoneLight, 0, 0, 0.3 - i * 0.12);
    for (const x of [-0.5, 0.5]) {
      for (const y of [0.3, 0.82]) {
        arch(s, x, y, 0.273, 0.12, 0.16);
        for (const sd of [-1, 1]) groundBox(s, 0.05, 0.17, 0.014, P.powder, x + sd * 0.092, y, 0.278);
        groundBox(s, 0.24, 0.025, 0.06, P.stoneLight, x, y - 0.025, 0.29);
      }
    }
    arch(s, 0, 0.9, 0.273, 0.14, 0.14);
    groundBox(s, 1.46, 0.06, 0.62, P.stoneLight, 0, 1.24, 0);
    for (let x = -0.63; x <= 0.64; x += 0.21) groundBox(s, 0.11, 0.09, 0.07, P.stone, x, 1.3, 0.24);
    s.add(dome(0.17, 10), P.stucco, { pos: [0.4, 1.3, -0.05] });
    const vine: [number, number][] = [[-0.69, 1.26], [-0.58, 1.3], [-0.46, 1.22], [-0.66, 1.12], [-0.53, 1.14], [-0.68, 0.96], [-0.64, 0.78], [-0.69, 0.6], [-0.35, 1.27]];
    vine.forEach(([x, y], i) => s.add(sphere(0.07, 5, 4), i % 3 ? P.bloom : P.green, { pos: [x, y, 0.28], scale: [1, 1, 0.6] }, { sway: 0.006 }));
  });
}

/** Every landmark by name, for placing each of them once. */
export const LANDMARKS = {
  bauhausShip,
  bauhausThermometer,
  bauhausPilotis,
  bauhausPergola,
  towerRound,
  towerTriangle,
  towerSquare,
  fountainSquare,
  waterTower,
  marketEntrance,
  spiceStall,
  juiceStall,
  breadStall,
  stoneChurch,
  domedHall,
  stoneArchBlock,
} as const;
