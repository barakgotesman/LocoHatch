import * as THREE from 'three';
import { cyl, dome, rbox, sphere } from '../../rendering/models/build';
import { Baker, bands, stripes } from './bake';
import type { Motion, Paint } from './bake';

/**
 * One-off Tel Aviv beach and harbour landmarks for the level map. Same conventions as the map's
 * other props: low-poly primitives merged into one geometry with vertex colors (plus an optional
 * unlit glow part), base on y = 0, front toward +z, one unit is about a small building, a person
 * is about 0.3 tall. Place them with the same baker as every other prop, so they add no draw calls.
 */

/** A landmark split by material; structurally the same as the map's other prop models. */
export interface CoastModel {
  solid: THREE.BufferGeometry;
  glow?: THREE.BufferGeometry;
}

/** Palette of the art direction, local so this file only depends on the baker. */
const P = {
  white: '#F6F1E6',
  shade: '#D8D0C0',
  window: '#3F5E78',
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
  green: '#4E8B4A',
  wood: '#B9854F',
  woodDark: '#8A5F38',
  timber: '#6E4A2E',
  rock: '#A79478',
  rockDark: '#8C7A62',
  metal: '#8C96A3',
  dark: '#2B2B33',
  skin: '#C98D66',
  glow: '#FFE9B0',
} as const;

/**
 * Build a model from a solid and a glow baker.
 * @param fn - fills the bakers
 * @returns the model
 */
function model(fn: (s: Baker, g: Baker) => void): CoastModel {
  const s = new Baker();
  const g = new Baker();
  fn(s, g);
  return { solid: s.build(), glow: g.empty ? undefined : g.build() };
}

/** A point in model space. */
type V3 = [number, number, number];

/**
 * A thin round bar between two points (rails, braces, frames).
 * @param b - baker
 * @param from - start
 * @param to - end
 * @param r - radius
 * @param color - paint
 * @param motion - sway/bob
 */
function bar(b: Baker, from: V3, to: V3, r: number, color: Paint, motion: Motion = {}): void {
  const a = new THREE.Vector3(...from);
  const d = new THREE.Vector3(...to).sub(a);
  const len = d.length();
  const g = new THREE.CylinderGeometry(r, r, len, 4, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  const mid = a.addScaledVector(d, len / 2);
  b.add(g, color, { pos: [mid.x, mid.y, mid.z] }, motion);
}

/**
 * A plain box (12 triangles).
 * @param b - baker
 * @param size - w, h, d
 * @param pos - centre
 * @param color - paint
 * @param rot - euler rotation
 * @param motion - sway/bob
 */
function box(b: Baker, size: V3, pos: V3, color: Paint, rot: V3 = [0, 0, 0], motion: Motion = {}): void {
  b.add(new THREE.BoxGeometry(...size), color, { pos, rot }, motion);
}

/**
 * A two-sided flat triangle (sails, pennants).
 * @param b - baker
 * @param p - first corner
 * @param q - second corner
 * @param r - third corner
 * @param color - paint
 * @param motion - sway/bob
 */
function tri(b: Baker, p: V3, q: V3, r: V3, color: Paint, motion: Motion = {}): void {
  for (const pts of [[p, q, r], [p, r, q]]) {
    const g = new THREE.BufferGeometry().setFromPoints(pts.map((v) => new THREE.Vector3(...v)));
    g.computeVertexNormals();
    b.add(g, color, {}, motion);
  }
}

/**
 * A tiny beach-goer: legs, torso, arms and head.
 * @param b - baker
 * @param x - x
 * @param y - feet height
 * @param z - z
 * @param shirt - swimwear color
 * @param armUp - which arm is raised (-1 left, 1 right, 0 none)
 * @param motion - sway/bob
 */
function person(b: Baker, x: number, y: number, z: number, shirt: string, armUp = 0, motion: Motion = {}): void {
  for (const sd of [-1, 1]) {
    bar(b, [x + sd * 0.035, y, z], [x + sd * 0.018, y + 0.13, z], 0.015, P.skin, motion);
    const up = armUp === sd;
    bar(b, [x + sd * 0.035, y + 0.22, z], [x + sd * 0.11, y + (up ? 0.31 : 0.13), z + 0.02], 0.012, P.skin, motion);
  }
  b.add(cyl(0.042, 0.032, 0.12, 6), shirt, { pos: [x, y + 0.18, z] }, motion);
  b.add(sphere(0.038, 6, 5), P.skin, { pos: [x, y + 0.285, z] }, motion);
}

/**
 * A surfboard lying, standing or leaning.
 * @param b - baker
 * @param pos - centre
 * @param color - deck
 * @param rot - rotation; unrotated it lies flat along x
 * @param motion - sway/bob
 */
function board(b: Baker, pos: V3, color: Paint, rot: V3 = [0, 0, 0], motion: Motion = {}): void {
  b.add(sphere(0.2, 10, 6), color, { pos, rot, scale: [1, 0.09, 0.27] }, motion);
}

/**
 * A round speaker mast with a red flag, shared by the lifeguard stations.
 * @param b - baker
 * @param x - x
 * @param y - mast foot
 * @param z - z
 * @param flagColor - flag paint
 */
function mast(b: Baker, x: number, y: number, z: number, flagColor: string): void {
  bar(b, [x, y, z], [x, y + 0.45, z], 0.01, P.metal);
  box(b, [0.18, 0.11, 0.012], [x + 0.1, y + 0.39, z], flagColor, [0, 0, 0], { sway: 0.05 });
  b.add(cyl(0.045, 0.015, 0.07, 6), P.shade, { pos: [x - 0.05, y + 0.28, z + 0.02], rot: [0, 0, Math.PI / 2] });
}

/* ------------------------------------------------------------------ lifeguard stations */

/**
 * Lifeguard station covered in a giant street-art portrait: tall cabin on cross-braced stilts,
 * faceted colour fields, a face with shades and swept hair, white ramp.
 * @returns model, footprint about 0.82 x 1.25
 */
export function lifeguardTowerPortrait(): CoastModel {
  return model((s) => {
    for (const x of [-0.27, 0.27]) for (const z of [-0.22, 0.18]) bar(s, [x, 0, z], [x, 0.45, z], 0.028, P.white);
    for (const x of [-0.27, 0.27]) {
      bar(s, [x, 0.03, -0.22], [x, 0.42, 0.18], 0.012, P.white);
      bar(s, [x, 0.03, 0.18], [x, 0.42, -0.22], 0.012, P.white);
    }
    box(s, [0.76, 0.05, 0.62], [0, 0.47, 0], P.white);
    s.add(rbox(0.62, 0.66, 0.5, 0.02), P.sea, { pos: [0, 0.82, -0.03] });
    const f = 0.226;
    // Colour shards behind the face.
    tri(s, [-0.31, 1.15, f], [-0.31, 0.72, f], [-0.02, 1.15, f], P.yellow);
    tri(s, [-0.31, 0.49, f], [0.0, 0.49, f], [-0.31, 0.72, f], P.red);
    tri(s, [0.31, 0.49, f], [0.31, 0.95, f], [0.04, 0.49, f], P.orange);
    tri(s, [0.31, 0.95, f], [0.31, 1.15, f], [0.1, 1.15, f], P.blue);
    // Face, hair sweep, shades and lips.
    s.add(new THREE.CircleGeometry(0.17, 12), P.coral, { pos: [0.02, 0.8, f + 0.006], scale: [0.85, 1.15, 1] });
    tri(s, [-0.19, 0.78, f + 0.012], [-0.08, 1.08, f + 0.012], [0.22, 0.99, f + 0.012], P.navy);
    tri(s, [-0.19, 0.78, f + 0.012], [-0.24, 0.58, f + 0.012], [-0.09, 0.66, f + 0.012], P.navy);
    for (const x of [-0.045, 0.095]) s.add(new THREE.CircleGeometry(0.05, 8), P.dark, { pos: [x, 0.84, f + 0.018] });
    box(s, [0.15, 0.014, 0.006], [0.025, 0.86, f + 0.02], P.dark);
    box(s, [0.09, 0.03, 0.008], [0.03, 0.7, f + 0.016], P.red);
    for (const sd of [-1, 1]) {
      for (let i = 0; i < 3; i++) box(s, [0.012, 0.66, 0.15], [sd * 0.316, 0.82, -0.19 + i * 0.16], [P.orange, P.white, P.blue][(i + (sd > 0 ? 1 : 0)) % 3]!);
      box(s, [0.02, 0.1, 0.22], [sd * 0.322, 0.97, -0.03], P.window);
    }
    box(s, [0.74, 0.045, 0.62], [0, 1.175, -0.02], P.white);
    box(s, [0.4, 0.09, 0.34], [-0.06, 1.24, -0.05], P.shade);
    mast(s, 0.24, 1.2, -0.1, P.red);
    box(s, [0.2, 0.025, 0.7], [-0.15, 0.24, 0.55], P.white, [0.74, 0, 0]);
    for (const x of [-0.26, -0.04]) bar(s, [x, 0.12, 0.82], [x, 0.62, 0.27], 0.01, P.white);
  });
}

/**
 * Lifeguard station with a wide white side staircase, railed balcony, long window band and a
 * flat sun-shade roof: the white-and-yellow type.
 * @returns model, footprint about 1.4 x 0.66
 */
export function lifeguardTowerStairs(): CoastModel {
  return model((s) => {
    for (const x of [-0.14, 0.42]) for (const z of [-0.2, 0.22]) bar(s, [x, 0, z], [x, 0.5, z], 0.03, P.shade);
    box(s, [0.72, 0.055, 0.62], [0.14, 0.52, 0.02], P.white);
    s.add(rbox(0.5, 0.36, 0.38, 0.06), P.white, { pos: [0.16, 0.73, -0.07] });
    box(s, [0.52, 0.12, 0.4], [0.16, 0.76, -0.07], P.window);
    box(s, [0.51, 0.07, 0.39], [0.16, 0.6, -0.07], P.yellow);
    for (const x of [0.02, 0.16, 0.3]) box(s, [0.015, 0.13, 0.01], [x, 0.76, 0.135], P.white);
    box(s, [0.76, 0.035, 0.62], [0.16, 0.93, 0], P.yellow);
    box(s, [0.62, 0.03, 0.48], [0.16, 0.96, -0.03], P.white);
    // Balcony rail across the front and right side.
    bar(s, [-0.2, 0.68, 0.31], [0.48, 0.68, 0.31], 0.01, P.red);
    bar(s, [0.48, 0.68, 0.31], [0.48, 0.68, -0.27], 0.01, P.red);
    for (let x = -0.2; x <= 0.49; x += 0.17) bar(s, [x, 0.54, 0.31], [x, 0.68, 0.31], 0.008, P.white);
    // Stairs down to the left with real treads.
    for (let i = 0; i < 8; i++) box(s, [0.085, 0.022, 0.26], [-0.26 - i * 0.078, 0.49 - i * 0.063, 0.12], P.white);
    for (const z of [-0.01, 0.25]) {
      bar(s, [-0.22, 0.49, z], [-0.85, 0.0, z], 0.014, P.shade);
      bar(s, [-0.22, 0.68, z], [-0.85, 0.19, z], 0.009, P.red);
      for (const t of [0, 0.5, 1]) bar(s, [-0.22 - 0.63 * t, 0.49 - 0.49 * t, z], [-0.22 - 0.63 * t, 0.68 - 0.49 * t, z], 0.008, P.white);
    }
    mast(s, 0.34, 0.97, -0.12, P.red);
    // Rescue board leaning against the legs, ring buoy on the rail.
    board(s, [0.3, 0.2, 0.27], P.red, [-0.25, 0, Math.PI / 2]);
    s.add(new THREE.TorusGeometry(0.055, 0.018, 4, 10), bands(P.orange, P.white, 0.055, 'x'), { pos: [0.1, 0.62, 0.33] });
  });
}

/**
 * The dark timber station with a grinning monster painted on a yellow front, shingled gable roof
 * and a wooden ladder.
 * @returns model, footprint about 0.82 x 1.1
 */
export function lifeguardTowerMonster(): CoastModel {
  return model((s) => {
    for (const x of [-0.28, 0.28]) for (const z of [-0.2, 0.18]) bar(s, [x, 0, z], [x * 0.92, 0.46, z], 0.032, P.timber);
    bar(s, [-0.28, 0.03, 0.19], [0.26, 0.42, 0.19], 0.014, P.timber);
    bar(s, [0.28, 0.03, 0.19], [-0.26, 0.42, 0.19], 0.014, P.timber);
    box(s, [0.78, 0.055, 0.62], [0, 0.47, 0], P.woodDark);
    box(s, [0.62, 0.52, 0.46], [0, 0.76, -0.03], bands(P.timber, P.woodDark, 0.065, 'y'));
    const f = 0.207;
    box(s, [0.48, 0.44, 0.012], [0, 0.74, f], P.yellow);
    for (const x of [-0.12, 0.12]) {
      s.add(new THREE.CircleGeometry(0.085, 10), P.white, { pos: [x, 0.86, f + 0.008] });
      s.add(new THREE.CircleGeometry(0.035, 8), P.navy, { pos: [x * 0.8, 0.85, f + 0.012] });
    }
    box(s, [0.38, 0.17, 0.008], [0, 0.63, f + 0.009], P.red);
    for (let i = 0; i < 5; i++) {
      const x = -0.15 + i * 0.075;
      tri(s, [x - 0.03, 0.715, f + 0.016], [x, 0.66, f + 0.016], [x + 0.03, 0.715, f + 0.016], P.white);
      tri(s, [x - 0.03, 0.545, f + 0.016], [x + 0.03, 0.545, f + 0.016], [x, 0.59, f + 0.016], P.white);
    }
    for (const sd of [-1, 1]) {
      box(s, [0.02, 0.14, 0.2], [sd * 0.315, 0.86, -0.03], P.window);
      box(s, [0.035, 0.02, 0.24], [sd * 0.32, 0.945, -0.03], P.yellow);
    }
    // Gable roof: two slabs and the triangular ends.
    for (const sd of [-1, 1]) box(s, [0.46, 0.035, 0.62], [sd * 0.19, 1.11, -0.03], bands(P.green, '#3F7440', 0.07, 'x'), [0, 0, -sd * 0.5]);
    tri(s, [-0.33, 1.02, f - 0.005], [0.33, 1.02, f - 0.005], [0, 1.21, f - 0.005], P.woodDark);
    mast(s, -0.14, 1.15, -0.12, P.yellow);
    for (const x of [-0.3, -0.14]) bar(s, [x, 0, 0.62], [x, 0.56, 0.3], 0.012, P.wood);
    for (let i = 1; i < 7; i++) box(s, [0.17, 0.018, 0.035], [-0.22, i * 0.07, 0.62 - i * 0.04], P.wood);
  });
}

/**
 * Round pod station on a single flared pedestal, with a ring window, candy-striped base, conical
 * roof and a curved run of steps.
 * @returns model, footprint about 0.85 x 1.0
 */
export function lifeguardTowerPod(): CoastModel {
  return model((s) => {
    s.add(cyl(0.12, 0.23, 0.45, 10), stripes(P.red, P.white, 10), { pos: [0, 0.225, 0] });
    s.add(cyl(0.42, 0.14, 0.14, 12), P.white, { pos: [0, 0.52, 0] });
    s.add(cyl(0.34, 0.3, 0.16, 12), P.coral, { pos: [0, 0.67, 0] });
    s.add(cyl(0.33, 0.33, 0.16, 12), P.window, { pos: [0, 0.83, 0] });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      bar(s, [Math.cos(a) * 0.34, 0.74, Math.sin(a) * 0.34], [Math.cos(a) * 0.34, 0.92, Math.sin(a) * 0.34], 0.012, P.white);
      bar(s, [Math.cos(a) * 0.41, 0.58, Math.sin(a) * 0.41], [Math.cos(a) * 0.41, 0.72, Math.sin(a) * 0.41], 0.008, P.navy);
    }
    s.add(new THREE.TorusGeometry(0.41, 0.01, 4, 16), P.navy, { pos: [0, 0.72, 0], rot: [Math.PI / 2, 0, 0] });
    s.add(cyl(0.08, 0.5, 0.18, 12), stripes(P.sea, P.white, 12), { pos: [0, 1.0, 0] });
    s.add(sphere(0.05, 8, 6), P.red, { pos: [0, 1.11, 0] });
    mast(s, 0, 1.12, 0, P.yellow);
    for (let i = 0; i < 7; i++) {
      const a = 2.0 + i * 0.17;
      box(s, [0.2, 0.025, 0.09], [Math.cos(a) * 0.47, 0.49 - i * 0.07, Math.sin(a) * 0.47], P.white, [0, -a, 0]);
      bar(s, [Math.cos(a) * 0.53, 0, Math.sin(a) * 0.53], [Math.cos(a) * 0.53, 0.49 - i * 0.07, Math.sin(a) * 0.53], 0.012, P.shade);
      bar(s, [Math.cos(a) * 0.55, 0.64 - i * 0.07, Math.sin(a) * 0.55], [Math.cos(a) * 0.55, 0.49 - i * 0.07, Math.sin(a) * 0.55], 0.008, P.red);
    }
  });
}

/* ------------------------------------------------------------------ harbour */

/**
 * A boat hull pointing toward +x, sitting on y = 0.
 * @param b - baker
 * @param x - centre x
 * @param z - centre z
 * @param len - length
 * @param color - paint
 * @param motion - bob
 */
function hull(b: Baker, x: number, z: number, len: number, color: string, motion: Motion): void {
  const w = len * 0.3;
  box(b, [len * 0.66, 0.09, w], [x - len * 0.08, 0.05, z], color, [0, 0, 0], motion);
  const bow = new THREE.CylinderGeometry(0, w / 2, len * 0.3, 4);
  bow.rotateZ(-Math.PI / 2);
  bow.scale(1, 0.09 / (w * 0.707), 1.414);
  b.add(bow, color, { pos: [x + len * 0.4, 0.05, z] }, motion);
  box(b, [len * 0.68, 0.018, w * 1.04], [x - len * 0.08, 0.102, z], P.white, [0, 0, 0], motion);
}

/**
 * Marina: a timber pier running toward -x with finger jetties and five different craft (sloop,
 * catamaran, motor cruiser, striped-sail dinghy, moored yacht with furled sail). Base is the
 * water line.
 * @returns model, footprint about 2.5 x 2.0, deck end at +x to meet the shore
 */
export function marinaPier(): CoastModel {
  return model((s) => {
    for (let i = 0; i < 16; i++) box(s, [0.135, 0.035, 0.34], [1.15 - i * 0.145, 0.15, 0], i % 2 ? P.wood : P.woodDark);
    for (const x of [1.15, 0.6, 0.05, -0.5, -1.0]) for (const z of [-0.18, 0.18]) s.add(cyl(0.028, 0.028, 0.28, 5), P.timber, { pos: [x, 0.11, z] });
    for (const x of [0.55, -0.45]) for (const sd of [-1, 1]) box(s, [0.14, 0.03, 0.55], [x, 0.14, sd * 0.43], P.wood);
    for (const x of [0.9, 0.05, -0.95]) s.add(cyl(0.03, 0.04, 0.07, 6), P.navy, { pos: [x, 0.2, 0.13] });
    // Sloop with main and jib.
    const a: Motion = { bob: 0.018 };
    hull(s, 0.05, 0.55, 0.66, P.navy, a);
    bar(s, [0.05, 0.1, 0.55], [0.05, 0.95, 0.55], 0.01, P.shade, a);
    tri(s, [0.03, 0.22, 0.55], [-0.3, 0.22, 0.55], [0.03, 0.92, 0.55], P.white, a);
    tri(s, [0.07, 0.2, 0.55], [0.38, 0.17, 0.55], [0.07, 0.78, 0.55], P.coral, a);
    // Catamaran: twin hulls, net deck, tall blue-tipped sail.
    const b: Motion = { bob: 0.014 };
    for (const dz of [-0.12, 0.12]) hull(s, -0.95, 0.66 + dz, 0.56, P.white, b);
    box(s, [0.26, 0.025, 0.22], [-1.0, 0.115, 0.66], P.sea, [0, 0, 0], b);
    bar(s, [-0.92, 0.1, 0.66], [-0.92, 0.86, 0.66], 0.01, P.metal, b);
    tri(s, [-0.93, 0.22, 0.66], [-1.22, 0.24, 0.66], [-0.93, 0.62, 0.66], P.white, b);
    tri(s, [-0.93, 0.62, 0.66], [-1.09, 0.45, 0.66], [-0.93, 0.84, 0.66], P.blue, b);
    // Motor cruiser.
    const c: Motion = { bob: 0.012 };
    hull(s, 0.05, -0.55, 0.78, P.white, c);
    box(s, [0.3, 0.11, 0.18], [-0.03, 0.165, -0.55], P.white, [0, 0, 0], c);
    box(s, [0.31, 0.045, 0.19], [-0.03, 0.18, -0.55], P.window, [0, 0, 0], c);
    box(s, [0.16, 0.07, 0.14], [-0.1, 0.255, -0.55], P.shade, [0, 0, 0], c);
    box(s, [0.52, 0.025, 0.244], [-0.02, 0.06, -0.55], P.red, [0, 0, 0], c);
    // Dinghy with a striped sail.
    const d: Motion = { bob: 0.025 };
    hull(s, -0.95, -0.55, 0.44, P.yellow, d);
    bar(s, [-0.95, 0.1, -0.55], [-0.95, 0.7, -0.55], 0.008, P.woodDark, d);
    for (let i = 0; i < 4; i++) {
      const y0 = 0.2 + i * 0.12;
      const w0 = 0.3 * (1 - i / 4);
      const w1 = 0.3 * (1 - (i + 1) / 4);
      const col = i % 2 ? P.white : P.red;
      tri(s, [-0.94, y0, -0.55], [-0.94 + w0, y0, -0.55], [-0.94, y0 + 0.12, -0.55], col, d);
      if (w1 > 0) tri(s, [-0.94 + w0, y0, -0.55], [-0.94 + w1, y0 + 0.12, -0.55], [-0.94, y0 + 0.12, -0.55], col, d);
    }
    // Moored yacht at the head of the pier, sail furled on the boom.
    const e: Motion = { bob: 0.01 };
    hull(s, 0.95, 0.5, 0.55, P.sea, e);
    bar(s, [0.95, 0.1, 0.5], [0.95, 0.82, 0.5], 0.01, P.shade, e);
    bar(s, [0.95, 0.24, 0.5], [0.68, 0.24, 0.5], 0.028, P.blue, e);
    tri(s, [0.95, 0.82, 0.5], [0.95, 0.74, 0.5], [1.07, 0.78, 0.5], P.orange, e);
  });
}

/**
 * Harbour lighthouse on a rock mole: banded white tower, railed gallery, glowing lantern.
 * @returns model, footprint about 0.95 x 0.95, about 1.9 tall
 */
export function lighthouse(): CoastModel {
  return model((s, g) => {
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      s.add(new THREE.DodecahedronGeometry(0.14 + (i % 3) * 0.02, 0), i % 2 ? P.rock : P.rockDark, { pos: [Math.cos(a) * 0.33, 0.07, Math.sin(a) * 0.33], rot: [i, i * 2, 0], scale: [1, 0.75, 1] });
    }
    s.add(cyl(0.34, 0.38, 0.18, 10), P.stone, { pos: [0, 0.12, 0] });
    for (let i = 0; i < 5; i++) {
      const r0 = 0.24 - i * 0.022;
      s.add(cyl(r0 - 0.022, r0, 0.22, 12), i % 2 ? P.red : P.white, { pos: [0, 0.32 + i * 0.22, 0] });
    }
    box(s, [0.09, 0.14, 0.03], [0, 0.28, 0.235], P.navy);
    for (const [y, r] of [[0.66, 0.205], [1.1, 0.16]] as const) box(s, [0.05, 0.07, 0.02], [0, y, r], P.window);
    s.add(cyl(0.21, 0.17, 0.05, 12), P.navy, { pos: [0, 1.33, 0] });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      bar(s, [Math.cos(a) * 0.19, 1.35, Math.sin(a) * 0.19], [Math.cos(a) * 0.19, 1.45, Math.sin(a) * 0.19], 0.007, P.navy);
    }
    s.add(new THREE.TorusGeometry(0.19, 0.008, 4, 14), P.navy, { pos: [0, 1.45, 0], rot: [Math.PI / 2, 0, 0] });
    g.add(cyl(0.095, 0.095, 0.17, 10), P.glow, { pos: [0, 1.44, 0] });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      bar(s, [Math.cos(a) * 0.1, 1.35, Math.sin(a) * 0.1], [Math.cos(a) * 0.1, 1.54, Math.sin(a) * 0.1], 0.01, P.navy);
    }
    s.add(dome(0.14, 10), P.red, { pos: [0, 1.53, 0] });
    bar(s, [0, 1.65, 0], [0, 1.82, 0], 0.008, P.navy);
  });
}

/**
 * Old port sea wall: coursed limestone with battlements, an arched gate with open timber doors,
 * a square watch turret, a cannon and mooring bollards.
 * @returns model, footprint about 2.5 x 0.65, spanning x, gate centred
 */
export function portWallGate(): CoastModel {
  return model((s) => {
    const tones = [P.stone, P.stoneLight, P.stone, P.stoneDark];
    let n = 0;
    // Coursed blocks either side of the opening.
    for (let row = 0; row < 5; row++) {
      for (const [from, to] of [[-1.2, -0.3], [0.3, 0.95]] as const) {
        let x = from;
        while (x < to - 0.01) {
          const w = Math.min(to - x, x === from && row % 2 ? 0.11 : 0.23);
          box(s, [w - 0.008, 0.12, 0.26], [x + w / 2, 0.062 + row * 0.125, 0], tones[(n++ * 7 + row) % tones.length]!);
          x += w;
        }
      }
    }
    // Voussoirs of the arch and the wall above it.
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI;
      box(s, [0.13, 0.11, 0.3], [Math.cos(a) * 0.32, 0.38 + Math.sin(a) * 0.3, 0], i % 2 ? P.stoneLight : P.stoneDark, [0, 0, a - Math.PI / 2]);
    }
    box(s, [0.66, 0.1, 0.24], [0, 0.76, 0], P.stone);
    for (const sd of [-1, 1]) box(s, [0.14, 0.17, 0.24], [sd * 0.26, 0.625, 0], P.stone);
    box(s, [2.2, 0.05, 0.31], [-0.12, 0.83, 0], P.stoneLight);
    for (let x = -1.15; x < 0.95; x += 0.23) box(s, [0.12, 0.11, 0.1], [x, 0.91, 0.09], P.stone);
    // Doors swung outward.
    for (const sd of [-1, 1]) {
      box(s, [0.035, 0.48, 0.27], [sd * 0.29, 0.24, 0.17], bands(P.woodDark, P.timber, 0.067, 'z'), [0, sd * 0.3, 0]);
      for (const y of [0.12, 0.36]) box(s, [0.045, 0.025, 0.27], [sd * 0.29, y, 0.17], P.dark, [0, sd * 0.3, 0]);
    }
    // Watch turret at the sea end.
    s.add(rbox(0.38, 1.05, 0.4, 0.015), P.stone, { pos: [1.12, 0.525, 0] });
    box(s, [0.44, 0.06, 0.46], [1.12, 1.07, 0], P.stoneLight);
    for (const x of [-0.16, 0.16]) for (const z of [-0.17, 0.17]) box(s, [0.11, 0.11, 0.11], [1.12 + x, 1.15, z], P.stoneDark);
    box(s, [0.05, 0.16, 0.02], [1.12, 0.74, 0.205], P.navy);
    bar(s, [1.12, 1.1, 0], [1.12, 1.55, 0], 0.01, P.metal);
    tri(s, [1.13, 1.54, 0], [1.13, 1.4, 0], [1.36, 1.47, 0], P.sea, { sway: 0.04 });
    // Cannon on a little carriage, bollards on the quay.
    box(s, [0.14, 0.07, 0.14], [-0.82, 0.05, 0.27], P.woodDark);
    s.add(cyl(0.035, 0.05, 0.28, 8), P.dark, { pos: [-0.82, 0.12, 0.31], rot: [Math.PI / 2 - 0.12, 0, 0] });
    for (const x of [-0.9, -0.74]) s.add(cyl(0.045, 0.045, 0.03, 8), P.timber, { pos: [x, 0.045, 0.3], rot: [0, 0, Math.PI / 2] });
    for (const x of [0.5, 0.75]) s.add(cyl(0.028, 0.04, 0.1, 6), P.navy, { pos: [x, 0.05, 0.3] });
  });
}

/* ------------------------------------------------------------------ beach sport */

/**
 * Beach volleyball court with blue lines, a mesh net, four players, a ball and an umpire chair.
 * @returns model, footprint about 1.45 x 1.5
 */
export function volleyCourt(): CoastModel {
  return model((s) => {
    box(s, [1.1, 0.008, 1.42], [0, 0.004, 0], P.stoneLight);
    for (const x of [-0.55, 0.55]) box(s, [0.025, 0.012, 1.42], [x, 0.012, 0], P.blue);
    for (const z of [-0.71, 0.71]) box(s, [1.12, 0.012, 0.025], [0, 0.012, z], P.blue);
    for (const x of [-0.62, 0.62]) {
      bar(s, [x, 0, 0], [x, 0.55, 0], 0.022, P.navy);
      s.add(cyl(0.035, 0.035, 0.18, 6), P.yellow, { pos: [x, 0.1, 0] });
    }
    for (const y of [0.34, 0.41]) box(s, [1.24, 0.009, 0.009], [0, y, 0], P.dark);
    box(s, [1.24, 0.035, 0.012], [0, 0.49, 0], P.white);
    for (let i = -7; i <= 7; i++) box(s, [0.007, 0.18, 0.007], [i * 0.08, 0.4, 0], P.dark);
    person(s, -0.25, 0, 0.35, P.red, -1);
    person(s, 0.28, 0, 0.52, P.red);
    person(s, 0.12, 0.07, -0.18, P.navy, 1, { bob: 0.035 });
    person(s, -0.22, 0, -0.5, P.navy);
    s.add(sphere(0.055, 8, 6), bands(P.yellow, P.white, 0.035, 'y'), { pos: [0.22, 0.68, -0.08] }, { bob: 0.08 });
    for (const x of [0.7, 0.82]) bar(s, [x, 0, -0.06], [0.76, 0.42, 0], 0.01, P.woodDark);
    box(s, [0.11, 0.025, 0.11], [0.76, 0.42, 0], P.white);
  });
}

/**
 * Two matkot players mid-rally with wooden paddles and a ball, towel and bag beside them.
 * @returns model, footprint about 1.0 x 0.55
 */
export function matkotPlayers(): CoastModel {
  return model((s) => {
    for (const sd of [-1, 1]) {
      const x = sd * 0.34;
      person(s, x, 0, 0, sd < 0 ? P.sea : P.coral, -sd);
      s.add(cyl(0.065, 0.065, 0.014, 10), P.wood, { pos: [x - sd * 0.14, 0.345, 0.02], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1.15] });
      bar(s, [x - sd * 0.105, 0.305, 0.02], [x - sd * 0.13, 0.33, 0.02], 0.012, P.woodDark);
    }
    s.add(sphere(0.026, 6, 4), P.dark, { pos: [0.05, 0.37, 0.02] }, { bob: 0.04 });
    box(s, [0.18, 0.012, 0.3], [-0.05, 0.007, -0.22], bands(P.yellow, P.white, 0.06, 'z'), [0, 0.5, 0]);
    s.add(rbox(0.11, 0.08, 0.08, 0.03), P.red, { pos: [0.16, 0.04, -0.2] });
  });
}

/**
 * Surf corner: a timber rack of boards, a board stuck in the sand and a surfer walking with one.
 * @returns model, footprint about 1.1 x 0.55
 */
export function surfRack(): CoastModel {
  return model((s) => {
    for (const x of [-0.42, 0.14]) bar(s, [x, 0, -0.08], [x, 0.36, -0.08], 0.022, P.woodDark);
    for (const y of [0.14, 0.33]) bar(s, [-0.45, y, -0.08], [0.17, y, -0.08], 0.016, P.wood);
    const decks: Paint[] = [P.sea, bands(P.coral, P.white, 0.11, 'y'), P.yellow, bands(P.navy, P.white, 0.16, 'y')];
    decks.forEach((d, i) => board(s, [-0.35 + i * 0.14, 0.22 + (i % 2) * 0.02, -0.04], d, [Math.PI / 2 - 0.12, Math.PI / 2, 0]));
    board(s, [0.3, 0.17, 0.12], P.red, [Math.PI / 2, Math.PI / 2 - 0.15, 0]);
    person(s, 0.5, 0, 0.08, P.navy, -1);
    board(s, [0.46, 0.22, 0.13], P.white, [0, 0, 0.1]);
  });
}

/**
 * Two surfers on a curling wave and a paddle boarder behind, all bobbing. Base is the water line.
 * @returns model, footprint about 1.3 x 0.9
 */
export function surfersWave(): CoastModel {
  return model((s) => {
    const swell: Motion = { bob: 0.03 };
    const curl = new THREE.CylinderGeometry(0.09, 0.09, 1.1, 8, 1, true, 0, Math.PI * 1.2);
    curl.rotateZ(Math.PI / 2);
    s.add(curl, P.sea, { pos: [0, 0.02, -0.02] }, swell);
    box(s, [1.14, 0.035, 0.06], [0, 0.1, 0.02], P.white, [0, 0, 0], swell);
    for (let i = 0; i < 6; i++) s.add(sphere(0.04, 5, 4), P.white, { pos: [-0.5 + i * 0.2, 0.03, 0.13 + (i % 2) * 0.05] }, swell);
    board(s, [-0.28, 0.15, 0.04], P.yellow, [0, 0.3, 0.2], swell);
    person(s, -0.28, 0.14, 0.04, P.red, 1, swell);
    board(s, [0.3, 0.1, 0.2], P.coral, [0, -0.25, -0.12], swell);
    person(s, 0.3, 0.09, 0.2, P.navy, -1, swell);
    const calm: Motion = { bob: 0.012 };
    board(s, [0.05, 0.02, -0.42], P.white, [0, 0, 0], calm);
    person(s, 0.02, 0.03, -0.42, P.orange, 0, calm);
    bar(s, [0.13, 0.02, -0.38], [0.11, 0.4, -0.4], 0.009, P.woodDark, calm);
  });
}

/* ------------------------------------------------------------------ kiosks */

/**
 * The old boulevard kiosk: octagonal, green, with shutters open onto counters, a wide eave and a
 * domed cap; stools around it.
 * @returns model, footprint about 0.9 x 0.9
 */
export function coffeeKiosk(): CoastModel {
  return model((s, g) => {
    s.add(cyl(0.36, 0.38, 0.05, 8), P.stoneLight, { pos: [0, 0.025, 0] });
    s.add(cyl(0.24, 0.24, 0.22, 8), P.green, { pos: [0, 0.16, 0] });
    s.add(cyl(0.29, 0.29, 0.03, 8), P.white, { pos: [0, 0.285, 0] });
    s.add(cyl(0.2, 0.2, 0.2, 8), P.window, { pos: [0, 0.39, 0] });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      bar(s, [Math.sin(a) * 0.22, 0.28, Math.cos(a) * 0.22], [Math.sin(a) * 0.22, 0.5, Math.cos(a) * 0.22], 0.018, P.green);
    }
    s.add(cyl(0.36, 0.38, 0.045, 8), P.white, { pos: [0, 0.515, 0] });
    s.add(cyl(0.2, 0.36, 0.1, 8), P.green, { pos: [0, 0.585, 0] });
    s.add(dome(0.19, 8), P.green, { pos: [0, 0.63, 0] });
    s.add(sphere(0.04, 6, 5), P.yellow, { pos: [0, 0.85, 0] });
    for (let i = -2; i <= 2; i++) g.add(sphere(0.018, 5, 4), P.glow, { pos: [i * 0.09, 0.47, 0.31 - Math.abs(i) * 0.02] });
    for (const x of [-0.06, 0.06]) s.add(cyl(0.022, 0.016, 0.04, 6), P.red, { pos: [x, 0.32, 0.25] });
    for (const x of [-0.3, 0.3]) {
      bar(s, [x, 0, 0.3], [x, 0.14, 0.3], 0.012, P.navy);
      s.add(cyl(0.05, 0.05, 0.025, 8), P.red, { pos: [x, 0.15, 0.3] });
    }
  });
}

/**
 * Fresh juice stand: coral booth, striped awning, fruit crates and a giant orange with a straw.
 * @returns model, footprint about 0.95 x 0.7
 */
export function juiceKiosk(): CoastModel {
  return model((s) => {
    s.add(rbox(0.62, 0.26, 0.36, 0.03), P.coral, { pos: [0, 0.13, 0] });
    box(s, [0.68, 0.03, 0.42], [0, 0.275, 0.01], P.white);
    box(s, [0.6, 0.34, 0.06], [0, 0.45, -0.15], P.yellow);
    for (const x of [-0.29, 0.29]) bar(s, [x, 0.28, 0.16], [x, 0.62, 0.16], 0.012, P.white);
    box(s, [0.74, 0.03, 0.44], [0, 0.63, 0.04], bands(P.orange, P.white, 0.0925, 'x'), [0.16, 0, 0]);
    for (let i = 0; i < 8; i++) tri(s, [-0.37 + i * 0.0925, 0.6, 0.263], [-0.3238 + i * 0.0925, 0.53, 0.263], [-0.2775 + i * 0.0925, 0.6, 0.263], i % 2 ? P.white : P.orange);
    s.add(sphere(0.17, 12, 9), P.orange, { pos: [-0.08, 0.81, -0.05] });
    bar(s, [-0.04, 0.93, -0.03], [0.14, 1.12, 0], 0.018, P.red);
    box(s, [0.11, 0.015, 0.06], [-0.13, 0.98, -0.05], P.green, [0, 0, 0.4]);
    const fruit = [P.orange, P.yellow, P.red, P.green];
    for (let i = 0; i < 7; i++) s.add(sphere(0.036, 6, 5), fruit[i % 4]!, { pos: [-0.24 + i * 0.075, 0.325, 0.12] });
    box(s, [0.18, 0.11, 0.17], [0.43, 0.055, 0.13], P.wood);
    for (const [x, z] of [[0.39, 0.1], [0.47, 0.11], [0.43, 0.17]] as const) s.add(sphere(0.042, 6, 5), P.orange, { pos: [x, 0.13, z] });
  });
}

/**
 * Ice-cream cart: a pastel freezer on spoked wheels under a scalloped parasol, with a giant cone.
 * @returns model, footprint about 0.8 x 0.55
 */
export function iceCreamCart(): CoastModel {
  return model((s) => {
    s.add(rbox(0.46, 0.2, 0.26, 0.05), P.sea, { pos: [0, 0.2, 0] });
    box(s, [0.47, 0.035, 0.265], [0, 0.2, 0], P.white);
    for (const x of [-0.12, 0, 0.12]) s.add(cyl(0.045, 0.045, 0.02, 8), P.metal, { pos: [x, 0.31, 0] });
    for (const x of [-0.15, 0.15]) {
      s.add(new THREE.TorusGeometry(0.085, 0.015, 4, 10), P.navy, { pos: [x, 0.1, 0.145] });
      for (const a of [0, Math.PI / 2]) box(s, [0.16, 0.008, 0.008], [x, 0.1, 0.145], P.metal, [0, 0, a]);
    }
    bar(s, [0.23, 0.22, 0], [0.36, 0.34, 0], 0.012, P.navy);
    bar(s, [-0.17, 0.28, -0.05], [-0.17, 0.66, -0.05], 0.01, P.metal);
    s.add(cyl(0.02, 0.34, 0.13, 12), stripes(P.coral, P.white, 12, -0.17, -0.05), { pos: [-0.17, 0.71, -0.05] }, { sway: 0.015 });
    s.add(cyl(0.065, 0.006, 0.2, 8), P.stone, { pos: [0.16, 0.42, 0] });
    s.add(sphere(0.07, 8, 6), P.coral, { pos: [0.16, 0.54, 0] });
    s.add(sphere(0.055, 8, 6), P.white, { pos: [0.16, 0.62, 0] });
    s.add(sphere(0.022, 5, 4), P.red, { pos: [0.16, 0.68, 0] });
    person(s, 0.4, 0, -0.02, P.white);
  });
}

/* ------------------------------------------------------------------ promenade */

/**
 * Promenade pergola: a wave-shaped slatted roof on slim posts over a timber deck with benches.
 * Runs along x; turn it to follow the shore.
 * @returns model, footprint about 1.6 x 0.7
 */
export function pergola(): CoastModel {
  return model((s) => {
    for (let i = 0; i < 8; i++) box(s, [0.195, 0.025, 0.6], [-0.7 + i * 0.2, 0.015, 0], i % 2 ? P.wood : '#C8976A');
    const wave = (x: number): number => 0.62 + Math.sin(x * 4) * 0.08;
    for (const x of [-0.7, -0.23, 0.23, 0.7]) for (const z of [-0.24, 0.24]) bar(s, [x, 0, z], [x, wave(x), z], 0.016, P.white);
    for (const z of [-0.24, 0.24]) {
      for (let i = 0; i < 12; i++) {
        const x0 = -0.78 + i * 0.13;
        bar(s, [x0, wave(x0), z], [x0 + 0.13, wave(x0 + 0.13), z], 0.018, P.white);
      }
    }
    for (let i = 0; i <= 14; i++) {
      const x = -0.76 + i * 0.108;
      box(s, [0.048, 0.022, 0.66], [x, wave(x) + 0.028, 0], P.woodDark);
    }
    for (const x of [-0.45, 0.45]) {
      box(s, [0.34, 0.03, 0.12], [x, 0.13, -0.1], P.wood);
      box(s, [0.34, 0.08, 0.02], [x, 0.2, -0.17], P.wood);
      for (const dx of [-0.13, 0.13]) box(s, [0.02, 0.1, 0.1], [x + dx, 0.075, -0.1], P.navy);
    }
    person(s, 0.02, 0.03, 0.08, P.coral);
  });
}

/**
 * Beach outdoor gym on a rubber mat: stepped pull-up bars, parallel bars, a sit-up bench, an air
 * walker and two people training.
 * @returns model, footprint about 1.4 x 0.9
 */
export function outdoorGym(): CoastModel {
  return model((s) => {
    box(s, [1.36, 0.02, 0.86], [0, 0.01, 0], '#3E6F8E');
    for (const [x, h] of [[-0.62, 0.6], [-0.32, 0.6], [-0.02, 0.46]] as const) bar(s, [x, 0, -0.28], [x, h, -0.28], 0.022, P.yellow);
    bar(s, [-0.62, 0.57, -0.28], [-0.32, 0.57, -0.28], 0.012, P.metal);
    bar(s, [-0.32, 0.43, -0.28], [-0.02, 0.43, -0.28], 0.012, P.metal);
    person(s, -0.47, 0.27, -0.28, P.red, 1, { bob: 0.04 });
    for (const z of [0.1, 0.3]) {
      bar(s, [-0.6, 0.27, z], [-0.12, 0.27, z], 0.016, P.metal);
      for (const x of [-0.54, -0.18]) bar(s, [x, 0, z], [x, 0.27, z], 0.018, P.navy);
    }
    box(s, [0.36, 0.035, 0.12], [0.34, 0.14, 0.24], P.orange, [0, 0, 0.22]);
    for (const x of [0.2, 0.48]) bar(s, [x, 0, 0.24], [x, x < 0.3 ? 0.11 : 0.17, 0.24], 0.016, P.navy);
    bar(s, [0.25, 0, -0.18], [0.25, 0.4, -0.18], 0.022, P.orange);
    bar(s, [0.53, 0, -0.18], [0.53, 0.4, -0.18], 0.022, P.orange);
    bar(s, [0.25, 0.39, -0.18], [0.53, 0.39, -0.18], 0.014, P.metal);
    for (const [x, sw] of [[0.33, -0.09], [0.45, 0.09]] as const) {
      bar(s, [x, 0.39, -0.16], [x + sw, 0.09, -0.16], 0.01, P.metal);
      box(s, [0.11, 0.02, 0.06], [x + sw, 0.08, -0.16], P.dark);
    }
    person(s, 0.57, 0.02, 0.1, P.sea, 1);
    s.add(sphere(0.055, 8, 6), P.red, { pos: [0.05, 0.075, 0.08] });
  });
}

/**
 * A bicycle or kick scooter standing with its length along z.
 * @param b - baker
 * @param x - x
 * @param color - frame paint
 * @param scooter - scooter instead of bike
 */
function cycle(b: Baker, x: number, color: string, scooter: boolean): void {
  const r = scooter ? 0.035 : 0.075;
  const reach = scooter ? 0.11 : 0.12;
  for (const z of [-reach, reach]) b.add(new THREE.TorusGeometry(r, 0.012, 3, 10), P.dark, { pos: [x, r + 0.012, z], rot: [0, Math.PI / 2, 0] });
  const y = r + 0.012;
  if (scooter) {
    box(b, [0.055, 0.022, 0.2], [x, y + 0.005, 0], color);
    bar(b, [x, y, reach], [x, 0.3, reach - 0.035], 0.011, color);
    bar(b, [x - 0.055, 0.3, reach - 0.035], [x + 0.055, 0.3, reach - 0.035], 0.01, P.dark);
    return;
  }
  const crank: V3 = [x, y, 0];
  const seat: V3 = [x, 0.2, -0.045];
  const head: V3 = [x, 0.2, 0.075];
  const rear: V3 = [x, y, -reach];
  for (const [p, q] of [[crank, seat], [crank, head], [seat, head], [rear, crank], [rear, seat], [head, [x, y, reach] as V3]] as const) bar(b, p, q, 0.009, color);
  box(b, [0.03, 0.018, 0.065], [x, 0.215, -0.05], P.dark);
  bar(b, head, [x, 0.25, 0.07], 0.008, P.metal);
  bar(b, [x - 0.055, 0.25, 0.07], [x + 0.055, 0.25, 0.07], 0.009, P.dark);
}

/**
 * Parked bikes and e-scooters at hoop racks, with one delivery box.
 * @returns model, footprint about 1.0 x 0.4
 */
export function bikeCluster(): CoastModel {
  return model((s) => {
    cycle(s, -0.42, P.red, false);
    cycle(s, -0.28, P.sea, false);
    cycle(s, -0.14, P.yellow, false);
    cycle(s, 0.04, P.green, false);
    box(s, [0.11, 0.1, 0.1], [0.04, 0.26, -0.12], P.orange);
    cycle(s, 0.22, '#7ED957', true);
    cycle(s, 0.34, '#7ED957', true);
    cycle(s, 0.46, P.blue, true);
    for (const x of [-0.35, -0.05]) {
      for (const dx of [-0.035, 0.035]) bar(s, [x + dx, 0, 0.14], [x + dx, 0.16, 0.14], 0.009, P.metal);
      bar(s, [x - 0.035, 0.16, 0.14], [x + 0.035, 0.16, 0.14], 0.009, P.metal);
    }
  });
}

/** Every landmark with its footprint in world units (width x, depth z), for placement. */
export const COAST_LANDMARKS = {
  lifeguardTowerPortrait: { build: lifeguardTowerPortrait, w: 0.82, d: 1.25 },
  lifeguardTowerStairs: { build: lifeguardTowerStairs, w: 1.4, d: 0.66 },
  lifeguardTowerMonster: { build: lifeguardTowerMonster, w: 0.85, d: 1.1 },
  lifeguardTowerPod: { build: lifeguardTowerPod, w: 1.1, d: 1.05 },
  marinaPier: { build: marinaPier, w: 2.5, d: 1.65 },
  lighthouse: { build: lighthouse, w: 0.95, d: 0.95 },
  portWallGate: { build: portWallGate, w: 2.55, d: 0.65 },
  volleyCourt: { build: volleyCourt, w: 1.45, d: 1.5 },
  matkotPlayers: { build: matkotPlayers, w: 1.0, d: 0.55 },
  surfRack: { build: surfRack, w: 1.12, d: 0.3 },
  surfersWave: { build: surfersWave, w: 1.2, d: 0.75 },
  coffeeKiosk: { build: coffeeKiosk, w: 0.8, d: 0.8 },
  juiceKiosk: { build: juiceKiosk, w: 0.9, d: 0.5 },
  iceCreamCart: { build: iceCreamCart, w: 1.05, d: 0.7 },
  pergola: { build: pergola, w: 1.65, d: 0.7 },
  outdoorGym: { build: outdoorGym, w: 1.36, d: 0.86 },
  bikeCluster: { build: bikeCluster, w: 1.0, d: 0.4 },
} as const;
