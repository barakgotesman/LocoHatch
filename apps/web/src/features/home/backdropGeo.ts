import * as THREE from 'three';
import { cyl, decoRandom } from '../../rendering/models/build';
import { Baker } from '../map/bake';
import { bauhausPilotis, bauhausShip, bauhausThermometer, towerRound, towerSquare, towerTriangle } from '../map/landmarksCity';
import { lifeguardTowerStairs, lighthouse, portWallGate } from '../map/landmarksCoast';
import { C, bauhaus, clockTower, fishingBoat, lamp, lounger, palm, sailboat, stoneHouse, umbrella } from '../map/mapModels';

/**
 * Geometry of the 3D title backdrop: the poster's Tel Aviv seafront at sunset, rebuilt as a layered
 * scene. Everything solid is baked into ONE merged vertex-colour mesh (ground, hill, towers, palms,
 * umbrellas, boats), the lit windows and lamps into a second, the sky and sun into a third and the
 * sea is a fourth, so the whole backdrop costs a handful of draw calls however many buildings stand.
 * Props come from the road-trip map's own model builders, so the two screens share one art style.
 *
 * Coordinates: the camera looks down -z; the truck stands at z = 0 on the promenade at y = GROUND_Y.
 * Layout is written in "apparent" units (what the thing measures if it stood at the truck's depth) and
 * scaled by `depthK` for its real distance, so a building's screen size and screen x do not depend on
 * how far back it was placed; only its overlap and its parallax do.
 */

/** Where the promenade top sits in the home scene, in world y (the truck's wheels rest here). */
export const GROUND_Y = -3.05;
/** Camera height at rest: the sky's horizon line (eye level) sits at this world y. */
export const EYE_Y = 1.6;
/** The camera's usual distance, used to turn apparent sizes into world sizes. */
export const REF_DIST = 21;
/** How far below the promenade the sea surface lies. */
export const WATER_DROP = 0.3;
/** Palette: the poster's own colours. */
export const PAL = {
  skyTop: '#fdecc8',
  skyMid: '#fbdcae',
  skyLow: '#ffc08a',
  sun: '#f26b3a',
  seaFar: '#2bb7c4',
  seaNear: '#14708f',
  foam: '#f6f1e6',
  sand: '#ebd3a0',
  sandDark: '#dcc08a',
  promenade: '#f6f1e6',
  navy: '#1d2b4f',
  stone: '#d9b177',
  stoneDark: '#b98a52',
  cloud: '#fff4e0',
  coral: '#f26b3a',
  lamp: '#ffe9b0',
} as const;

/** Sky and sea are drawn this far behind the truck (world z, negative). Far plane must exceed it. */
export const SKY_Z = -300;
/** Sun: apparent radius and apparent height of its centre above the eye-level horizon. */
const SUN_RADIUS = 0.95;
const SUN_RISE = 0.22;
/** Poster-style slices across the lower sun, as [bottom, height] fractions of the radius from the sun's centre. */
const SUN_SLICES: readonly [number, number][] = [
  [-0.45, 0.07],
  [-0.2, 0.11],
  [0.05, 0.16],
];
/** Rows of the sea (world z, near to far); their count sets how finely the gradient and foam read. */
const SEA_ROWS = [-3, -6, -10, -16, -26, -44, -80, -150, -300] as const;
/** Half the sea's width in apparent units: wide enough for any window up to about 3:1. */
const SEA_HALF = 22;
/** World units one foam tile spans along x, in apparent units. */
export const SEA_TILE = 3.2;

/**
 * Scale factor of something placed at depth z relative to the truck's depth.
 * @param z - world z (negative is behind the truck)
 * @returns the multiplier from apparent units to world units
 */
export function depthK(z: number): number {
  return (REF_DIST - z) / REF_DIST;
}

/** Everything the backdrop component needs. */
export interface BackdropGeos {
  /** Lit solid scene: ground, hill, towers, palms, umbrellas, boats. */
  solid: THREE.BufferGeometry;
  /** Unlit lit-window and lamp parts. */
  glow: THREE.BufferGeometry;
  /** Sky bands, sun and its slices. */
  sky: THREE.BufferGeometry;
  /** Flat cloud puffs, drifting as one piece. */
  clouds: THREE.BufferGeometry;
  /** The sea strip, with uvs for the scrolling foam texture. */
  sea: THREE.BufferGeometry;
  /** World position of the sun's centre. */
  sunAt: THREE.Vector3;
  /** World radius of the sun. */
  sunRadius: number;
}

/** A prop to place: a model and where it stands. */
interface Put {
  model: { solid: THREE.BufferGeometry; glow?: THREE.BufferGeometry };
  /** Apparent x (screen-ish position at the truck's depth). */
  x: number;
  /** Real depth. */
  z: number;
  /** Apparent size multiplier. */
  s: number;
  /** Turn about y. */
  rot?: number;
  /** Stand on this height (world y of the base) instead of the ground. */
  y?: number;
}

/**
 * Place a prop into the two bakers.
 * @param solid - solid baker
 * @param glow - glow baker
 * @param p - the placement
 * @param phase - motion phase (unused by the backdrop's static material, kept for the baker)
 */
function put(solid: Baker, glow: Baker, p: Put, phase: number): void {
  const k = depthK(p.z);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(p.x * k, p.y ?? GROUND_Y, p.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot ?? 0),
    new THREE.Vector3().setScalar(p.s * k),
  );
  solid.place(p.model.solid, m, phase);
  if (p.model.glow) glow.place(p.model.glow, m, phase);
}

/**
 * A flat colour box standing on the ground.
 * @param b - baker
 * @param color - paint
 * @param x0 - left edge (world)
 * @param x1 - right edge
 * @param z0 - back edge
 * @param z1 - front edge
 * @param y0 - bottom
 * @param y1 - top
 */
function slab(b: Baker, color: string, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number): void {
  b.add(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), color, { pos: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] });
}

/**
 * The land: promenade with its navy curb stripes, the beach behind it, the sand in front, and
 * the two headlands (the stone hill of Jaffa on the left, the White City's flat shore on the right).
 * @param b - solid baker
 */
function bakeLand(b: Baker): void {
  const wide = 400;
  const top = GROUND_Y;
  // Promenade and the sand in front of and behind it, each a hair lower than the last so seams read.
  slab(b, PAL.promenade, -wide, wide, -2.2, 2.6, top - 0.5, top);
  slab(b, PAL.navy, -wide, wide, 2.3, 2.46, top, top + 0.012);
  slab(b, PAL.navy, -wide, wide, 1.95, 2.05, top, top + 0.012);
  slab(b, PAL.sand, -wide, wide, 2.6, 60, top - 0.5, top - 0.05);
  slab(b, PAL.sand, -wide, wide, -7.5, -2.2, top - 0.5, top - 0.06);
  // The beach slopes into the water behind: a darker wet-sand skirt down to the sea.
  slab(b, PAL.sandDark, -wide, wide, -8.2, -7.5, top - 0.5, top - 0.16);
  // Headlands far back: a flat shore on the right, the stone hill on the left.
  const landTop = top - 0.02;
  slab(b, PAL.sand, 1.1 * depthK(-100), 90 * depthK(-100), -160, -62, GROUND_Y - 4, landTop);
  slab(b, PAL.sand, -90 * depthK(-90), -4.2 * depthK(-90), -160, -62, GROUND_Y - 4, landTop);
  // Jaffa's hill: stacked, faceted stone ridges rising toward the clock tower.
  const hillZ = -90;
  const k = depthK(hillZ);
  const rise: readonly [number, number, number][] = [
    [-3.3, 2.0, 0.6],
    [-4.6, 2.8, 0.4],
    [-6.4, 3.6, 0.22],
  ];
  for (const [cx, r, h] of rise) {
    const hill = cyl(r * 0.45 * k, r * k, h * k, 7);
    b.add(hill, (c) => (c.y > GROUND_Y + h * k * 0.5 ? PAL.stone : PAL.stoneDark), { pos: [cx * k, GROUND_Y + (h * k) / 2, hillZ - 3] });
  }
}

/**
 * Two small seeded helpers keep the skyline varied but identical on every run.
 * @param seed - seed
 * @returns a 0..1 generator
 */
function rng(seed: number): () => number {
  return decoRandom(seed);
}

/**
 * The skyline, the shore and the beach: every prop of the backdrop in depth order.
 * @param solid - solid baker
 * @param glow - glow baker
 */
function bakeProps(solid: Baker, glow: Baker): void {
  const rnd = rng(7);
  let n = 0;
  const add = (p: Put): void => put(solid, glow, p, n++ * 0.7);
  const pastel = [C.stucco, '#EFE0C2', '#F6F1E6', '#E9DFD0'];

  // --- Far right: the White City, glass towers and Bauhaus slabs on the flat shore.
  const cityZ = -100;
  // The Azrieli trio (round, triangular, square) side by side, the skyline's signature.
  add({ model: towerRound(), x: 1.3, z: cityZ, s: 0.36, y: GROUND_Y });
  add({ model: towerTriangle(), x: 1.95, z: cityZ - 1, s: 0.36 });
  add({ model: towerSquare(), x: 2.55, z: cityZ - 2, s: 0.36 });
  // White City Bauhaus in front of them: rounded balconies, ribbon windows, a ship-shaped corner block.
  add({ model: bauhaus(6, C.stucco, 1.4, 0.7), x: 1.4, z: cityZ + 12, s: 0.55 });
  add({ model: bauhausShip(), x: 2.2, z: cityZ + 14, s: 0.5 });
  add({ model: bauhausThermometer(), x: 3.1, z: cityZ + 12, s: 0.5 });
  add({ model: bauhausPilotis(), x: 4.0, z: cityZ + 13, s: 0.5 });
  // The rest of the city carries on sideways for wide windows: blocks, a tower now and then.
  for (let i = 0; i < 16; i++) {
    const x = 4.7 + i * 0.62 + rnd() * 0.3;
    const z = cityZ - 6 + (i % 3) * 7 - rnd() * 5;
    const floors = 3 + Math.floor(rnd() * 6);
    if (i % 5 === 2) add({ model: i % 2 ? towerSquare() : towerRound(), x, z, s: 0.28 + rnd() * 0.08 });
    else add({ model: bauhaus(floors, pastel[i % pastel.length]!, 1.0 + rnd() * 0.5, 0.6, { round: i % 3 !== 0 }), x, z, s: 0.5 + rnd() * 0.15 });
  }

  // --- Far left: Jaffa. The clock tower on its hill, honey-stone houses stepping down.
  const jaffaZ = -92;
  add({ model: clockTower(), x: -2.4, z: jaffaZ - 4, s: 0.62, y: GROUND_Y + 0.55 * depthK(jaffaZ) });
  const houses: [number, number, 'flat' | 'dome' | 'tile', number, number][] = [
    [-3.1, 0.55, 'flat', 0.62, 0.9],
    [-3.7, 0.45, 'dome', 0.56, 0.66],
    [-4.4, 0.5, 'tile', 0.5, 0.35],
    [-5.2, 0.42, 'flat', 0.5, 0.2],
    [-2.7, 0.4, 'tile', 0.52, 0.9],
  ];
  for (const [x, h, roof, s, up] of houses) add({ model: stoneHouse(C.stoneLight, 0.55, h, roof), x, z: jaffaZ + 1, s, y: GROUND_Y + up * depthK(jaffaZ) * 0.6 });
  for (let i = 0; i < 14; i++) {
    const x = -5.8 - i * 0.6 - rnd() * 0.3;
    add({ model: stoneHouse(i % 2 ? C.stone : C.stoneLight, 0.5 + rnd() * 0.2, 0.35 + rnd() * 0.35, (['flat', 'dome', 'tile'] as const)[i % 3]!), x, z: jaffaZ + (i % 3) * 5, s: 0.5 });
  }

  // The old port under the hill: a limestone sea wall and gate with fishing boats beside it.
  add({ model: portWallGate(), x: -3.2, z: jaffaZ + 12, s: 0.55, y: GROUND_Y });
  add({ model: fishingBoat(C.blue), x: -1.9, z: -70, s: 1.2, y: GROUND_Y - WATER_DROP, rot: 0.2 });
  add({ model: fishingBoat(C.red), x: -5.2, z: -62, s: 1.2, y: GROUND_Y - WATER_DROP, rot: -0.3 });

  // --- The harbour: a lighthouse on the left shore, sailboats on the open sea.
  add({ model: lighthouse(), x: -7.2, z: -60, s: 0.9, y: GROUND_Y - 0.1 });
  const sails: [number, number, string][] = [
    [-1.3, -34, PAL.coral],
    [1.6, -52, C.blue],
    [0.3, -75, C.yellow],
    [-3.6, -46, C.red],
    [4.1, -40, PAL.coral],
    [7.5, -58, C.blue],
    [-8.5, -42, C.yellow],
  ];
  for (const [x, z, hull] of sails) add({ model: sailboat(hull), x, z, s: 1.5, y: GROUND_Y - WATER_DROP, rot: x > 0 ? 0.3 : -0.2 });

  // --- Behind the promenade: the beach with umbrellas, loungers and lifeguard towers.
  add({ model: lifeguardTowerStairs(), x: -4.4, z: -4.8, s: 2.6, rot: 0.25 });
  add({ model: lifeguardTowerStairs(), x: 6.6, z: -5.2, s: 2.4, rot: -0.3 });
  const umbrellas = [PAL.coral, C.red, C.blue, C.yellow, C.sea];
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (2.2 + Math.floor(i / 2) * 1.55 + rnd() * 0.5);
    const z = -3.4 - rnd() * 3.2;
    add({ model: umbrella(umbrellas[i % umbrellas.length]!), x, z, s: 2.2 + rnd() * 0.4 });
    if (i % 3 === 0) add({ model: lounger(), x: x + 0.45, z: z + 0.5, s: 2.2, rot: rnd() * 0.6 });
  }
  // Palms rising behind the truck's roof line and at both edges: the layered depth cue.
  const palmSpots: [number, number, number][] = [
    [-2.1, -3.4, 2.6],
    [2.3, -3.0, 2.4],
    [-3.8, -3.8, 2.8],
    [4.2, -4.2, 2.8],
    [-6.2, -3.2, 3.0],
    [7.4, -3.4, 3.0],
    [-9.0, -4.6, 3.0],
    [10.2, -5.0, 3.0],
  ];
  palmSpots.forEach(([x, z, s], i) => add({ model: palm(i * 1.3), x, z, s }));

  // --- Front: the promenade's lamps, and palms and umbrellas on the sand at the window's edges.
  for (const x of [-8.5, -5.2, 5.2, 8.5]) add({ model: lamp(), x, z: -1.6, s: 3.4, rot: x > 0 ? Math.PI : 0 });
  const front: [number, number, number][] = [
    [-8.2, 6.0, 3.4],
    [8.4, 6.5, 3.6],
    [-5.6, 9.0, 3.2],
    [5.8, 10.0, 3.4],
  ];
  front.forEach(([x, z, s], i) => add({ model: palm(i * 2.1 + 0.4), x, z, s }));
  for (const [x, z, c] of [[-6.6, 5.2, PAL.coral], [6.8, 4.4, C.blue], [-10.5, 3.4, C.red], [11, 3.8, C.yellow]] as const) add({ model: umbrella(c), x, z, s: 3.6 });
}

/**
 * The sky: three sunset bands above the horizon, the sun and its poster-style slices.
 * @returns the geometry plus the sun's world position and radius
 */
function bakeSky(): { geo: THREE.BufferGeometry; at: THREE.Vector3; radius: number } {
  const b = new Baker();
  const k = depthK(SKY_Z);
  const w = 900 * k;
  // Heights are apparent units above the eye-level horizon (the camera's height, EYE_Y). The lowest band
  // reaches well under the horizon so the sea's far edge never shows a gap.
  const bands: [number, number, string, number][] = [
    [-60, 60, PAL.skyLow, 0],
    [1.2, 3.2, PAL.skyLow, 0.5],
    [3.2, 7, PAL.skyMid, 0.5],
    [7, 70, PAL.skyTop, 0.5],
  ];
  for (const [y0, y1, color, dz] of bands) b.add(new THREE.PlaneGeometry(w, (y1 - y0) * k), color, { pos: [0, EYE_Y + ((y0 + y1) / 2) * k, SKY_Z + dz] });
  const radius = SUN_RADIUS * k;
  const at = new THREE.Vector3(0, EYE_Y + SUN_RISE * k, SKY_Z + 1);
  b.add(new THREE.CircleGeometry(radius, 40), PAL.sun, { pos: [at.x, at.y, at.z] });
  for (const [from, h] of SUN_SLICES) b.add(new THREE.PlaneGeometry(radius * 2.1, radius * h), PAL.skyLow, { pos: [at.x, at.y + radius * (from + h / 2), at.z + 0.5] });
  return { geo: b.build(), at, radius };
}

/**
 * A few flat cloud puffs, as stretched low-poly spheres in sunset cream.
 * @returns merged geometry centred on x = 0, at the sky's depth
 */
function bakeClouds(): THREE.BufferGeometry {
  const b = new Baker();
  const k = depthK(SKY_Z + 20);
  const spots: [number, number, number][] = [
    [-5.5, 3.0, 1.0],
    [3.6, 3.8, 0.8],
    [8.5, 2.6, 1.1],
    [-10.5, 4.2, 0.9],
    [0.4, 5.6, 0.7],
    [13.5, 4.6, 0.8],
    [-14.8, 3.1, 1.0],
  ];
  for (const [x, y, s] of spots) {
    for (const [dx, dy, r] of [[0, 0, 1], [0.9, -0.1, 0.75], [-0.9, -0.12, 0.7], [0.4, 0.28, 0.6]] as const) {
      const puff = new THREE.IcosahedronGeometry(0.5 * r, 1);
      b.add(puff, PAL.cloud, { pos: [(x + dx * s) * k, EYE_Y + (y + dy * s) * k, SKY_Z + 10], scale: [k * s * 1.7, k * s * 0.7, k * s * 0.4] });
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
  g.computeVertexNormals();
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
    grad.addColorStop(0.55, '#1e9aae');
    grad.addColorStop(1, PAL.seaNear);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = PAL.foam;
    ctx.lineCap = 'round';
    const rnd = rng(11);
    // Each row of foam is a run of short wavy strokes; rows are closer together near the top (far).
    for (let row = 0; row < 14; row++) {
      const t = (row + 0.5) / 14;
      const y = h * (1 - Math.pow(1 - t, 1.0)) * 0.97 + 2;
      ctx.globalAlpha = 0.25 + 0.55 * (1 - t) ;
      ctx.lineWidth = 1.2 + (1 - t) * 2.4;
      const shift = rnd() * w;
      for (let k = 0; k < 3; k++) {
        const x0 = (shift + (k * w) / 3) % w;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.quadraticCurveTo(x0 + 14, y - 5, x0 + 28, y);
        ctx.quadraticCurveTo(x0 + 42, y + 5, x0 + 56, y);
        ctx.stroke();
        if (x0 + 56 > w) {
          ctx.beginPath();
          ctx.moveTo(x0 - w, y);
          ctx.quadraticCurveTo(x0 - w + 14, y - 5, x0 - w + 28, y);
          ctx.quadraticCurveTo(x0 - w + 42, y + 5, x0 - w + 56, y);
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
  const solid = new Baker();
  const glow = new Baker();
  bakeLand(solid);
  bakeProps(solid, glow);
  const sky = bakeSky();
  return {
    solid: solid.build(),
    glow: glow.build(),
    sky: sky.geo,
    clouds: bakeClouds(),
    sea: bakeSea(),
    sunAt: sky.at,
    sunRadius: sky.radius,
  };
}
