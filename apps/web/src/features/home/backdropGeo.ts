import * as THREE from 'three';
import { cyl, decoRandom } from '../../rendering/models/build';
import { ModelBuilder, MOTION } from '../../rendering/models/build';
import { lifeguardTowerMonster, lifeguardTowerPod, lifeguardTowerPortrait, lifeguardTowerStairs, lighthouse, matkotPlayers, portWallGate, bikeCluster, coffeeKiosk } from '../../rendering/geo/landmarks/landmarksCoast';
import { C, bench, clockTower, fishingBoat, palm, sailboat, stoneHouse, umbrella } from '../../rendering/geo/landmarks/mapModels';
import { sitter, sitterPair } from './peopleModels';
import { TLV, azrieliTower, chairRow, crane, glassSlab, hotelSlab, promLamp, shadeHut, stoneBlobs, tram, whiteCityBlock } from './backdropModels';
import type { BackdropModel } from './backdropModels';

/**
 * Geometry of the 3D title backdrop: Tel Aviv at sunset seen across the bay, rebuilt as layered
 * low-poly. From the camera: the sea, Jaffa's old port and clock tower (left), then beachfront
 * hotels, the White City row, and the Azrieli trio with glass towers fading into haze (right), the
 * sun low behind and left of the truck, and the beach and promenade the truck stands on in front.
 * Everything solid is baked into ONE merged vertex-colour mesh, with depth haze, sun-side orange
 * rim light and lavender shade painted into the vertex colours at build time (so one unlit
 * material draws it). Lit windows and lamps, the sky, clouds, the sea and the sun's sea path are
 * four small extra meshes: the whole backdrop is about eight draw calls however many buildings.
 *
 * Coordinates: the camera looks down -z; the truck stands at z = 0 on the promenade at y = GROUND_Y.
 * Layout is written in "apparent" units (what it measures if it stood at the truck's depth) and
 * scaled by `depthK` for its real distance, so a building's size and screen x do not depend on how
 * far back it stands; only its overlap and parallax do. Far shores stand at eye level minus a small
 * "drop" so they sit on the horizon above the truck's roof, which is what makes the skyline visible
 * on a tall phone.
 */

/** Where the promenade top sits in the home scene, in world y (the truck's wheels rest here). */
export const GROUND_Y = -3.05;
/** Camera height at rest: the sky's horizon line (eye level) sits at this world y. */
export const EYE_Y = 1.3;
/** The camera's usual distance, used to turn apparent sizes into world sizes. */
const REF_DIST = 21;
/** How far below the promenade the sea surface lies. */
export const WATER_DROP = 0.3;
/** Sunset palette from the study. navy, stone, stoneDark and bikeLane differ on purpose from the map's `C` (rendering/geo/landmarks/mapModels.ts): the home backdrop is graded for sunset, so it keeps its own values. */
const PAL = {
  skyTop: '#3F4E8C',
  skyUpper: '#6C5A9A',
  skyMid: '#C26A9C',
  skyLow: '#F0817A',
  skyHorizon: '#FF9A4D',
  sunCore: '#FFE29A',
  sunGlow: '#FFB347',
  seaFar: '#3B6E9E',
  seaNear: '#2A8FA8',
  seaPath: '#FF9F7A',
  foam: '#F7EFE3',
  sand: '#E8C58E',
  sandShade: '#C99A68',
  paving: '#BDB2A4',
  pavingLine: '#9C9186',
  boardwalk: '#C9A36B',
  bikeLane: '#4C9A6A',
  navy: '#20376B',
  stone: '#D9B98A',
  stoneDark: '#B98C5E',
  cloudLit: '#FF8A72',
  cloudShade: '#8B6AA0',
  haze: '#D79BB6',
  rim: '#FFB170',
  shade: '#8F7FB0',
} as const;

/** Sky and sea are drawn this far behind the truck (world z, negative). Far plane must exceed it. */
export const SKY_Z = -200;
/** Gap between stacked sky layers (gradient, sun, slices), in world units: wide enough that depth precision never makes them fight. */
const SKY_LAYER_GAP = 3;
/** Sun: apparent x, radius and height of its centre above the horizon (left of the truck, low). */
export const SUN_X = -0.85;
const SUN_RADIUS = 0.8;
const SUN_RISE = 0.12;
/** Poster-style slices across the lower sun, as [bottom, height] fractions of the radius from the sun's centre. */
const SUN_SLICES: readonly [number, number][] = [
  [-0.5, 0.07],
  [-0.25, 0.1],
  [0, 0.14],
];
/** Sky gradient stops: apparent height above the horizon, colour. */
const SKY_STOPS: readonly [number, string][] = [
  [-60, PAL.skyHorizon],
  [0, PAL.skyHorizon],
  [1.3, PAL.skyLow],
  [2.6, PAL.skyMid],
  [4.4, PAL.skyUpper],
  [7, PAL.skyTop],
  [80, PAL.skyTop],
];
/** Rows of the sea (world z, near to far); their count sets how finely the gradient and foam read. */
const SEA_ROWS = [-3, -6, -10, -16, -26, -44, -80, -140, -200] as const;
/** Half the sea's width in apparent units: wide enough for any window up to about 3:1. */
const SEA_HALF = 22;
/** World units one foam tile spans along x, in apparent units. */
export const SEA_TILE = 3.2;
/** How far promenade overlays (lines, lanes, boardwalk) stand above the paving, in world units. */
const TILE_LIFT = 0.04;
/** Direction toward the sun (it sets behind and left of the truck), used to paint rim light and shade. */
const SUN_DIR = new THREE.Vector3(-0.75, 0.25, -0.6).normalize();
/** Depth haze: starts this far behind the truck, is full over HAZE_SPAN, and never covers more than HAZE_MAX. */
const HAZE_START = 14;
const HAZE_SPAN = 150;
const HAZE_MAX = 0.4;
/** How strongly sun-facing faces take the orange rim and shaded faces the lavender. */
const RIM_AMOUNT = 0.5;
const SHADE_AMOUNT = 0.22;

/**
 * Scale factor of something placed at depth z relative to the truck's depth.
 * @param z - world z (negative is behind the truck)
 * @returns the multiplier from apparent units to world units
 */
export function depthK(z: number): number {
  return (REF_DIST - z) / REF_DIST;
}

/**
 * World y of a far shore's base: eye level minus a small apparent drop, so it sits on the horizon.
 * @param z - depth of the shore
 * @param drop - apparent units below the horizon (bigger = nearer the viewer on screen)
 * @returns world y
 */
function shoreY(z: number, drop: number): number {
  return EYE_Y - drop * depthK(z);
}

/** Everything the backdrop component needs. */
export interface BackdropGeos {
  /** Solid scene: ground, hill, towers, palms, umbrellas, boats; lighting is painted into its colours. */
  solid: THREE.BufferGeometry;
  /** Unlit lit-window and lamp parts. */
  glow: THREE.BufferGeometry;
  /** Sky gradient, sun and its slices. */
  sky: THREE.BufferGeometry;
  /** Flat cloud puffs, drifting as one piece. */
  clouds: THREE.BufferGeometry;
  /** The sea strip, with uvs for the scrolling foam texture. */
  sea: THREE.BufferGeometry;
  /** The pink sun path on the water. */
  path: THREE.BufferGeometry;
  /** World position of the sun's centre. */
  sunAt: THREE.Vector3;
  /** World radius of the sun. */
  sunRadius: number;
}

/** A prop to place: a model and where it stands. */
interface Put {
  model: BackdropModel;
  /** Apparent x (screen-ish position at the truck's depth). */
  x: number;
  /** Real depth. */
  z: number;
  /** Apparent size multiplier. */
  s: number;
  /** Turn about y. */
  rot?: number;
  /** Base height (world y) instead of the ground. */
  y?: number;
  /** Extra stretch of height only (tall thin palms). */
  sy?: number;
}

/**
 * Place a prop into the two bakers.
 * @param solid - solid baker
 * @param glow - glow baker
 * @param p - the placement
 * @param phase - motion phase (unused by the backdrop's static material, kept for the baker)
 */
function put(solid: ModelBuilder, glow: ModelBuilder, p: Put, phase: number): void {
  const k = depthK(p.z);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(p.x * k, p.y ?? GROUND_Y, p.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot ?? 0),
    new THREE.Vector3(p.s * k, p.s * k * (p.sy ?? 1), p.s * k),
  );
  solid.place(p.model.solid, m, phase);
  if (p.model.glow) glow.place(p.model.glow, m, phase);
}

/**
 * A flat colour box.
 * @param b - baker
 * @param color - paint
 * @param x0 - left edge (world)
 * @param x1 - right edge
 * @param z0 - back edge
 * @param z1 - front edge
 * @param y0 - bottom
 * @param y1 - top
 */
function slab(b: ModelBuilder, color: string, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number): void {
  b.add(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), color, { pos: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] });
}

/**
 * The near land: tiled promenade with its boardwalk edge, green bike lane and curb lines, the beach
 * behind it sloping into the sea, and the sand in front.
 * @param b - solid baker
 */
function bakeNearLand(b: ModelBuilder): void {
  const wide = 400;
  // The promenade top sits a hair under the truck's wheels' contact line so they never fight with it,
  // and every overlay is raised by TILE_LIFT, well above depth-buffer noise on phones with 16-bit depth.
  const top = GROUND_Y - 0.02;
  const lift = TILE_LIFT;
  slab(b, PAL.paving, -wide, wide, -1.4, 1.1, top - 0.5, top);
  slab(b, PAL.boardwalk, -wide, wide, -2.3, -1.4, top - 0.5, top + lift);
  slab(b, PAL.bikeLane, -wide, wide, 1.1, 1.8, top - 0.5, top + lift);
  slab(b, PAL.pavingLine, -wide, wide, 1.8, 1.92, top - 0.5, top + lift * 1.5);
  // Tile lines across the paving, every couple of units (only the nearest read at phone size).
  for (let x = -40; x <= 40; x += 2.2) slab(b, PAL.pavingLine, x, x + 0.06, -1.4, 1.1, top, top + lift);
  slab(b, PAL.sand, -wide, wide, 1.92, 60, top - 0.5, top - 0.1);
  slab(b, PAL.sand, -wide, wide, -9, -2.3, top - 0.5, top - 0.12);
  slab(b, PAL.sandShade, -wide, wide, -9.8, -9, top - 0.5, top - 0.3);
}

/**
 * A far shore: a long low slab whose top sits on the horizon, with a dark sandy face toward the sea.
 * @param b - solid baker
 * @param zFront - front edge depth
 * @param depth - how deep it runs back
 * @param drop - apparent drop below the horizon
 * @param x0 - left edge in apparent x (use a large negative for "all the way")
 * @param x1 - right edge in apparent x
 * @param color - top colour
 */
function bakeShore(b: ModelBuilder, zFront: number, depth: number, drop: number, x0: number, x1: number, color: string): void {
  const k = depthK(zFront);
  slab(b, color, x0 * k, x1 * k, zFront - depth, zFront, GROUND_Y - 6, shoreY(zFront, drop));
}

/**
 * Jaffa's hill: stacked faceted stone ridges rising toward the clock tower.
 * @param b - solid baker
 * @param z - depth
 * @param drop - apparent drop
 */
function bakeHill(b: ModelBuilder, z: number, drop: number): void {
  const k = depthK(z);
  const y0 = shoreY(z, drop);
  const rise: readonly [number, number, number][] = [
    [-2.3, 1.1, 0.5],
    [-2.9, 1.7, 0.34],
    [-1.8, 1.3, 0.3],
    [-3.7, 2.0, 0.2],
  ];
  for (const [cx, r, h] of rise) b.add(cyl(r * 0.5 * k, r * k, h * k, 7), (c) => (c.y > y0 + h * k * 0.55 ? PAL.stone : PAL.stoneDark), { pos: [cx * k, y0 + (h * k) / 2, z - 1] });
}

/**
 * The skyline, shore and beach: every prop of the backdrop in depth order.
 * @param solid - solid baker
 * @param glow - glow baker
 */
function bakeProps(solid: ModelBuilder, glow: ModelBuilder): void {
  const rnd = decoRandom(7);
  let n = 0;
  const add = (p: Put): void => put(solid, glow, p, n++ * 0.7);
  const wallTones = [TLV.white, TLV.cream, TLV.white, TLV.sandWall, TLV.white, TLV.ochre, TLV.cream];

  // --- Far shore (z -125): the Azrieli trio, round / square / triangle at 1 : 0.9 : 0.8, then hazy glass towers and cranes.
  const farZ = -125;
  const farY = shoreY(farZ, 0.03);
  bakeShore(solid, farZ, 40, 0.03, 0.6, 90, TLV.sandWall);
  add({ model: azrieliTower('round'), x: 1.0, z: farZ, s: 0.7, y: farY });
  add({ model: azrieliTower('square'), x: 1.68, z: farZ + 1, s: 0.7, y: farY });
  add({ model: azrieliTower('triangle'), x: 2.36, z: farZ + 2, s: 0.7, y: farY });
  for (let i = 0; i < 22; i++) {
    const x = 3.3 + i * 0.52 + rnd() * 0.25;
    add({ model: glassSlab(22 + Math.floor(rnd() * 18), 0.5 + rnd() * 0.3, i % 3 ? TLV.glass : TLV.glassDark), x, z: farZ - 4 - (i % 3) * 5, s: 0.42 + rnd() * 0.12, y: farY });
  }
  add({ model: crane(), x: 3.7, z: farZ - 8, s: 0.5, y: farY });
  add({ model: crane(), x: 6.4, z: farZ - 10, s: 0.45, y: farY });

  // --- Beachfront hotels (z -115): chunky slabs, one striped teal / blue / orange / yellow.
  const hotelZ = -115;
  const hotelY = shoreY(hotelZ, 0.09);
  bakeShore(solid, hotelZ, 30, 0.09, 0.2, 90, TLV.sandWall);
  const hotels: [number, number, number, string][] = [
    [0.75, 13, 1.0, 'striped'],
    [1.55, 10, 0.95, TLV.cream],
    [2.35, 12, 1.0, TLV.white],
    [3.2, 9, 0.9, TLV.sandWall],
  ];
  for (const [x, floors, w, wall] of hotels) add({ model: hotelSlab(floors, w, wall), x, z: hotelZ, s: 0.62, y: hotelY });
  for (let i = 0; i < 12; i++) add({ model: hotelSlab(8 + Math.floor(rnd() * 6), 0.9 + rnd() * 0.3, wallTones[i % wallTones.length]!), x: 4.1 + i * 0.85, z: hotelZ - (i % 2) * 4, s: 0.62, y: hotelY });

  // --- The White City row (z -78): 3 to 5 storey cubes, rounded corners, balconies, rooftop kit.
  const wcZ = -78;
  const wcY = shoreY(wcZ, 0.16);
  bakeShore(solid, wcZ, 24, 0.16, 0.2, 90, TLV.sandWall);
  for (let i = 0; i < 22; i++) {
    const x = 0.5 + i * 0.7;
    const floors = 3 + ((i * 7) % 3);
    const near = i < 6;
    add({ model: whiteCityBlock(floors, 0.95 + (i % 2) * 0.15, 0.55, wallTones[i % wallTones.length]!, near, i % 2 === 0), x, z: wcZ - (i % 3) * 2, s: 0.7, y: wcY });
  }
  add({ model: tram(), x: 1.2, z: wcZ + 4, s: 0.55, y: wcY });

  // --- Jaffa (z -90, left): sandstone hill, the clock tower, honey-stone houses, the old port.
  const jaffaZ = -90;
  const jaffaY = shoreY(jaffaZ, 0.1);
  bakeShore(solid, jaffaZ, 30, 0.1, -90, -1.5, PAL.stone);
  bakeHill(solid, jaffaZ, 0.1);
  const jk = depthK(jaffaZ);
  add({ model: { solid: clockTower().solid }, x: -2.3, z: jaffaZ - 2, s: 0.5, y: jaffaY + 0.5 * jk });
  const houses: [number, number, 'flat' | 'dome' | 'tile', number][] = [
    [-1.85, 0.4, 'dome', 0.28],
    [-2.8, 0.45, 'flat', 0.3],
    [-3.25, 0.38, 'tile', 0.2],
    [-3.9, 0.42, 'flat', 0.08],
  ];
  for (const [x, h, roof, up] of houses) add({ model: stoneHouse(C.stoneLight, 0.55, h, roof), x, z: jaffaZ + 1, s: 0.55, y: jaffaY + up * jk });
  for (let i = 0; i < 14; i++) add({ model: stoneHouse(i % 2 ? C.stone : C.stoneLight, 0.5 + rnd() * 0.2, 0.35 + rnd() * 0.3, (['flat', 'dome', 'tile'] as const)[i % 3]!), x: -4.6 - i * 0.6 - rnd() * 0.3, z: jaffaZ + (i % 3) * 4, s: 0.5, y: jaffaY });
  add({ model: portWallGate(), x: -1.75, z: jaffaZ + 9, s: 0.5, y: jaffaY - 0.04 * jk });
  add({ model: lighthouse(), x: -3.4, z: jaffaZ + 8, s: 0.55, y: jaffaY - 0.04 * jk });

  // --- The sea: fishing boats and sailboats.
  const boats: [number, number, string, boolean][] = [
    [-0.5, -34, PAL.seaPath, true],
    [0.9, -52, C.blue, true],
    [-1.6, -62, C.yellow, false],
    [-3.7, -46, C.red, true],
    [4.1, -40, TLV.orange, true],
    [7.5, -58, C.blue, true],
    [-8.5, -42, C.yellow, true],
    [-6.2, -66, TLV.teal, false],
  ];
  for (const [x, z, hull, sail] of boats) add({ model: sail ? sailboat(hull) : fishingBoat(hull), x, z, s: 1.4, y: GROUND_Y - WATER_DROP, rot: x > 0 ? 0.3 : -0.2 });

  // --- Behind the promenade: the beach (visible beside the truck on wide windows).
  const towers = [lifeguardTowerStairs, lifeguardTowerPortrait, lifeguardTowerPod, lifeguardTowerMonster];
  [[-4.6, -5.0], [6.4, -5.4], [-9.4, -6.0], [10.8, -5.6]].forEach(([x, z], i) => add({ model: towers[i % towers.length]!(), x: x!, z: z!, s: 2.5, rot: i % 2 ? -0.3 : 0.25 }));
  const pastel = [TLV.white, '#F6D6E0', '#CDE8F0', TLV.yellow, TLV.white, '#D8F0E0'];
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (2.3 + Math.floor(i / 2) * 1.5 + rnd() * 0.5);
    const z = -3.4 - rnd() * 3.6;
    add({ model: umbrella(pastel[i % pastel.length]!), x, z, s: 2.2 + rnd() * 0.4 });
    if (i % 2 === 0) add({ model: chairRow(3 + (i % 3)), x: x + 0.5 * side, z: z + 0.9, s: 2.3, rot: Math.PI });
  }
  // Sunbathers on towels between the umbrellas (the strollers are animated, in StreetLife).
  const sandY = GROUND_Y - 0.14;
  const sunbathers: [number, number, number, number, boolean][] = [
    [-3.7, -5.6, 0, 0.3, false],
    [3.9, -4.7, 1, -0.4, true],
    [-5.3, -3.6, 2, 0.1, false],
    [6.3, -6.3, 3, 0.5, true],
    [-8.1, -6.0, 4, -0.2, true],
    [9.3, -5.0, 5, 0.2, false],
    [-2.6, -7.0, 2, 0.2, true],
    [1.6, -6.6, 4, -0.1, false],
  ];
  for (const [x, z, i, rot, pair] of sunbathers) add({ model: pair ? sitterPair(i) : sitter(i), x, z, s: 3, y: sandY, rot });
  add({ model: matkotPlayers(), x: -3.1, z: -4.4, s: 2.4 });
  add({ model: matkotPlayers(), x: 5.2, z: -3.7, s: 2.4, rot: 0.4 });
  add({ model: shadeHut(), x: -6.5, z: -4.0, s: 2.6 });
  add({ model: shadeHut(), x: 8.4, z: -4.2, s: 2.6, rot: 0.3 });
  // Thin tall palms rising behind the truck's roof line and at both edges: the layered depth cue.
  const palmSpots: [number, number, number][] = [
    [-2.3, -3.4, 1.9],
    [2.5, -3.0, 1.9],
    [-3.8, -3.8, 2.6],
    [4.2, -4.2, 2.6],
    [-6.2, -3.2, 2.8],
    [7.4, -3.4, 2.8],
    [-9.0, -4.6, 2.8],
    [10.2, -5.0, 2.8],
  ];
  palmSpots.forEach(([x, z, s], i) => add({ model: palm(i * 1.3), x, z, s, sy: 1.55 }));

  // --- On the promenade: lamps, benches, seat blobs, scooters and a kiosk; kept to the window's edges so the truck stays clear.
  for (const x of [-8.5, -5.4, 5.4, 8.5]) add({ model: promLamp(), x, z: -1.7, s: 3.2, rot: x > 0 ? Math.PI : 0 });
  add({ model: bench(), x: -6.4, z: -1.0, s: 3.2 });
  add({ model: bench(), x: 6.6, z: -1.0, s: 3.2, rot: Math.PI });
  add({ model: stoneBlobs(), x: -7.6, z: 0.4, s: 3.0 });
  add({ model: stoneBlobs(), x: 8.0, z: 0.5, s: 3.0 });
  add({ model: bikeCluster(), x: -9.6, z: 0.5, s: 2.6 });
  add({ model: coffeeKiosk(), x: 10.2, z: -0.6, s: 2.4, rot: -0.3 });

  // --- Front sand at the window's far edges only (never beside the truck).
  const front: [number, number, number][] = [
    [-11, 6.0, 2.9],
    [11.5, 6.5, 3.0],
    [-14, 9.0, 2.9],
    [14.5, 10.0, 3.0],
  ];
  front.forEach(([x, z, s], i) => add({ model: palm(i * 2.1 + 0.4), x, z, s, sy: 1.5 }));
  for (const [x, z, c] of [[-9.4, 4.2, '#F6D6E0'], [9.8, 4.4, TLV.white], [-13, 3.4, '#CDE8F0'], [13.4, 3.8, TLV.yellow]] as const) add({ model: umbrella(c), x, z, s: 3.0 });
}

/**
 * Paint lighting into a finished solid geometry's vertex colours: depth haze toward lavender-pink,
 * an orange rim on faces toward the setting sun and a lavender shade on faces away from it.
 * Baked once, so the scene needs no lights and the far skyline stays a cheap silhouette.
 * @param geo - non-indexed geometry with position, normal and color attributes (changed in place)
 */
function paintSunset(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position!;
  const nor = geo.attributes.normal!;
  const col = geo.attributes.color!;
  const c = new THREE.Color();
  const hazeC = new THREE.Color(PAL.haze);
  const rimC = new THREE.Color(PAL.rim);
  const shadeC = new THREE.Color(PAL.shade);
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    c.setRGB(col.getX(i), col.getY(i), col.getZ(i));
    n.set(nor.getX(i), nor.getY(i), nor.getZ(i));
    const lit = n.dot(SUN_DIR);
    const haze = THREE.MathUtils.clamp((-pos.getZ(i) - HAZE_START) / HAZE_SPAN, 0, 1) * HAZE_MAX;
    // Shade and rim fade a little with distance, where the haze takes over; near things keep them gently.
    if (lit > 0.2) c.lerp(rimC, Math.min(1, (lit - 0.2) / 0.6) * RIM_AMOUNT * (1 - haze));
    else if (lit < 0) c.lerp(shadeC, Math.min(1, -lit) * SHADE_AMOUNT * (1 - haze * 0.5));
    c.lerp(hazeC, haze);
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
}

/**
 * Piecewise-linear gradient lookup.
 * @param stops - [position, colour] stops, ascending
 * @param v - position
 * @param out - colour to write into
 * @returns out
 */
function gradient(stops: readonly [number, string][], v: number, out: THREE.Color): THREE.Color {
  for (let i = 0; i + 1 < stops.length; i++) {
    const [a, ca] = stops[i]!;
    const [b, cb] = stops[i + 1]!;
    if (v <= b || i + 2 === stops.length) {
      const t = THREE.MathUtils.clamp((v - a) / (b - a), 0, 1);
      return out.set(ca).lerp(new THREE.Color(cb), t);
    }
  }
  return out;
}

/**
 * The sky: a violet-to-magenta-to-orange gradient, the sun with its poster-style slices.
 * @returns the geometry plus the sun's world position and radius
 */
function bakeSky(): { geo: THREE.BufferGeometry; at: THREE.Vector3; radius: number } {
  const k = depthK(SKY_Z);
  const w = 900 * k;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  SKY_STOPS.forEach(([h], i) => {
    const y = EYE_Y + h * k;
    gradient(SKY_STOPS, h, c);
    for (const x of [-w / 2, w / 2]) {
      pos.push(x, y, SKY_Z);
      col.push(c.r, c.g, c.b);
    }
    if (i > 0) {
      const a = (i - 1) * 2;
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const b = new ModelBuilder(MOTION);
  const radius = SUN_RADIUS * k;
  const at = new THREE.Vector3(SUN_X * k, EYE_Y + SUN_RISE * k, SKY_Z + SKY_LAYER_GAP);
  b.add(new THREE.CircleGeometry(radius, 40), PAL.sunCore, { pos: [at.x, at.y, at.z] });
  for (const [from, h] of SUN_SLICES) b.add(new THREE.PlaneGeometry(radius * 2.1, radius * h), PAL.skyHorizon, { pos: [at.x, at.y + radius * (from + h / 2), at.z + SKY_LAYER_GAP] });
  const sun = b.build();
  sun.deleteAttribute('motion');
  sun.deleteAttribute('uv');
  sun.deleteAttribute('normal');
  g.deleteAttribute('uv');
  const merged = mergeSky(g, sun);
  return { geo: merged, at, radius };
}

/**
 * Join the gradient (indexed) and the sun (non-indexed) into one geometry.
 * @param a - gradient quad strip
 * @param b - sun parts
 * @returns one non-indexed geometry with position and color
 */
function mergeSky(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const an = a.toNonIndexed();
  const pos = new Float32Array(an.attributes.position!.array.length + b.attributes.position!.array.length);
  const col = new Float32Array(pos.length);
  pos.set(an.attributes.position!.array as Float32Array, 0);
  col.set(an.attributes.color!.array as Float32Array, 0);
  pos.set(b.attributes.position!.array as Float32Array, an.attributes.position!.array.length);
  col.set(b.attributes.color!.array as Float32Array, an.attributes.position!.array.length);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  an.dispose();
  return g;
}

/**
 * A few flat cloud puffs, lit coral from below and violet on top, as stretched low-poly spheres.
 * @returns merged geometry centred on x = 0, at the sky's depth
 */
function bakeClouds(): THREE.BufferGeometry {
  const b = new ModelBuilder(MOTION);
  const k = depthK(SKY_Z + 20);
  const spots: [number, number, number][] = [
    [-4.2, 1.5, 1.0],
    [3.0, 2.3, 0.8],
    [7.5, 1.4, 1.1],
    [-9.5, 2.6, 0.9],
    [0.8, 3.4, 0.7],
    [12.5, 2.8, 0.8],
    [-13.8, 1.8, 1.0],
  ];
  for (const [x, y, s] of spots) {
    const cy = EYE_Y + y * k;
    for (const [dx, dy, r] of [[0, 0, 1], [0.9, -0.1, 0.75], [-0.9, -0.12, 0.7], [0.4, 0.28, 0.6]] as const) {
      b.add(new THREE.IcosahedronGeometry(0.5 * r, 1), (cc) => (cc.y > cy + 0.02 * k ? PAL.cloudShade : PAL.cloudLit), { pos: [(x + dx * s) * k, EYE_Y + (y + dy * s) * k, SKY_Z + 10], scale: [k * s * 1.7, k * s * 0.6, k * s * 0.4] });
    }
  }
  return b.build();
}

/**
 * The sea as rows of quads receding to the horizon. The uv's v grows with row index (so the gradient
 * and foam lines the texture draws compress toward the horizon the way waves do), and u is divided by
 * each row's depth scale so the foam stays about the same size on screen at every distance.
 * @returns geometry lying at the water level
 */
function bakeSea(): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const y = GROUND_Y - WATER_DROP;
  SEA_ROWS.forEach((z, i) => {
    const k = depthK(z);
    const half = SEA_HALF * k;
    const v = i / (SEA_ROWS.length - 1);
    for (const sx of [-1, 1]) {
      pos.push(sx * half, y, z);
      uv.push((sx * SEA_HALF) / SEA_TILE, v);
    }
    if (i > 0) {
      const a = (i - 1) * 2;
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * The pink path of the sun on the water: a strip straight under the sun, narrow at the horizon and
 * wider near, so on screen it is a vertical glitter lane.
 * @returns geometry just above the water
 */
function bakePath(): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const y = GROUND_Y - WATER_DROP + 0.01;
  const rows = SEA_ROWS.slice(2);
  rows.forEach((z, i) => {
    const k = depthK(z);
    // Wider where closer (in apparent units), centred under the sun's apparent x.
    const half = (0.18 + 0.5 * (1 - i / (rows.length - 1))) * k;
    pos.push(SUN_X * k - half, y, z, SUN_X * k + half, y, z);
    if (i > 0) {
      const a = (i - 1) * 2;
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/**
 * Draw the sea texture: a gradient (v = 0 is near, v = 1 the horizon) with wavy foam lines whose
 * spacing tightens toward the horizon. Tiles horizontally so it can scroll.
 * @returns a repeating canvas texture; the caller disposes it
 */
export function buildSeaTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Canvas y runs top-down while v runs up, so the near colour goes at the bottom.
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, PAL.seaFar);
    grad.addColorStop(0.5, '#3380A6');
    grad.addColorStop(1, PAL.seaNear);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = PAL.foam;
    ctx.lineCap = 'round';
    const rnd = decoRandom(11);
    // Each row of foam is a run of short wavy strokes; rows are closer together near the top (far).
    for (let row = 0; row < 14; row++) {
      const t = (row + 0.5) / 14;
      const y = h * t * 0.97 + 2;
      ctx.globalAlpha = 0.2 + 0.5 * (1 - t);
      ctx.lineWidth = 1.2 + (1 - t) * 2.4;
      const shift = rnd() * w;
      for (let k = 0; k < 3; k++) {
        const x0 = (shift + (k * w) / 3) % w;
        for (const off of [0, -w]) {
          ctx.beginPath();
          ctx.moveTo(x0 + off, y);
          ctx.quadraticCurveTo(x0 + off + 14, y - 5, x0 + off + 28, y);
          ctx.quadraticCurveTo(x0 + off + 42, y + 5, x0 + off + 56, y);
          ctx.stroke();
        }
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Build every geometry of the backdrop. Called once, inside the lazy-loaded scene.
 * @returns the geometries and the sun's placement
 */
export function buildBackdrop(): BackdropGeos {
  const solid = new ModelBuilder(MOTION);
  const glow = new ModelBuilder(MOTION);
  bakeNearLand(solid);
  bakeProps(solid, glow);
  const solidGeo = solid.build();
  paintSunset(solidGeo);
  const sky = bakeSky();
  return {
    solid: solidGeo,
    glow: glow.build(),
    sky: sky.geo,
    clouds: bakeClouds(),
    sea: bakeSea(),
    path: bakePath(),
    sunAt: sky.at,
    sunRadius: sky.radius,
  };
}
