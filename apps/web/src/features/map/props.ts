import * as THREE from 'three';
import { cyl, decoRandom, dome, rbox, sphere } from '../../rendering/models/build';
import { Baker, bands, stripes } from './bake';
import type { Motion, Paint } from './bake';
import { REGION, STOPS, WATER_Y, heightAt, regionSpans } from './mapLayout';
import type { MapSlot } from './mapLayout';
import { ROAD_WIDTH } from './terrain';
import type { Island } from './terrain';

/**
 * Props of the map, modelled procedurally and baked per region into three geometries (solid,
 * glow, halo). Density is the point: every patch of ground gets something, at several scales,
 * while the whole map stays at a handful of draw calls.
 */

/** A prop split by material. Solid uses propMat; glow and halo are optional light parts. */
interface PropModel {
  solid: THREE.BufferGeometry;
  glow?: THREE.BufferGeometry;
  halo?: THREE.BufferGeometry;
}

/** Baked geometry of one region (or of the shared extras). */
export interface RegionBake {
  solid: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  halo: THREE.BufferGeometry;
}

/** Camera pitch the halos are tilted to face (matches the map camera). */
const HALO_TILT = -(56 * Math.PI) / 180;

const C = {
  trunk: '#8A5530',
  trunkDark: '#6E4024',
  leaf: ['#3FBF4A', '#5DD35A', '#2FAE55', '#7BE05A'],
  blossom: '#FF8FC0',
  orange: '#FFA23A',
  white: '#FFFFFF',
  navy: '#2D3561',
  wood: '#D68443',
  woodDark: '#9C5A2B',
  stone: '#E7E2FF',
  rock: ['#B9B4D8', '#A39DC9', '#CFC9EA'],
  glass: '#5CC8FF',
  glassDark: '#3A9BEA',
  bulb: '#FFF1A8',
  lantern: ['#FF4D4D', '#FF8A2B', '#FFC93D'],
  water: '#5FD8FF',
  sail: '#FFFFFF',
  car: ['#FF4D5E', '#2F7BFF', '#FFC23D', '#29C27F', '#FF8A3D', '#B66BFF'],
  candy: ['#FF4FA0', '#FFCB3D', '#2EC5E6', '#7BE05A', '#B66BFF', '#FF7A45'],
} as const;

/**
 * Pick from a list.
 * @param list - options
 * @param r - random in [0, 1)
 * @returns one option
 */
function pick<T>(list: readonly T[], r: number): T {
  return list[Math.floor(r * list.length) % list.length]!;
}

/**
 * Build a prop from three bakers.
 * @param fn - fills solid, glow and halo bakers
 * @returns the prop model
 */
function model(fn: (s: Baker, g: Baker, h: Baker) => void): PropModel {
  const s = new Baker();
  const g = new Baker();
  const h = new Baker();
  fn(s, g, h);
  return { solid: s.build(), glow: g.empty ? undefined : g.build(), halo: h.empty ? undefined : h.build() };
}

/**
 * Camera-facing glow quad around a light.
 * @param h - halo baker
 * @param color - light color
 * @param pos - centre
 * @param size - quad side
 * @param motion - matches the light's motion
 */
function halo(h: Baker, color: string, pos: [number, number, number], size: number, motion: Motion = {}): void {
  const q = new THREE.PlaneGeometry(size, size);
  q.rotateX(HALO_TILT);
  h.add(q, color, { pos }, motion);
}

// --- Prop models (base on y = 0, about one world unit is a small building) -----------------

/**
 * Round broadleaf tree: three overlapping crowns, lighter on top.
 * @param leaf - crown color
 * @param light - highlight crown color
 * @returns model
 */
function treeRound(leaf: string, light: string): PropModel {
  return model((s) => {
    const sway: Motion = { sway: 0.035 };
    s.add(cyl(0.05, 0.075, 0.36, 6), C.trunk, { pos: [0, 0.18, 0] });
    s.add(sphere(0.3, 9, 7), leaf, { pos: [0, 0.56, 0] }, sway);
    s.add(sphere(0.21, 8, 6), light, { pos: [0.13, 0.74, 0.06] }, sway);
    s.add(sphere(0.19, 8, 6), leaf, { pos: [-0.16, 0.66, -0.06] }, sway);
  });
}

/**
 * Pine: stacked cones.
 * @param leaf - color
 * @returns model
 */
function treePine(leaf: string): PropModel {
  return model((s) => {
    const sway: Motion = { sway: 0.03 };
    s.add(cyl(0.04, 0.06, 0.26, 6), C.trunkDark, { pos: [0, 0.13, 0] });
    s.add(cyl(0.02, 0.3, 0.38, 8), leaf, { pos: [0, 0.42, 0] }, sway);
    s.add(cyl(0.02, 0.23, 0.32, 8), leaf, { pos: [0, 0.66, 0] }, sway);
    s.add(cyl(0, 0.15, 0.28, 8), leaf, { pos: [0, 0.88, 0] }, sway);
  });
}

/**
 * Low bush, optionally with flowers.
 * @param leaf - color
 * @param flower - flower color or null
 * @returns model
 */
function bush(leaf: string, flower: string | null): PropModel {
  return model((s) => {
    const sway: Motion = { sway: 0.04 };
    s.add(sphere(0.16, 8, 6), leaf, { pos: [0, 0.11, 0], scale: [1, 0.85, 1] }, sway);
    s.add(sphere(0.12, 8, 6), leaf, { pos: [0.15, 0.08, 0.04], scale: [1, 0.85, 1] }, sway);
    s.add(sphere(0.11, 8, 6), leaf, { pos: [-0.13, 0.08, -0.03], scale: [1, 0.85, 1] }, sway);
    if (flower) for (const [x, y, z] of [[0.05, 0.24, 0.08], [-0.1, 0.18, 0.08], [0.17, 0.17, 0.1], [-0.02, 0.2, -0.1]] as const) s.add(sphere(0.035, 6, 4), flower, { pos: [x, y, z] }, sway);
  });
}

/**
 * Flower bed: a little mound dotted with blooms.
 * @param colors - bloom colors
 * @returns model
 */
function flowers(colors: readonly string[]): PropModel {
  return model((s) => {
    s.add(dome(0.2, 8), '#4CC84A', { scale: [1, 0.35, 0.75] });
    const rnd = decoRandom(colors.length * 13);
    for (let i = 0; i < 7; i++) {
      const a = rnd() * Math.PI * 2;
      const r = rnd() * 0.15;
      s.add(sphere(0.04, 6, 4), pick(colors, rnd()), { pos: [Math.cos(a) * r, 0.07, Math.sin(a) * r * 0.7] }, { sway: 0.2 });
    }
  });
}

/**
 * Chunky rock pile.
 * @param color - rock color
 * @returns model
 */
function rocks(color: string): PropModel {
  return model((s) => {
    s.add(new THREE.DodecahedronGeometry(0.17, 0), color, { pos: [0, 0.08, 0], scale: [1, 0.7, 1] });
    s.add(new THREE.DodecahedronGeometry(0.1, 0), color, { pos: [0.17, 0.05, 0.06], scale: [1, 0.8, 1] });
  });
}

/**
 * Street lamp with a warm bulb; halos only where it is dusky (market).
 * @param withHalo - add an additive glow
 * @returns model
 */
function lamp(withHalo: boolean): PropModel {
  return model((s, g, h) => {
    s.add(cyl(0.05, 0.06, 0.05, 8), C.navy, { pos: [0, 0.025, 0] });
    s.add(cyl(0.022, 0.022, 0.72, 6), C.navy, { pos: [0, 0.38, 0] });
    s.add(cyl(0.02, 0.08, 0.06, 8), C.navy, { pos: [0, 0.8, 0] });
    g.add(sphere(0.06, 8, 6), C.bulb, { pos: [0, 0.74, 0] });
    if (withHalo) halo(h, '#FFB65C', [0, 0.74, 0], 0.7);
  });
}

/**
 * Park bench.
 * @returns model
 */
function bench(): PropModel {
  return model((s) => {
    s.add(rbox(0.42, 0.04, 0.14, 0.01), C.wood, { pos: [0, 0.13, 0] });
    s.add(rbox(0.42, 0.1, 0.03, 0.01), C.wood, { pos: [0, 0.22, -0.06] });
    for (const x of [-0.17, 0.17]) s.add(rbox(0.03, 0.13, 0.12, 0.01), C.navy, { pos: [x, 0.065, 0] });
  });
}

/**
 * Picket fence segment along x.
 * @param len - length
 * @returns model
 */
function fence(len: number): PropModel {
  return model((s) => {
    const n = Math.max(2, Math.round(len / 0.12));
    for (let i = 0; i <= n; i++) s.add(rbox(0.035, 0.2, 0.03, 0.01), C.white, { pos: [-len / 2 + (i * len) / n, 0.1, 0] });
    for (const y of [0.07, 0.15]) s.add(rbox(len, 0.03, 0.02, 0.01), C.white, { pos: [0, y, -0.02] });
  });
}

/**
 * Toy car facing +x.
 * @param color - paint
 * @returns model
 */
function car(color: string): PropModel {
  return model((s) => {
    s.add(rbox(0.5, 0.15, 0.27, 0.06), color, { pos: [0, 0.12, 0] });
    s.add(rbox(0.28, 0.13, 0.23, 0.05), '#BFEFFF', { pos: [-0.03, 0.24, 0] });
    s.add(rbox(0.29, 0.03, 0.24, 0.01), color, { pos: [-0.03, 0.31, 0] });
    for (const x of [-0.15, 0.15]) for (const z of [-0.13, 0.13]) s.add(cyl(0.06, 0.06, 0.05, 10), '#25263A', { pos: [x, 0.06, z], rot: [Math.PI / 2, 0, 0] });
    s.add(rbox(0.03, 0.04, 0.18, 0.01), '#FFF6B0', { pos: [0.25, 0.14, 0] });
  });
}

/**
 * Glass office tower: alternating glass and white floor bands, a roof garden and an antenna.
 * @param floors - number of floors
 * @param glass - glass tint
 * @param w - footprint side
 * @returns model
 */
function tower(floors: number, glass: string, w: number): PropModel {
  return model((s, g) => {
    const fh = 0.17;
    s.add(rbox(w + 0.06, 0.06, w + 0.06, 0.02), C.white, { pos: [0, 0.03, 0] });
    for (let i = 0; i < floors; i++) {
      const y = 0.06 + i * fh;
      s.add(rbox(w, fh - 0.045, w, 0.015), i % 3 === 1 ? C.glassDark : glass, { pos: [0, y + (fh - 0.045) / 2, 0] });
      s.add(rbox(w + 0.03, 0.045, w + 0.03, 0.01), C.white, { pos: [0, y + fh - 0.022, 0] });
    }
    const top = 0.06 + floors * fh;
    s.add(rbox(w * 0.7, 0.05, w * 0.7, 0.02), '#5DD35A', { pos: [0, top + 0.02, 0] });
    s.add(cyl(0.012, 0.012, 0.3, 4), C.white, { pos: [w * 0.25, top + 0.15, w * 0.2] });
    g.add(sphere(0.03, 6, 4), '#FF4D4D', { pos: [w * 0.25, top + 0.31, w * 0.2] });
  });
}

/**
 * Low office block with a window strip and a colored roof.
 * @param roof - roof color
 * @returns model
 */
function officeBlock(roof: string): PropModel {
  return model((s) => {
    s.add(rbox(0.9, 0.38, 0.6, 0.04), '#FFF3E0', { pos: [0, 0.19, 0] });
    for (const z of [-0.305, 0.305]) s.add(rbox(0.78, 0.1, 0.015, 0.005), C.glass, { pos: [0, 0.24, z] });
    s.add(rbox(0.96, 0.06, 0.66, 0.02), roof, { pos: [0, 0.41, 0] });
    s.add(rbox(0.16, 0.08, 0.14, 0.02), '#D9D4F5', { pos: [0.2, 0.48, 0.05] });
    s.add(rbox(0.18, 0.2, 0.02, 0.01), '#6B4BD6', { pos: [-0.25, 0.1, 0.31] });
  });
}

/**
 * Round plaza fountain.
 * @returns model
 */
function fountain(): PropModel {
  return model((s) => {
    s.add(cyl(0.38, 0.4, 0.12, 16), C.stone, { pos: [0, 0.06, 0] });
    s.add(cyl(0.32, 0.32, 0.02, 16), C.water, { pos: [0, 0.115, 0] });
    s.add(cyl(0.05, 0.07, 0.3, 8), C.stone, { pos: [0, 0.25, 0] });
    s.add(cyl(0.14, 0.06, 0.05, 12), C.stone, { pos: [0, 0.4, 0] });
    s.add(sphere(0.07, 8, 6), '#BFF3FF', { pos: [0, 0.46, 0] }, { bob: 0.015 });
  });
}

/**
 * Palm tree with a curved ringed trunk and drooping fronds.
 * @param lean - trunk lean direction (radians around y)
 * @returns model
 */
function palm(lean: number): PropModel {
  return model((s) => {
    const sway: Motion = { sway: 0.05 };
    let x = 0;
    let y = 0;
    const segs = 6;
    for (let i = 0; i < segs; i++) {
      const tilt = 0.06 + i * 0.05;
      s.add(cyl(0.04, 0.05, 0.17, 6), i % 2 ? C.trunk : '#B57A44', { pos: [x * Math.cos(lean), y + 0.085, x * Math.sin(lean)], rot: [0, -lean, -tilt] }, { sway: 0.03 });
      x += Math.sin(tilt) * 0.17;
      y += Math.cos(tilt) * 0.165;
    }
    const tx = x * Math.cos(lean);
    const tz = x * Math.sin(lean);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      // A frond is a flat four-sided cone laid outward and drooping.
      const f = cyl(0.0, 0.08, 0.5, 4);
      f.scale(1, 1, 0.35);
      f.translate(0, 0.25, 0);
      f.rotateZ(-1.95);
      f.rotateY(a);
      s.add(f, k % 2 ? '#3CC45A' : '#2EAE4E', { pos: [tx, y, tz] }, sway);
    }
    for (const [dx, dz] of [[0.04, 0.03], [-0.04, 0.02], [0, -0.04]] as const) s.add(sphere(0.035, 6, 4), '#7A4A22', { pos: [tx + dx, y - 0.04, tz + dz] }, sway);
  });
}

/**
 * Beach umbrella with a striped canopy over a towel.
 * @param a - stripe color
 * @param b - second stripe color
 * @returns model
 */
function umbrella(a: string, b: string): PropModel {
  return model((s) => {
    s.add(cyl(0.015, 0.015, 0.55, 4), C.white, { pos: [0, 0.27, 0] });
    s.add(cyl(0.02, 0.36, 0.13, 12), stripes(a, b, 12), { pos: [0, 0.56, 0] }, { sway: 0.02 });
    s.add(sphere(0.025, 6, 4), a, { pos: [0, 0.64, 0] });
    s.add(rbox(0.22, 0.012, 0.42, 0.004), bands(b, C.white, 0.06, 'z'), { pos: [0.16, 0.006, 0.12] });
  });
}

/**
 * Beach hut: pastel walls, striped pyramid roof, door.
 * @param wall - wall color
 * @param roof - roof stripe color
 * @returns model
 */
function hut(wall: string, roof: string): PropModel {
  return model((s) => {
    s.add(rbox(0.42, 0.36, 0.42, 0.03), wall, { pos: [0, 0.18, 0] });
    s.add(cyl(0.0, 0.36, 0.24, 4), stripes(roof, C.white, 8), { pos: [0, 0.48, 0], rot: [0, Math.PI / 4, 0] });
    s.add(rbox(0.13, 0.22, 0.02, 0.01), C.white, { pos: [0, 0.11, 0.215] });
  });
}

/**
 * Lifeguard tower with a flag.
 * @returns model
 */
function lifeguard(): PropModel {
  return model((s) => {
    for (const x of [-0.15, 0.15]) for (const z of [-0.12, 0.12]) s.add(cyl(0.02, 0.02, 0.5, 4), C.white, { pos: [x, 0.25, z] });
    s.add(rbox(0.42, 0.04, 0.34, 0.01), C.wood, { pos: [0, 0.5, 0] });
    s.add(rbox(0.32, 0.26, 0.26, 0.03), bands('#FF4D4D', C.white, 0.08, 'y'), { pos: [0, 0.65, 0] });
    s.add(rbox(0.38, 0.04, 0.32, 0.01), '#FF4D4D', { pos: [0, 0.8, 0] });
    s.add(cyl(0.01, 0.01, 0.3, 4), C.white, { pos: [0.16, 0.95, 0] });
    s.add(rbox(0.14, 0.09, 0.01, 0.004), '#FFC93D', { pos: [0.23, 1.04, 0] }, { sway: 0.08 });
  });
}

/**
 * Surfboard stuck upright in the sand.
 * @param color - board color
 * @returns model
 */
function surfboard(color: string): PropModel {
  return model((s) => {
    s.add(sphere(0.2, 10, 6), color, { pos: [0, 0.18, 0], scale: [0.32, 1, 0.1], rot: [0, 0, 0.12] });
    s.add(rbox(0.02, 0.3, 0.025, 0.005), C.white, { pos: [0.02, 0.2, 0.012], rot: [0, 0, 0.12] });
  });
}

/**
 * Sandcastle.
 * @returns model
 */
function sandcastle(): PropModel {
  return model((s) => {
    s.add(rbox(0.3, 0.12, 0.3, 0.02), '#F2C76E', { pos: [0, 0.06, 0] });
    for (const [x, z] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]] as const) {
      s.add(cyl(0.05, 0.06, 0.2, 6), '#F7D27E', { pos: [x, 0.1, z] });
      s.add(cyl(0, 0.06, 0.07, 6), '#EDB95E', { pos: [x, 0.235, z] });
    }
    s.add(cyl(0.005, 0.005, 0.15, 3), C.white, { pos: [0, 0.2, 0] });
    s.add(rbox(0.06, 0.04, 0.005, 0.002), '#FF4D4D', { pos: [0.03, 0.26, 0] }, { sway: 0.1 });
  });
}

/**
 * Small sailboat that bobs on the water.
 * @param hull - hull color
 * @returns model
 */
function boat(hull: string): PropModel {
  return model((s) => {
    const bob: Motion = { bob: 0.025 };
    const h = cyl(0.13, 0.08, 0.6, 6);
    h.rotateZ(Math.PI / 2);
    h.scale(1, 0.8, 1);
    s.add(h, hull, { pos: [0, 0.04, 0] }, bob);
    s.add(rbox(0.5, 0.025, 0.2, 0.01), C.wood, { pos: [0, 0.13, 0] }, bob);
    s.add(cyl(0.012, 0.012, 0.55, 4), C.white, { pos: [0, 0.4, 0] }, bob);
    const sail = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0.02, 0.18, 0), new THREE.Vector3(0.28, 0.18, 0), new THREE.Vector3(0.02, 0.65, 0)]);
    sail.computeVertexNormals();
    s.add(sail, C.sail, {}, { bob: 0.025, sway: 0.02 });
    const sail2 = sail.clone();
    s.add(sail2.applyMatrix4(new THREE.Matrix4().makeScale(1, 1, -1)), C.sail, { pos: [0, 0, -0.002] }, bob);
  });
}

/**
 * Night market stall: wooden counter, striped sloping awning, goods and a hanging lantern.
 * @param a - awning stripe
 * @param lanternColor - lantern color
 * @returns model
 */
function stall(a: string, lanternColor: string): PropModel {
  return model((s, g, h) => {
    s.add(rbox(0.66, 0.26, 0.34, 0.03), C.wood, { pos: [0, 0.13, 0] });
    s.add(rbox(0.7, 0.03, 0.38, 0.01), C.woodDark, { pos: [0, 0.27, 0] });
    for (const x of [-0.31, 0.31]) for (const z of [-0.16, 0.16]) s.add(cyl(0.018, 0.018, 0.6, 4), C.woodDark, { pos: [x, 0.3 + (z > 0 ? -0.04 : 0.04), z] });
    s.add(rbox(0.78, 0.035, 0.48, 0.01), bands(a, C.white, 0.11, 'x'), { pos: [0, 0.62, 0.02], rot: [0.28, 0, 0] });
    s.add(rbox(0.78, 0.08, 0.02, 0.01), bands(a, C.white, 0.11, 'x'), { pos: [0, 0.56, 0.26] });
    const rnd = decoRandom(a.length + lanternColor.length);
    for (let i = 0; i < 5; i++) s.add(rbox(0.09, 0.07, 0.09, 0.02), pick(C.candy, rnd()), { pos: [-0.24 + i * 0.12, 0.32, 0.02] });
    g.add(sphere(0.06, 8, 6), lanternColor, { pos: [0.22, 0.47, 0.22], scale: [1, 1.25, 1] }, { sway: 0.03 });
    halo(h, lanternColor, [0.22, 0.47, 0.22], 0.65);
  });
}

/**
 * Round table with two stools.
 * @param top - tabletop color
 * @returns model
 */
function table(top: string): PropModel {
  return model((s) => {
    s.add(cyl(0.16, 0.16, 0.03, 12), top, { pos: [0, 0.2, 0] });
    s.add(cyl(0.025, 0.04, 0.2, 6), C.navy, { pos: [0, 0.1, 0] });
    for (const x of [-0.24, 0.24]) s.add(cyl(0.06, 0.05, 0.12, 8), C.wood, { pos: [x, 0.06, 0] });
  });
}

/**
 * Stack of crates.
 * @returns model
 */
function crates(): PropModel {
  return model((s) => {
    s.add(rbox(0.2, 0.18, 0.2, 0.02), C.wood, { pos: [0, 0.09, 0] });
    s.add(rbox(0.2, 0.18, 0.2, 0.02), '#E39A55', { pos: [0.22, 0.09, 0.03] });
    s.add(rbox(0.2, 0.18, 0.2, 0.02), C.wood, { pos: [0.1, 0.27, 0.01], rot: [0, 0.3, 0] });
    s.add(sphere(0.05, 6, 4), '#FF4D4D', { pos: [0.1, 0.4, 0.02] });
  });
}

/**
 * Paper lantern post: two poles and a bar hung with three lanterns.
 * @returns model
 */
function lanternPost(): PropModel {
  return model((s, g, h) => {
    s.add(cyl(0.02, 0.025, 0.8, 5), C.woodDark, { pos: [0, 0.4, 0] });
    s.add(rbox(0.5, 0.025, 0.025, 0.005), C.woodDark, { pos: [0.18, 0.78, 0] });
    [0.05, 0.22, 0.39].forEach((x, i) => {
      const col = C.lantern[i]!;
      g.add(sphere(0.06, 8, 6), col, { pos: [x, 0.66, 0], scale: [1, 1.3, 1] }, { sway: 0.03 });
      halo(h, col, [x, 0.66, 0], 0.55);
    });
  });
}

/**
 * Striped circus tent with a pennant on top.
 * @param a - stripe color
 * @param r - radius
 * @returns model
 */
function tent(a: string, r: number): PropModel {
  return model((s) => {
    s.add(cyl(r, r, r * 0.9, 14), stripes(a, C.white, 14), { pos: [0, r * 0.45, 0] });
    s.add(cyl(0.02, r * 1.12, r * 0.9, 14), stripes(a, C.white, 14), { pos: [0, r * 1.35, 0] });
    s.add(rbox(r * 0.4, r * 0.55, 0.02, 0.01), '#3A2A6B', { pos: [0, r * 0.28, r * 0.99] });
    s.add(cyl(0.012, 0.012, 0.25, 4), C.white, { pos: [0, r * 1.9, 0] });
    s.add(rbox(0.14, 0.08, 0.01, 0.004), '#FFCB3D', { pos: [0.07, r * 1.9 + 0.08, 0] }, { sway: 0.1 });
  });
}

/**
 * Bunch of balloons tied to a weight; they bob and drift.
 * @param seed - color seed
 * @returns model
 */
function balloons(seed: number): PropModel {
  return model((s) => {
    const rnd = decoRandom(seed);
    s.add(rbox(0.07, 0.05, 0.07, 0.01), C.navy, { pos: [0, 0.025, 0] });
    for (const [x, y, z] of [[0, 0.9, 0], [0.12, 0.8, 0.05], [-0.1, 0.82, -0.04]] as const) {
      const m: Motion = { bob: 0.05, sway: 0.03 };
      s.add(cyl(0.004, 0.004, y - 0.1, 3), C.white, { pos: [x / 2, (y - 0.1) / 2 + 0.05, z / 2] }, { sway: 0.03 });
      s.add(sphere(0.09, 10, 8), pick(C.candy, rnd()), { pos: [x, y, z], scale: [1, 1.2, 1] }, m);
    }
  });
}

/**
 * Flag pole with a waving flag.
 * @param color - flag color
 * @returns model
 */
function flagPole(color: string): PropModel {
  return model((s) => {
    s.add(cyl(0.015, 0.02, 0.9, 5), C.white, { pos: [0, 0.45, 0] });
    s.add(sphere(0.03, 6, 4), '#FFCB3D', { pos: [0, 0.92, 0] });
    s.add(rbox(0.26, 0.15, 0.01, 0.004), color, { pos: [0.13, 0.8, 0] }, { sway: 0.12 });
  });
}

/**
 * Hay bale.
 * @returns model
 */
function hay(): PropModel {
  return model((s) => {
    const b = cyl(0.13, 0.13, 0.24, 10);
    b.rotateZ(Math.PI / 2);
    s.add(b, '#FFD35C', { pos: [0, 0.13, 0] });
    s.add(ring(0.132, 0.012), '#E0A53A', { pos: [0.06, 0.13, 0], rot: [0, 0, Math.PI / 2] });
  });
}

/**
 * Torus on its side; used for bands round hay bales.
 * @param r - radius
 * @param t - tube
 * @returns geometry lying in xz
 */
function ring(r: number, t: number): THREE.BufferGeometry {
  return new THREE.TorusGeometry(r, t, 4, 14).rotateX(Math.PI / 2);
}

// --- Scatter -------------------------------------------------------------------------------

/** Footprint check for placement. */
interface Spot {
  x: number;
  z: number;
  r: number;
}

/** Everything the scatter needs to know about the layout. */
interface ScatterCtx {
  slots: readonly MapSlot[];
  roadPts: THREE.Vector2[];
  placed: Spot[];
}

/**
 * Distance from a point to the road centre line.
 * @param ctx - scatter context
 * @param x - x
 * @param z - z
 * @returns distance
 */
function roadDist(ctx: ScatterCtx, x: number, z: number): number {
  let best = Infinity;
  for (const p of ctx.roadPts) {
    const d = (p.x - x) ** 2 + (p.y - z) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/**
 * Whether a footprint is free: on the island, clear of the road, tokens and other props.
 * @param ctx - scatter context
 * @param outline - island outline (inset)
 * @param x - x
 * @param z - z
 * @param r - footprint radius
 * @param roadGap - clearance from the road centre
 * @returns true if free
 */
function free(ctx: ScatterCtx, outline: THREE.Vector2[], x: number, z: number, r: number, roadGap = ROAD_WIDTH / 2 + 0.3): boolean {
  if (!inside(outline, x, z)) return false;
  if (roadDist(ctx, x, z) < roadGap + r) return false;
  // Tokens and their star arcs need breathing room.
  for (const s of ctx.slots) if ((s.pos.x - x) ** 2 + (s.pos.z + 0.25 - z) ** 2 < (1.1 + r) ** 2) return false;
  for (const p of ctx.placed) if ((p.x - x) ** 2 + (p.z - z) ** 2 < (p.r + r) ** 2) return false;
  return true;
}

/**
 * Point in polygon (even-odd).
 * @param poly - outline
 * @param x - x
 * @param z - z
 * @returns true if inside
 */
function inside(poly: THREE.Vector2[], x: number, z: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > z !== b.y > z && x < ((b.x - a.x) * (z - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** Collects placed props into a region's three bakers. */
class RegionBaker {
  solid = new Baker();
  glow = new Baker();
  halo = new Baker();
  private phase = 0;

  /**
   * Place a prop model.
   * @param m - model
   * @param x - x
   * @param y - ground height
   * @param z - z
   * @param rotY - rotation around y
   * @param scale - uniform scale
   */
  put(m: PropModel, x: number, y: number, z: number, rotY = 0, scale = 1): void {
    const mat = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY), new THREE.Vector3(scale, scale, scale));
    // Phase from position, so neighbours drift out of step.
    this.phase += 1.7;
    const ph = x * 1.3 + z * 0.7 + this.phase;
    this.solid.place(m.solid, mat, ph);
    if (m.glow) this.glow.place(m.glow, mat, ph);
    if (m.halo) {
      // Halos must keep facing the camera: move each quad's centre with the prop, but keep the
      // quad's own corners unrotated and only scaled.
      const local = m.halo.clone();
      const pos = local.attributes.position!;
      const c = new THREE.Vector3();
      const v = new THREE.Vector3();
      // A quad is 6 non-indexed vertices around one centre.
      for (let i = 0; i + 5 < pos.count; i += 6) {
        c.set(0, 0, 0);
        for (let k = 0; k < 6; k++) c.add(v.fromBufferAttribute(pos, i + k));
        c.divideScalar(6);
        const moved = c.clone().applyMatrix4(mat);
        for (let k = 0; k < 6; k++) {
          v.fromBufferAttribute(pos, i + k).sub(c).multiplyScalar(scale).add(moved);
          pos.setXYZ(i + k, v.x, v.y, v.z);
        }
      }
      this.halo.place(local, new THREE.Matrix4(), ph);
      local.dispose();
    }
  }

  /**
   * Add a raw part directly (bridges, string lights).
   * @returns the solid baker
   */
  get raw(): Baker {
    return this.solid;
  }

  /**
   * Finish.
   * @returns the region bake
   */
  build(): RegionBake {
    return { solid: this.solid.build(), glow: this.glow.build(), halo: this.halo.build() };
  }
}

/**
 * Scatter tree clusters of 3-5 around random centres.
 * @param rb - region baker
 * @param ctx - context
 * @param outline - island outline (inset)
 * @param y - ground height
 * @param rnd - random
 * @param clusters - number of clusters
 * @param kinds - tree models to pick from
 */
function treeClusters(rb: RegionBaker, ctx: ScatterCtx, outline: THREE.Vector2[], bounds: [number, number], y: number, rnd: () => number, clusters: number, kinds: PropModel[]): void {
  for (let c = 0; c < clusters; c++) {
    const cx = (rnd() * 2 - 1) * 4.3;
    const cz = bounds[1] + rnd() * (bounds[0] - bounds[1]);
    const n = 3 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const x = cx + (rnd() - 0.5) * 1.0;
      const z = cz + (rnd() - 0.5) * 0.9;
      const sc = 0.8 + rnd() * 0.5;
      if (!free(ctx, outline, x, z, 0.22 * sc)) continue;
      ctx.placed.push({ x, z, r: 0.22 * sc });
      rb.put(pick(kinds, rnd()), x, y, z, rnd() * 6.28, sc);
    }
  }
}

/**
 * Fill remaining gaps with small things until attempts run out.
 * @param rb - region baker
 * @param ctx - context
 * @param outline - island outline (inset)
 * @param bounds - [near, far] z
 * @param y - ground height
 * @param rnd - random
 * @param attempts - tries
 * @param kinds - small props with footprint radius
 */
function fill(rb: RegionBaker, ctx: ScatterCtx, outline: THREE.Vector2[], bounds: [number, number], y: number, rnd: () => number, attempts: number, kinds: [PropModel, number][]): void {
  for (let i = 0; i < attempts; i++) {
    const x = (rnd() * 2 - 1) * 4.6;
    const z = bounds[1] + rnd() * (bounds[0] - bounds[1]);
    const [m, r] = pick(kinds, rnd());
    const sc = 0.85 + rnd() * 0.35;
    if (!free(ctx, outline, x, z, r * sc, ROAD_WIDTH / 2 + 0.22)) continue;
    ctx.placed.push({ x, z, r: r * sc });
    rb.put(m, x, y, z, rnd() * 6.28, sc);
  }
}

/**
 * Try to place one prop near a spot (spiralling out until free).
 * @returns true if placed
 */
function near(rb: RegionBaker, ctx: ScatterCtx, outline: THREE.Vector2[], m: PropModel, r: number, x0: number, z0: number, y: number, rotY: number, rnd: () => number, roadGap?: number): boolean {
  for (let k = 0; k < 14; k++) {
    const a = rnd() * 6.28;
    const d = k * 0.12;
    const x = x0 + Math.cos(a) * d;
    const z = z0 + Math.sin(a) * d;
    if (!free(ctx, outline, x, z, r, roadGap)) continue;
    ctx.placed.push({ x, z, r });
    rb.put(m, x, y, z, rotY);
    return true;
  }
  return false;
}

/**
 * Lamp posts along both sides of the road, alternating, skipping tokens.
 * @param rb - region baker
 * @param ctx - context
 * @param outline - outline
 * @param curve - road
 * @param bounds - [near, far]
 * @param y - height
 * @param m - lamp model
 * @param every - spacing along the road
 */
function roadside(rb: RegionBaker, ctx: ScatterCtx, outline: THREE.Vector2[], curve: THREE.Curve<THREE.Vector3>, bounds: [number, number], y: number, m: PropModel, every: number): void {
  const len = curve.getLength();
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  let side = 1;
  for (let d = 0; d < len; d += every) {
    curve.getPointAt(d / len, p);
    if (p.z > bounds[0] - 0.3 || p.z < bounds[1] + 0.3) continue;
    curve.getTangentAt(d / len, t);
    side = -side;
    const off = ROAD_WIDTH / 2 + 0.32;
    const x = p.x + t.z * off * side;
    const z = p.z - t.x * off * side;
    if (!free(ctx, outline, x, z, 0.08, ROAD_WIDTH / 2 + 0.2)) continue;
    ctx.placed.push({ x, z, r: 0.12 });
    rb.put(m, x, y, z);
  }
}

/**
 * Wooden bridge deck, rails and piles under the road where it crosses a channel.
 * @param b - baker
 * @param slots - pads
 * @param curve - road
 * @param zNear - channel near edge
 * @param zFar - channel far edge
 */
function bridge(b: Baker, slots: readonly MapSlot[], curve: THREE.Curve<THREE.Vector3>, zNear: number, zFar: number): void {
  const len = curve.getLength();
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  let k = 0;
  for (let d = 0; d < len; d += 0.11) {
    curve.getPointAt(d / len, p);
    if (p.z > zNear + 0.25 || p.z < zFar - 0.25) continue;
    curve.getTangentAt(d / len, t);
    const yaw = Math.atan2(t.x, t.z);
    const y = heightAt(slots, p.z);
    b.add(rbox(ROAD_WIDTH + 0.55, 0.06, 0.09, 0.01), k % 2 ? C.wood : '#C27438', { pos: [p.x, y - 0.0, p.z], rot: [0, yaw, 0] });
    if (k % 4 === 0) {
      for (const sd of [-1, 1]) {
        const ox = Math.cos(yaw) * sd * (ROAD_WIDTH / 2 + 0.24);
        const oz = -Math.sin(yaw) * sd * (ROAD_WIDTH / 2 + 0.24);
        b.add(cyl(0.035, 0.035, 0.3, 6), C.woodDark, { pos: [p.x + ox, y + 0.15, p.z + oz] });
        const pileH = y - WATER_Y + 0.1;
        b.add(cyl(0.05, 0.05, pileH, 6), C.woodDark, { pos: [p.x + ox, y - pileH / 2, p.z + oz] });
      }
    }
    for (const sd of [-1, 1]) {
      const ox = Math.cos(yaw) * sd * (ROAD_WIDTH / 2 + 0.24);
      const oz = -Math.sin(yaw) * sd * (ROAD_WIDTH / 2 + 0.24);
      b.add(rbox(0.04, 0.04, 0.12, 0.01), '#FF8A3D', { pos: [p.x + ox, y + 0.28, p.z + oz], rot: [0, yaw, 0] });
    }
    k++;
  }
}

/**
 * Entrance arch over the road at a region's near edge, carrying the region's sign board.
 * @param b - solid baker
 * @param signs - sign board baker (uv-mapped to the sign atlas)
 * @param curve - road
 * @param slots - pads
 * @param z - where along the road
 * @param stopIndex - region
 */
function arch(b: Baker, signs: Baker, curve: THREE.CatmullRomCurve3, slots: readonly MapSlot[], z: number, stopIndex: number): void {
  // Find the road point at this z by sampling.
  const len = curve.getLength();
  const p = new THREE.Vector3();
  let best = 0;
  let bestD = Infinity;
  for (let d = 0; d <= len; d += 0.05) {
    curve.getPointAt(d / len, p);
    if (Math.abs(p.z - z) < bestD) {
      bestD = Math.abs(p.z - z);
      best = d / len;
    }
  }
  curve.getPointAt(best, p);
  const t = curve.getTangentAt(best);
  const yaw = Math.atan2(t.x, t.z);
  const y = heightAt(slots, p.z);
  const stop = STOPS[stopIndex]!;
  const half = ROAD_WIDTH / 2 + 0.32;
  for (const sd of [-1, 1]) {
    const ox = Math.cos(yaw) * sd * half;
    const oz = -Math.sin(yaw) * sd * half;
    b.add(rbox(0.12, 1.0, 0.12, 0.03), bands(stop.accent, C.white, 0.16, 'y'), { pos: [p.x + ox, y + 0.5, p.z + oz], rot: [0, yaw, 0] });
    b.add(sphere(0.09, 8, 6), '#FFCB3D', { pos: [p.x + ox, y + 1.06, p.z + oz] });
  }
  b.add(rbox(half * 2 + 0.2, 0.12, 0.1, 0.03), stop.accent, { pos: [p.x, y + 0.96, p.z], rot: [0, yaw, 0] });
  b.add(rbox(0.52, 0.52, 0.06, 0.04), C.white, { pos: [p.x, y + 1.2, p.z], rot: [0, yaw, 0] });
  // Sign face: a quad slightly in front of the board, tilted back toward the camera.
  const q = new THREE.PlaneGeometry(0.44, 0.44);
  const uv = q.attributes.uv!;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + stopIndex) / STOPS.length);
  signs.add(q, C.white, { pos: [p.x, y + 1.2, p.z + 0.04] });
}

/** Result of the whole scatter. */
export interface PropsBake {
  regions: RegionBake[];
  signs: THREE.BufferGeometry;
}

/**
 * Dress every region.
 * @param slots - pads
 * @param curve - road
 * @param islands - region islands
 * @returns baked props per region plus sign boards
 */
export function buildProps(slots: readonly MapSlot[], curve: THREE.CatmullRomCurve3, islands: readonly Island[]): PropsBake {
  const roadPts: THREE.Vector2[] = [];
  const len = curve.getLength();
  for (let d = 0; d <= len; d += 0.15) {
    const p = curve.getPointAt(d / len);
    roadPts.push(new THREE.Vector2(p.x, p.z));
  }
  const spans = regionSpans(slots);
  const signs = new Baker();
  const leafTrees = C.leaf.map((l, i) => treeRound(l, C.leaf[(i + 1) % C.leaf.length]!));
  const regions = islands.map((isl) => {
    const stop = STOPS[isl.stop]!;
    const y = stop.height;
    const outline = isl.outline;
    const ctx: ScatterCtx = { slots, roadPts, placed: [] };
    const rb = new RegionBaker();
    const rnd = decoRandom(500 + isl.stop * 77);
    const bounds = spans[isl.stop]!;
    const inner = shrink(outline, 0.25);
    const padsHere = slots.filter((s) => s.stop === isl.stop);

    // Bridge to the next region and the arch announcing this one.
    const next = spans[isl.stop + 1];
    if (next) bridge(rb.raw, slots, curve, bounds[1], next[0]);
    // The first region has no arch: the road starts on its first token, so there is no stretch
    // of road before it to span (sampling past the road's end would land the arch on the token).
    if (isl.stop > 0) {
      const archZ = bounds[0] - 0.35;
      arch(rb.raw, signs, curve, slots, archZ, isl.stop);
      ctx.placed.push({ x: 0, z: archZ, r: 0 });
    }

    switch (stop.region) {
      case REGION.office: {
        roadside(rb, ctx, inner, curve, bounds, y, lamp(false), 1.15);
        // Downtown edges: towers in pairs along both coasts.
        const towers = [tower(7, C.glass, 0.5), tower(10, '#7FD8FF', 0.46), tower(5, '#66B8FF', 0.6), tower(12, C.glass, 0.42)];
        for (let i = 0; i < 16; i++) {
          const sd = i % 2 ? 1 : -1;
          const x = sd * (3.3 + rnd() * 0.9);
          const z = bounds[1] + 0.8 + rnd() * (bounds[0] - bounds[1] - 1.6);
          if (!free(ctx, inner, x, z, 0.4)) continue;
          ctx.placed.push({ x, z, r: 0.4 });
          rb.put(pick(towers, rnd()), x, y, z, (rnd() - 0.5) * 0.3);
        }
        const blocks = [officeBlock('#FF5E7E'), officeBlock('#2F7BFF'), officeBlock('#FFB72B')];
        for (let i = 0; i < 10; i++) {
          const x = (rnd() * 2 - 1) * 3.6;
          const z = bounds[1] + rnd() * (bounds[0] - bounds[1]);
          if (!free(ctx, inner, x, z, 0.5)) continue;
          ctx.placed.push({ x, z, r: 0.5 });
          rb.put(pick(blocks, rnd()), x, y, z, Math.round(rnd() * 3) * (Math.PI / 2));
        }
        for (const s of padsHere) {
          // A parked car, a bench and a fountain or flower bed beside each stop.
          const sd = s.pos.x > 0 ? -1 : 1;
          near(rb, ctx, inner, car(pick(C.car, rnd())), 0.3, s.pos.x + sd * 1.6, s.pos.z + 0.3, y, rnd() > 0.5 ? 0 : Math.PI, rnd);
          near(rb, ctx, inner, bench(), 0.25, s.pos.x - sd * 1.5, s.pos.z - 0.4, y, sd > 0 ? Math.PI / 2 : -Math.PI / 2, rnd);
          near(rb, ctx, inner, rnd() > 0.5 ? fountain() : flowers(['#FF5E7E', '#FFCB3D', '#FFFFFF']), 0.4, s.pos.x + sd * 1.9, s.pos.z - 1.0, y, 0, rnd);
        }
        treeClusters(rb, ctx, inner, bounds, y, rnd, 22, [...leafTrees, treePine('#2FAE55'), treeRound(C.blossom, '#FFB3D6')]);
        for (let i = 0; i < 8; i++) near(rb, ctx, inner, fence(0.9), 0.45, (rnd() * 2 - 1) * 3.5, bounds[1] + rnd() * (bounds[0] - bounds[1]), y, rnd() > 0.5 ? 0 : Math.PI / 2, rnd);
        fill(rb, ctx, inner, bounds, y, rnd, 500, [
          [bush('#3FBF4A', '#FF8FC0'), 0.2],
          [bush('#5DD35A', null), 0.2],
          [bush('#2FAE55', '#FFFFFF'), 0.2],
          [flowers(['#FF5E7E', '#FFCB3D', '#B66BFF']), 0.17],
          [flowers(['#FFFFFF', '#FF8FC0', '#FFCB3D']), 0.17],
          [rocks(C.rock[0]), 0.18],
          [treeRound('#7BE05A', '#A6EC6E'), 0.22],
        ]);
        break;
      }
      case REGION.beach: {
        roadside(rb, ctx, inner, curve, bounds, y, palm(0.4), 1.5);
        // Pier off the open right shore, with boats around it.
        const pz = (bounds[0] + bounds[1]) / 2 - 0.6;
        for (let x = 3.0; x < 6.2; x += 0.13) rb.raw.add(rbox(0.12, 0.05, 0.62, 0.01), Math.round(x * 8) % 2 ? C.wood : '#C27438', { pos: [x, y + 0.02, pz] });
        for (let x = 3.6; x < 6.3; x += 0.6) for (const dz of [-0.3, 0.3]) rb.raw.add(cyl(0.045, 0.045, y - WATER_Y + 0.4, 6), C.woodDark, { pos: [x, (y + WATER_Y) / 2 + 0.1, pz + dz] });
        ctx.placed.push({ x: 3.4, z: pz, r: 0.5 });
        const hulls = ['#FF4D4D', '#2F7BFF', '#FFCB3D', '#29C27F'];
        for (const [bx, bz, rot] of [[5.4, pz + 0.9, 0.3], [6.4, pz - 0.9, -0.5], [5.1, bounds[1] + 1.2, 1.2], [-5.6, pz + 2, 2.4], [6.0, bounds[0] - 1.5, 0.9]] as const) rb.put(boat(pick(hulls, rnd())), bx, WATER_Y, bz, rot);
        const umbrellas = [umbrella('#FF4D4D', C.white), umbrella('#2EC5E6', C.white), umbrella('#FFCB3D', '#FF5E7E'), umbrella('#B66BFF', C.white)];
        for (let i = 0; i < 24; i++) near(rb, ctx, inner, pick(umbrellas, rnd()), 0.3, (rnd() * 2 - 1) * 3.6, bounds[1] + rnd() * (bounds[0] - bounds[1]), y, rnd() * 6.28, rnd);
        const huts = [hut('#FFB3D6', '#2EC5E6'), hut('#BDF0FF', '#FF5E7E'), hut('#FFF0A8', '#29C27F')];
        for (let i = 0; i < 8; i++) {
          const x = -3.2 - rnd() * 0.9;
          const z = bounds[1] + 0.6 + rnd() * (bounds[0] - bounds[1] - 1.2);
          if (!free(ctx, inner, x, z, 0.32)) continue;
          ctx.placed.push({ x, z, r: 0.32 });
          rb.put(pick(huts, rnd()), x, y, z, 0.3 + (rnd() - 0.5) * 0.4);
        }
        near(rb, ctx, inner, lifeguard(), 0.3, 2.6, pz + 1.4, y, -0.4, rnd);
        near(rb, ctx, inner, lifeguard(), 0.3, -2.4, bounds[1] + 1.4, y, 0.4, rnd);
        const palms = [palm(0.3), palm(2.2), palm(4.0), palm(5.4)];
        for (let i = 0; i < 12; i++) treeClusters(rb, ctx, inner, bounds, y, rnd, 1, palms);
        fill(rb, ctx, inner, bounds, y, rnd, 420, [
          [surfboard('#FF5E7E'), 0.12],
          [surfboard('#2EC5E6'), 0.12],
          [surfboard('#FFCB3D'), 0.12],
          [sandcastle(), 0.2],
          [rocks('#E9B77A'), 0.18],
          [bush('#3CC45A', null), 0.18],
          [palm(1.0), 0.25],
        ]);
        break;
      }
      case REGION.market: {
        roadside(rb, ctx, inner, curve, bounds, y, lamp(true), 1.0);
        const stalls = [stall('#FF4D4D', C.lantern[1]), stall('#FFCB3D', C.lantern[0]), stall('#2EC5E6', C.lantern[2]), stall('#FF4FA0', C.lantern[1])];
        for (let i = 0; i < 40; i++) {
          const x = (rnd() * 2 - 1) * 3.9;
          const z = bounds[1] + rnd() * (bounds[0] - bounds[1]);
          if (!free(ctx, inner, x, z, 0.38, ROAD_WIDTH / 2 + 0.35)) continue;
          ctx.placed.push({ x, z, r: 0.38 });
          // Stalls face the road so their awnings read from the camera.
          rb.put(pick(stalls, rnd()), x, y, z, x > 0 ? 0.25 : -0.25);
        }
        // Strings of lights zigzagging across the market.
        for (let i = 0; i < 9; i++) {
          const z0 = bounds[1] + 0.4 + rnd() * (bounds[0] - bounds[1] - 0.8);
          const x0 = -3.8 + rnd() * 1.5;
          stringLights(rb, x0, z0, x0 + 1.8 + rnd() * 1.0, z0 + (rnd() - 0.5) * 0.8, y, 0.85);
          const x1 = 3.8 - rnd() * 1.5;
          stringLights(rb, x1 - 1.8 - rnd(), z0 + 0.4, x1, z0 + (rnd() - 0.5), y, 0.85);
        }
        treeClusters(rb, ctx, inner, bounds, y, rnd, 8, [treeRound('#2FAE8F', '#46C9A5'), treeRound(C.orange, '#FFC15C')]);
        fill(rb, ctx, inner, bounds, y, rnd, 400, [
          [table('#FF5E7E'), 0.28],
          [table('#2EC5E6'), 0.28],
          [crates(), 0.25],
          [lanternPost(), 0.3],
          [bush('#2FAE8F', '#FFCB3D'), 0.2],
          [flowers(['#FFCB3D', '#FF8A2B', '#FFFFFF']), 0.17],
        ]);
        break;
      }
      case REGION.festival: {
        roadside(rb, ctx, inner, curve, bounds, y, flagPole(stop.accent), 0.9);
        const tents = [tent('#FF4FA0', 0.42), tent('#2EC5E6', 0.36), tent('#FFCB3D', 0.5), tent('#B66BFF', 0.34)];
        for (let i = 0; i < 30; i++) {
          const x = (rnd() * 2 - 1) * 3.8;
          const z = bounds[1] + rnd() * (bounds[0] - bounds[1]);
          if (!free(ctx, inner, x, z, 0.5)) continue;
          ctx.placed.push({ x, z, r: 0.5 });
          rb.put(pick(tents, rnd()), x, y, z, rnd() * 6.28);
        }
        // Space for the Ferris wheel (drawn and spun by the scene).
        ctx.placed.push({ x: FERRIS_X, z: festivalFerrisZ(slots), r: 1.0 });
        for (let i = 0; i < 10; i++) {
          const z0 = bounds[1] + rnd() * (bounds[0] - bounds[1]);
          const x0 = (rnd() * 2 - 1) * 3.5;
          bunting(rb, x0, z0, x0 + 1.6, z0 + (rnd() - 0.5), y, 0.75);
        }
        treeClusters(rb, ctx, inner, bounds, y, rnd, 10, [treeRound(C.blossom, '#FFB3D6'), ...leafTrees]);
        fill(rb, ctx, inner, bounds, y, rnd, 400, [
          [balloons(3), 0.18],
          [balloons(9), 0.18],
          [hay(), 0.18],
          [flagPole('#FFCB3D'), 0.12],
          [bush('#3FBF4A', '#FF4FA0'), 0.2],
          [flowers(['#FF4FA0', '#FFCB3D', '#B66BFF']), 0.17],
        ]);
        break;
      }
    }
    return rb.build();
  });
  return { regions, signs: signs.build() };
}

/** Ferris wheel x position (left side of the festival). */
export const FERRIS_X = -2.6;

/**
 * Ferris wheel z: beside the festival's pad.
 * @param slots - pads
 * @returns z
 */
export function festivalFerrisZ(slots: readonly MapSlot[]): number {
  const fest = slots.filter((s) => STOPS[s.stop]!.region === REGION.festival);
  return (fest[0]?.pos.z ?? slots.at(-1)!.pos.z) - 1.2;
}

/**
 * A string of bulbs sagging between two poles.
 * @param rb - region baker
 * @param x0 - start x
 * @param z0 - start z
 * @param x1 - end x
 * @param z1 - end z
 * @param y - ground
 * @param h - pole height
 */
function stringLights(rb: RegionBaker, x0: number, z0: number, x1: number, z1: number, y: number, h: number): void {
  for (const [x, z] of [[x0, z0], [x1, z1]] as const) rb.raw.add(cyl(0.02, 0.025, h, 5), C.woodDark, { pos: [x, y + h / 2, z] });
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const sag = Math.sin(t * Math.PI) * 0.18;
    const x = x0 + (x1 - x0) * t;
    const z = z0 + (z1 - z0) * t;
    const col = C.lantern[i % 3]!;
    rb.glow.add(sphere(0.035, 6, 4), col, { pos: [x, y + h - 0.05 - sag, z] }, { sway: 0.02 });
    if (i % 2 === 0) rb.halo.add(new THREE.PlaneGeometry(0.4, 0.4).rotateX(HALO_TILT), col, { pos: [x, y + h - 0.05 - sag, z] });
    if (i < n) {
      const seg = new THREE.Vector3(x1 - x0, 0, z1 - z0).divideScalar(n);
      const l = seg.length();
      const yaw = Math.atan2(seg.x, seg.z);
      rb.raw.add(rbox(0.008, 0.008, l, 0.001), '#3A2A6B', { pos: [x + seg.x / 2, y + h - 0.05 - sag, z + seg.z / 2], rot: [0, yaw, 0] });
    }
  }
}

/**
 * Bunting: triangle pennants on a line between two poles.
 * @param rb - region baker
 * @param x0 - start x
 * @param z0 - start z
 * @param x1 - end x
 * @param z1 - end z
 * @param y - ground
 * @param h - pole height
 */
function bunting(rb: RegionBaker, x0: number, z0: number, x1: number, z1: number, y: number, h: number): void {
  for (const [x, z] of [[x0, z0], [x1, z1]] as const) rb.raw.add(cyl(0.018, 0.022, h, 5), C.white, { pos: [x, y + h / 2, z] });
  const n = 10;
  const yaw = Math.atan2(x1 - x0, z1 - z0);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const sag = Math.sin(t * Math.PI) * 0.14;
    const flag = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -0.06), new THREE.Vector3(0, 0, 0.06), new THREE.Vector3(0, -0.13, 0)]);
    flag.computeVertexNormals();
    const paint: Paint = C.candy[i % C.candy.length]!;
    rb.raw.add(flag, paint, { pos: [x0 + (x1 - x0) * t, y + h - 0.03 - sag, z0 + (z1 - z0) * t], rot: [0, yaw, 0] }, { sway: 0.06 });
  }
}

/**
 * Inset an outline toward its centre line (cheap: scale x toward 0, keep z), used to keep
 * props off the cliff lip.
 * @param outline - outline
 * @param d - inset distance
 * @returns inset outline
 */
function shrink(outline: THREE.Vector2[], d: number): THREE.Vector2[] {
  return outline.map((p) => new THREE.Vector2(p.x - Math.sign(p.x) * d, p.y));
}

/**
 * The Ferris wheel's spinning part (rim, spokes, gondolas) and its static stand.
 * @returns wheel (spins around z at its centre) and stand geometry
 */
export function buildFerris(): { wheel: THREE.BufferGeometry; stand: THREE.BufferGeometry; hub: number } {
  const hub = 1.55;
  const r = 1.2;
  const w = new Baker();
  const st = new Baker();
  const tor = new THREE.TorusGeometry(r, 0.04, 6, 32);
  w.add(tor, '#FF4FA0', {});
  w.add(new THREE.TorusGeometry(r * 0.62, 0.03, 6, 24), '#FFCB3D', {});
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    w.add(rbox(0.025, r, 0.025, 0.005), C.white, { pos: [(Math.cos(a) * r) / 2, (Math.sin(a) * r) / 2, 0], rot: [0, 0, a - Math.PI / 2] });
    w.add(rbox(0.17, 0.15, 0.15, 0.04), C.candy[i % C.candy.length]!, { pos: [Math.cos(a) * r, Math.sin(a) * r - 0.1, 0] });
  }
  w.add(cyl(0.1, 0.1, 0.12, 10), '#FFCB3D', { rot: [Math.PI / 2, 0, 0] });
  for (const sd of [-1, 1]) {
    for (const dz of [-0.25, 0.25]) st.add(rbox(0.07, hub + 0.15, 0.07, 0.02), '#7A5CFF', { pos: [sd * 0.38, hub / 2, dz], rot: [dz > 0 ? 0.15 : -0.15, 0, sd * -0.24] });
  }
  st.add(rbox(1.3, 0.08, 0.8, 0.03), C.white, { pos: [0, 0.04, 0] });
  return { wheel: w.build(), stand: st.build(), hub };
}
