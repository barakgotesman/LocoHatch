import * as THREE from 'three';
import type { LevelDef, SceneryKind } from '@loco/shared';
import { ModelBuilder, cyl, decoRandom, flag, rbox, shade, sphere } from '../models/build';
import type { Theme } from '../theme';
import { envLayout } from './layout';
import type { EnvLayout } from './layout';

/**
 * Static scenery around the truck, one builder per scenery set. Everything is baked into two
 * merged geometries (matte lit parts and unlit lamp parts), so a whole street costs two draw
 * calls whatever it holds. Layout rules the sets share:
 * - The camera sees only a thin band of pavement behind the queue (z from about -1.2 to -4.5 on a
 *   desktop, about -7 on a phone), so frontage (buildings, stalls, tree rows) stands at z = -4 and
 *   rises toward the viewer's "up".
 * - The queue lane (z -1.2 to -3.2 in front of the hatch) stays empty, and customers or
 *   pedestrians are never blocked: everything here is decoration.
 * - Beside the truck there is a parking or bike lane and a travelling lane; vehicles and parked
 *   cars use the x positions from `envLayout`.
 */

/** Ground levels shared with the truck dressing. */
const STREET_Y = -0.45;
const SIDEWALK_Y = 0;

/** Everything a set builder draws into. */
interface Ctx {
  /** Lit vertex-coloured parts. */
  m: ModelBuilder;
  /** Unlit glowing parts: windows, lamps, neon, light pools. Flat road paint and puddles are lit floor and live in `m`, so they never bloom. */
  l: ModelBuilder;
  lay: EnvLayout;
  t: Theme;
  rnd: () => number;
  /** x range to dress on the pavement, past the screen edge of a wide desktop. */
  xa: number;
  xb: number;
  cols: number;
  rows: number;
}

/**
 * Plain box standing on a base height. Plain boxes (12 triangles) keep big frontage cheap.
 * @param b - builder
 * @param color - CSS colour
 * @param x - centre x
 * @param y0 - base height
 * @param z - centre z
 * @param w - width (x)
 * @param h - height (y)
 * @param d - depth (z)
 */
function blk(b: ModelBuilder, color: string, x: number, y0: number, z: number, w: number, h: number, d: number): void {
  b.add(new THREE.BoxGeometry(w, h, d), color, { pos: [x, y0 + h / 2, z] });
}

/**
 * Flat disc lying on a surface (puddle, light pool, painted mark, fallen leaf).
 * @param b - builder
 * @param color - CSS colour
 * @param x - centre x
 * @param y - height of the disc
 * @param z - centre z
 * @param r - radius
 * @param squash - z stretch, 1 = round
 */
function disc(b: ModelBuilder, color: string, x: number, y: number, z: number, r: number, squash = 1): void {
  b.add(cyl(r, r, 0.008, 10), color, { pos: [x, y, z], scale: [1, 1, squash] });
}

/**
 * Lollipop tree: trunk and a crown of three overlapping blobs.
 * @param c - context
 * @param x - x
 * @param z - z
 * @param k - size
 * @param crown - three crown colours, main first
 * @param y0 - ground height
 */
function tree(c: Ctx, x: number, z: number, k: number, crown: [string, string, string], y0 = SIDEWALK_Y): void {
  c.m.add(cyl(0.07 * k, 0.1 * k, 0.8 * k, 6), '#7A5638', { pos: [x, y0 + 0.4 * k, z] });
  c.m.add(sphere(0.6 * k, 9, 7), crown[0], { pos: [x, y0 + 1.25 * k, z] });
  c.m.add(sphere(0.4 * k, 8, 6), crown[1], { pos: [x + 0.32 * k, y0 + 1.6 * k, z + 0.15 * k] });
  c.m.add(sphere(0.36 * k, 8, 6), crown[2], { pos: [x - 0.32 * k, y0 + 1.1 * k, z - 0.1 * k] });
}

/**
 * A parked car: body, cabin, glass, wheels and lights. Faces +z or -z.
 * @param c - context
 * @param x - centre x
 * @param z - centre z
 * @param color - paint
 * @param flip - face -z instead of +z
 * @param y0 - ground height
 */
function parkedCar(c: Ctx, x: number, z: number, color: string, flip: boolean, y0 = STREET_Y): void {
  const s = flip ? -1 : 1;
  c.m.add(rbox(0.9, 0.3, 1.9, 0.1), color, { pos: [x, y0 + 0.28, z] });
  c.m.add(rbox(0.8, 0.26, 1.0, 0.1), color, { pos: [x, y0 + 0.5, z - 0.1 * s] });
  blk(c.m, '#3B4A6B', x, y0 + 0.44, z - 0.1 * s, 0.82, 0.14, 0.86);
  for (const dx of [-0.44, 0.44]) for (const dz of [-0.6, 0.6]) c.m.add(cyl(0.15, 0.15, 0.1, 8), '#25262D', { pos: [x + dx, y0 + 0.15, z + dz], rot: [0, 0, Math.PI / 2] });
  for (const dx of [-0.3, 0.3]) {
    blk(c.m, '#FFF3C4', x + dx, y0 + 0.26, z + 0.96 * s, 0.16, 0.08, 0.04);
    blk(c.m, '#D8392F', x + dx, y0 + 0.26, z - 0.96 * s, 0.16, 0.08, 0.04);
  }
}

/**
 * Street lamp: pole, arm and a glowing globe, plus a soft pool of light on the ground.
 * @param c - context
 * @param x - x
 * @param z - z
 * @param glow - globe and pool colour
 * @param pool - pool colour on the ground, or null for none
 */
function lamp(c: Ctx, x: number, z: number, glow: string, pool: string | null): void {
  c.m.add(cyl(0.12, 0.14, 0.12, 8), '#3A3F4B', { pos: [x, 0.06, z] });
  c.m.add(cyl(0.04, 0.055, 2.3, 6), '#3A3F4B', { pos: [x, 1.2, z] });
  c.l.add(sphere(0.17, 8, 6), glow, { pos: [x, 2.4, z] });
  c.m.add(cyl(0.2, 0.2, 0.05, 8), '#3A3F4B', { pos: [x, 2.6, z] });
  if (pool) disc(c.l, pool, x, 0.012, z + 0.3, 0.9, 0.8);
}

/**
 * Bench: wood slats on steel legs, facing +z.
 * @param c - context
 * @param x - x
 * @param z - z
 */
function bench(c: Ctx, x: number, z: number): void {
  for (let i = 0; i < 3; i++) blk(c.m, '#C98F52', x, 0.4, z - 0.15 + i * 0.15, 1.3, 0.05, 0.12);
  blk(c.m, '#C98F52', x, 0.45, z - 0.27, 1.3, 0.28, 0.05);
  for (const dx of [-0.55, 0.55]) blk(c.m, '#3A3F4B', x + dx, 0, z, 0.06, 0.42, 0.42);
}

/**
 * Painted perpendicular parking bays down one side of the truck.
 * @param c - context
 * @param xc - centre x of the bay
 */
function bays(c: Ctx, xc: number): void {
  for (let z = c.lay.z0 - 0.4; z < c.lay.z1 + 3; z += 2.1) blk(c.m, '#F4F1E8', xc, STREET_Y, z, 1.35, 0.012, 0.08);
}

/**
 * Dashed centre line down the travelling lane on each side of the truck.
 * @param c - context
 * @param color - paint colour
 */
function laneDashes(c: Ctx, color: string): void {
  for (const x of [c.lay.laneL + 1.3, c.lay.laneR - 1.3]) {
    for (let z = -2; z < c.lay.z1 + 6; z += 1.6) blk(c.m, color, x, STREET_Y, z, 0.1, 0.012, 0.8);
  }
}

/**
 * Zebra crossing over the roads either side of the truck.
 * @param c - context
 * @param z - z of the crossing
 */
function zebra(c: Ctx, z: number): void {
  for (const [xa, xb] of [[c.lay.laneL - 1.6, c.lay.x0 - 0.9], [c.lay.x1 + 0.9, c.lay.laneR + 1.6]] as const) {
    for (let x = xa; x < xb; x += 0.55) blk(c.m, '#F4F1E8', x, STREET_Y, z, 0.28, 0.012, 1.3);
  }
}

/**
 * Office Park noon: a row of glass towers behind the queue, lobby doors, planter trees, benches,
 * bollards, and painted parking bays with parked cars along both sides.
 * @param c - context
 */
function officePark(c: Ctx): void {
  const glass = ['#6FA8DC', '#8FC0E8', '#7FB3D9'];
  let x = c.xa;
  let i = 0;
  while (x < c.xb) {
    const w = 2.4 + c.rnd() * 1.1;
    const h = 3.6 + c.rnd() * 2.6;
    const cx = x + w / 2;
    const zf = c.lay.frontZ;
    blk(c.m, glass[i % 3]!, cx, 0, zf - 1.5, w, h, 3);
    // Window bands, white mullions and a roof plant box: reads as a glass tower from above.
    for (let y = 0.9; y < h - 0.3; y += 0.62) blk(c.m, '#4F86C6', cx, y, zf + 0.01, w - 0.15, 0.3, 0.03);
    for (let mx = x + 0.6; mx < x + w - 0.2; mx += 0.85) blk(c.m, '#F4F7FB', mx, 0, zf + 0.02, 0.05, h, 0.03);
    blk(c.m, '#F4F7FB', cx, h, zf - 1.5, w + 0.1, 0.12, 3.1);
    blk(c.m, '#C9D2DE', cx + (c.rnd() - 0.5) * w * 0.4, h + 0.12, zf - 1.8, 0.8, 0.35, 0.6);
    // Lobby: a dark glass door under a white canopy.
    blk(c.m, '#2F4A78', cx, 0, zf + 0.02, 0.9, 0.75, 0.03);
    blk(c.m, '#FFFFFF', cx, 0.78, zf + 0.25, 1.3, 0.07, 0.5);
    x += w + 0.15;
    i++;
  }
  // Planter trees and benches along the building line, clear of the queue.
  for (let tx = c.xa + 1; tx < c.xb; tx += 3.3 + c.rnd()) {
    blk(c.m, '#E2683A', tx, 0, c.lay.frontZ + 0.7, 0.7, 0.3, 0.5);
    tree(c, tx, c.lay.frontZ + 0.7, 0.8, ['#3FB44A', '#7FD65A', '#2A8F43'], 0.3);
  }
  for (const bx of [c.lay.hatchMin - 3.4, c.lay.hatchMax + 3.2]) bench(c, bx, -3.05);
  // Bollards along the curb.
  for (let bx = c.xa; bx < c.xb; bx += 1.4) if (Math.abs(bx - c.lay.cx) > 3.4) blk(c.m, '#F26B1D', bx, 0, c.lay.curbZ - 0.25, 0.14, 0.32, 0.14);
  // Parking: bays, parked cars of different colours, and a lamp each side.
  const paints = ['#E8432E', '#F4F1E8', '#2547C9', '#F4A81D', '#2BA84A'];
  for (const bx of [c.lay.bayL, c.lay.bayR]) {
    bays(c, bx);
    let z = c.lay.z0 + 0.6;
    for (let k = 0; k < 5; k++) {
      if (c.rnd() > 0.35) parkedCar(c, bx, z + 0.1, paints[Math.floor(c.rnd() * paints.length)]!, bx > c.lay.cx);
      z += 2.1;
    }
  }
  laneDashes(c, '#F4F1E8');
  lamp(c, c.lay.x0 - 0.25, c.lay.curbZ - 0.5, '#FFF3C4', null);
}

/**
 * Golden boulevard: a row of big autumn trees, a low park wall, classic lamps, benches, flower
 * beds, a green bike lane each side, and fallen leaves scattered on the ground.
 * @param c - context
 */
function boulevard(c: Ctx): void {
  const crowns: [string, string, string][] = [
    ['#E8852B', '#F2B82E', '#C9482E'],
    ['#F2B82E', '#E8852B', '#9DBE55'],
    ['#6FAE3E', '#9DBE55', '#3E8E3A'],
    ['#C9482E', '#E8852B', '#F2B82E'],
  ];
  let i = 0;
  for (let x = c.xa; x < c.xb; x += 2.5 + c.rnd() * 0.5) {
    tree(c, x, c.lay.frontZ + (i % 2) * 0.35, 1.3 + c.rnd() * 0.3, crowns[i % crowns.length]!);
    i++;
  }
  // Low brick wall, then a lawn with a second row of taller trees: the park behind the boulevard.
  blk(c.m, '#C98B6B', c.lay.cx, 0, c.lay.frontZ - 1.1, c.xb - c.xa, 0.5, 0.35);
  blk(c.m, c.t.grass, c.lay.cx, 0, c.lay.frontZ - 0.35, c.xb - c.xa, 0.05, 1.0);
  blk(c.m, c.t.grass, c.lay.cx, 0, c.lay.frontZ - 4.3, c.xb - c.xa, 0.06, 5.4);
  for (let x = c.xa + 1; x < c.xb; x += 3.1 + c.rnd()) tree(c, x, c.lay.frontZ - 2.2 - c.rnd() * 1.6, 1.7 + c.rnd() * 0.4, crowns[(i++ + 1) % crowns.length]!);
  for (let x = c.xa; x < c.xb; x += 1.2) blk(c.m, '#6B4A33', x, 0, c.lay.frontZ - 1.3, 0.05, 0.3, 0.05);
  // Classic lamps and benches facing the queue.
  for (let x = c.xa + 2; x < c.xb; x += 5) if (Math.abs(x - c.lay.cx) > 3.2) lamp(c, x, -3.0, '#FFE2A8', null);
  for (const bx of [c.lay.hatchMin - 3.6, c.lay.hatchMax + 3.4]) bench(c, bx, -3.05);
  // Flower beds in colour blocks.
  for (const [fx, col] of [[c.lay.hatchMin - 2, '#FF4F5E'], [c.lay.hatchMax + 2, '#FFD23F'], [c.lay.x0 - 1, '#FF8FC2']] as const) {
    blk(c.m, '#A86F3A', fx, 0, -3.1, 1.1, 0.2, 0.5);
    for (let k = 0; k < 5; k++) c.m.add(sphere(0.1, 6, 5), k % 2 ? col : '#3FB44A', { pos: [fx - 0.4 + k * 0.2, 0.28, -3.1] });
  }
  // Green bike lanes either side of the truck, with white arrows and a dashed car lane edge.
  for (const bx of [c.lay.bayL, c.lay.bayR]) {
    blk(c.m, '#4FA365', bx, STREET_Y, (c.lay.z0 + c.lay.z1) / 2 + 3, 1.0, 0.012, c.lay.z1 - c.lay.z0 + 12);
    for (let z = c.lay.z0; z < c.lay.z1 + 6; z += 3) {
      blk(c.m, '#F4F1E8', bx, STREET_Y + 0.003, z, 0.08, 0.012, 0.9);
      blk(c.m, '#F4F1E8', bx - 0.12, STREET_Y + 0.003, z + 0.5, 0.2, 0.012, 0.07);
    }
  }
  laneDashes(c, '#F6E7B8');
  // Leaves on the ground: warm discs of three colours, tipped by hand-made randomness.
  const leaf = ['#E8852B', '#F2B82E', '#C9482E', '#9DBE55'];
  for (let k = 0; k < 70; k++) {
    const lx = c.xa + c.rnd() * (c.xb - c.xa);
    const onRoad = c.rnd() > 0.7;
    const lz = onRoad ? c.lay.z0 + c.rnd() * 9 : -1.4 - c.rnd() * 3.2;
    if (!onRoad && Math.abs(lx - c.lay.cx) < (c.lay.hatchMax - c.lay.hatchMin) / 2 + 1.1 && lz > -3) continue;
    if (onRoad && lx > c.lay.x0 - 0.5 && lx < c.lay.x1 + 0.5) continue;
    disc(c.m, leaf[k % leaf.length]!, lx, onRoad ? STREET_Y + 0.012 : 0.012, lz, 0.09 + c.rnd() * 0.06, 0.7);
  }
}

/**
 * Rainy city street: tall shop-front buildings with awnings, lit windows and neon signs, street
 * lamps, a traffic light, puddles with a pale sheen on pavement and road, and a zebra crossing.
 * @param c - context
 */
function cityStreet(c: Ctx): void {
  const walls = ['#C98E8E', '#8E9DC9', '#C9B58E', '#9DBFA6', '#B79DC9'];
  const awn = ['#E8432E', '#F4A81D', '#2BA84A', '#7B4FD6', '#1FA79B'];
  const neon = ['#FF4F81', '#4FE3FF', '#FFD23F', '#9DFF6B'];
  let x = c.xa;
  let i = 0;
  while (x < c.xb) {
    const w = 2.3 + c.rnd() * 1.0;
    const h = 4 + c.rnd() * 3.2;
    const cx = x + w / 2;
    const zf = c.lay.frontZ;
    blk(c.m, walls[i % walls.length]!, cx, 0, zf - 1.6, w, h, 3.2);
    blk(c.m, '#F2EEE6', cx, h, zf - 1.6, w + 0.08, 0.14, 3.3);
    // Shop front: dark glass, a striped awning slab, and a neon sign above it.
    blk(c.m, '#2B2F45', cx, 0, zf + 0.01, w - 0.3, 0.9, 0.04);
    c.l.add(new THREE.BoxGeometry(w - 0.5, 0.35, 0.03), '#FFD9A0', { pos: [cx, 0.45, zf + 0.04] });
    c.m.add(new THREE.BoxGeometry(w - 0.1, 0.06, 0.6), awn[(i + 1) % awn.length]!, { pos: [cx, 1.05, zf + 0.3], rot: [0.3, 0, 0] });
    c.l.add(new THREE.BoxGeometry(w * 0.5, 0.14, 0.03), neon[i % neon.length]!, { pos: [cx, 1.5, zf + 0.03] });
    // Upper windows, some lit warm, others dark glass.
    for (let wy = 1.9; wy < h - 0.4; wy += 0.85) {
      for (let wx = x + 0.45; wx < x + w - 0.3; wx += 0.8) {
        if (c.rnd() > 0.45) c.l.add(new THREE.BoxGeometry(0.4, 0.45, 0.03), '#FFC878', { pos: [wx, wy, zf + 0.02] });
        else blk(c.m, '#3A4570', wx, wy - 0.22, zf + 0.02, 0.4, 0.45, 0.03);
      }
    }
    x += w + 0.1;
    i++;
  }
  // Street lamps with a warm glow, and a traffic light on the right kerb.
  for (const lx of [c.lay.x0 - 0.2, c.lay.x1 + 0.2, c.lay.hatchMin - 3.6, c.lay.hatchMax + 3.6]) lamp(c, lx, c.lay.curbZ - 0.45, '#FFD9A0', null);
  const tx = c.lay.x1 + 1.0;
  c.m.add(cyl(0.05, 0.06, 2.1, 6), '#3A3F4B', { pos: [tx, 1.05, c.lay.curbZ - 0.5] });
  blk(c.m, '#25262D', tx, 1.7, c.lay.curbZ - 0.5, 0.26, 0.7, 0.22);
  c.l.add(sphere(0.07, 6, 5), '#FF3B3B', { pos: [tx, 2.2, c.lay.curbZ - 0.36] });
  c.l.add(sphere(0.06, 6, 5), '#5A4A10', { pos: [tx, 2.05, c.lay.curbZ - 0.36] });
  c.l.add(sphere(0.06, 6, 5), '#124A22', { pos: [tx, 1.9, c.lay.curbZ - 0.36] });
  // Puddles: pale discs with a brighter ring, on the pavement and the road.
  for (let k = 0; k < 24; k++) {
    const px = c.xa + c.rnd() * (c.xb - c.xa);
    const onRoad = k % 3 === 0;
    const pz = onRoad ? c.lay.z0 + c.rnd() * 9 : -1.5 - c.rnd() * 2.8;
    if (onRoad && px > c.lay.x0 - 0.3 && px < c.lay.x1 + 0.3) continue;
    if (!onRoad && pz > -3.05 && px > c.lay.hatchMin - 0.8 && px < c.lay.hatchMax + 0.8) continue;
    const y = onRoad ? STREET_Y + 0.014 : 0.014;
    const r = 0.35 + c.rnd() * 0.4;
    disc(c.m, '#7E8FB8', px, y, pz, r, 0.65);
    disc(c.m, '#A9B8DA', px - r * 0.2, y + 0.002, pz - 0.04, r * 0.55, 0.5);
  }
  zebra(c, c.lay.z0 + 6.4);
  laneDashes(c, '#F2C94C');
}

/**
 * Night market: stalls with striped canopies, lanterns and neon signs along the building line,
 * strings of bulbs over the pavement, lamp posts with light pools, stools, and a lit skyline.
 * @param c - context
 */
function nightMarket(c: Ctx): void {
  const canopy = ['#FF4F81', '#FFC857', '#4FE3FF', '#9DFF6B'];
  const neon = ['#FF4F81', '#4FE3FF', '#FFD23F', '#C98BFF'];
  let i = 0;
  for (let x = c.xa; x < c.xb; x += 3.1) {
    const zf = c.lay.frontZ;
    // Back panel, counter and a striped slab canopy of alternating colours.
    blk(c.m, '#3A3470', x, 0, zf - 1.0, 2.5, 2.2, 0.2);
    blk(c.m, '#A86F3A', x, 0, zf - 0.2, 2.3, 0.6, 0.55);
    for (let k = 0; k < 6; k++) c.m.add(new THREE.BoxGeometry(0.4, 0.06, 0.9), canopy[(k + i) % 2 === 0 ? i % canopy.length : (i + 1) % canopy.length]!, { pos: [x - 1.0 + k * 0.4, 1.7, zf - 0.35], rot: [0.28, 0, 0] });
    // Neon sign on the back panel, lanterns hanging from the canopy, goods on the counter.
    c.l.add(new THREE.BoxGeometry(1.2, 0.16, 0.03), neon[i % neon.length]!, { pos: [x, 1.95, zf - 0.88] });
    for (const lx of [-0.8, 0, 0.8]) c.l.add(sphere(0.12, 6, 5), '#FFB36B', { pos: [x + lx, 1.45, zf + 0.1] });
    for (let k = 0; k < 5; k++) c.m.add(sphere(0.1, 6, 5), ['#E8432E', '#F2B630', '#5FCB4E'][k % 3]!, { pos: [x - 0.8 + k * 0.4, 0.68, zf - 0.2] });
    disc(c.l, '#7468C4', x, 0.012, zf + 0.9, 0.8, 0.55);
    // Stools in front of some stalls.
    if (i % 2 === 0) for (const sx of [-0.5, 0.5]) c.m.add(cyl(0.14, 0.14, 0.34, 8), '#FF4F81', { pos: [x + sx, 0.17, zf + 1.0] });
    i++;
  }
  // Lamp posts with a bright pool, and strings of bulbs across the walkway.
  for (let x = c.xa + 1.5; x < c.xb; x += 4.3) if (Math.abs(x - c.lay.cx) > 3) lamp(c, x, c.lay.curbZ - 0.45, '#FFE9A8', '#7468C4');
  const bulbs = ['#FFE9A8', '#FF8FC2', '#FFB36B', '#9FE8FF'];
  for (let x = c.xa; x < c.xb - 4; x += 4) {
    for (let k = 0; k <= 8; k++) {
      const u = k / 8;
      const sag = Math.sin(u * Math.PI) * 0.35;
      c.l.add(sphere(0.06, 5, 4), bulbs[(k + Math.round(x)) % bulbs.length]!, { pos: [x + u * 4, 2.35 - sag, c.lay.frontZ + 0.4] });
    }
  }
  // Bunting between the lamp posts on the truck side.
  const cols = ['#FF4F81', '#FFC857', '#4FE3FF', '#C98BFF'];
  for (let x = c.xa; x < c.xb; x += 0.5) c.m.add(flag(0.25, 0.28), cols[Math.round(x * 2) % cols.length]!, { pos: [x, 2.1 - Math.sin(((x - c.xa) % 4) / 4 * Math.PI) * 0.3, c.lay.frontZ + 1.2] });
  // Distant skyline: dark towers with lit windows, only the upper parts show in portrait.
  for (let x = c.xa; x < c.xb; x += 2.2 + c.rnd()) {
    const h = 5 + c.rnd() * 5;
    blk(c.m, '#26224A', x, 0, -8.5, 2 + c.rnd(), h, 2);
    for (let k = 0; k < 6; k++) c.l.add(new THREE.BoxGeometry(0.16, 0.2, 0.03), c.rnd() > 0.5 ? '#FFD07A' : '#7FD0FF', { pos: [x - 0.6 + c.rnd() * 1.2, 1 + c.rnd() * (h - 1.5), -7.47] });
  }
  // Painted lane dashes down the road.
  laneDashes(c, '#FFC857');
}

const BUILDERS: Record<SceneryKind, (c: Ctx) => void> = { officePark, boulevard, cityStreet, nightMarket };

/** Merged geometry of one street. */
export interface Scenery {
  matte: THREE.BufferGeometry;
  lamp: THREE.BufferGeometry;
}

/**
 * Build a scenery set for a level as two merged geometries.
 * @param kind - which scenery set
 * @param level - level whose truck the scenery surrounds
 * @param theme - level theme (ground colours)
 * @param seed - decoration seed, so each level's props are the same on every visit
 * @returns lit and unlit geometry, to draw with the matte and lamp materials
 */
export function buildScenery(kind: SceneryKind, level: LevelDef, theme: Theme, seed: number): Scenery {
  const lay = envLayout(level);
  const c: Ctx = {
    m: new ModelBuilder(),
    l: new ModelBuilder(),
    lay,
    t: theme,
    rnd: decoRandom(seed),
    xa: lay.cx - 16,
    xb: lay.cx + 16,
    cols: level.cols,
    rows: level.rows,
  };
  BUILDERS[kind](c);
  // The same low-ground darkening the truck gets, so props sit on the pavement.
  const matte = shade(c.m.build(), { floor: 0, reach: 0.7, strength: 0.28, tint: theme.shadowTint });
  return { matte, lamp: c.l.build() };
}
