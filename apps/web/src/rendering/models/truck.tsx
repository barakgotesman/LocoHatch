import { useMemo } from 'react';
import * as THREE from 'three';
import type { LevelDef } from '@loco/shared';
import { awningTexture, floorTexture, lampMat, matteMat, rugTexture, sidewalkTexture, steelMat, streetTexture, woodMat } from '../materials';
import { STATION } from '../ids';
import type { Theme } from '../theme';
import { FOOD } from '../theme';
import { ModelBuilder, cyl, cylZ, decoRandom, dome, flag, rbox, ring, shade, sphere } from './build';

/**
 * The truck shell and the street around it. Everything static is merged per material (matte,
 * steel, wood, lamp), so the whole world outside the stations costs about ten draw calls. Grid
 * convention: tile (x, y) is centred on world (x, 0, y); the hatch row is y = 0 (top of the
 * screen) and the cab is past the last row (bottom of the screen). +z faces the camera.
 *
 * The camera looks down at ~66 degrees, so vertical surfaces are strongly foreshortened: the
 * floor, counter tops and the roofline carry the richness; walls get decor in thin bands.
 */

/** Ground levels. The truck floor is y = 0; the street sits lower so the truck body shows. */
const STREET_Y = -0.45;
const SIDEWALK_Y = 0;
/** Depth of the street plane from the curb towards the cab (it is twice as wide). */
const STREET_DEPTH = 30;
/** Height of the side walls and of the back (hatch) wall. */
const SIDE_WALL_H = 1.0;
const BACK_WALL_H = 1.45;
/** Height of the low wall along the cab end and under the hatch window. */
const LOW_WALL_H = 0.52;
/** Wall thickness: an outer body-color layer and an inner painted layer. */
const WALL = 0.3;
const WALL_OUTER = 0.13;
const FLOOR_STEP = 0.15;

/** Palette for small props that is not a theme role (kept saturated, never grey). */
const PROP = {
  terracotta: '#E2683A',
  leaf: '#3FB44A',
  leafLight: '#7FD65A',
  leafDark: '#2A8F43',
  bloomRed: '#FF4F5E',
  bloomPink: '#FF8FC2',
  bloomYellow: '#FFD23F',
  bulb: '#FFE9A8',
  white: '#FFFFFF',
  chalk: '#2F5D50',
  jarLid: '#D9DEE8',
} as const;

/** Truck shell bounds around a level grid, in world units (the interior, inside the walls). */
function bounds(level: LevelDef) {
  return {
    x0: -0.95,
    x1: level.cols - 0.05,
    z0: -0.75,
    z1: level.rows - 0.25,
  };
}

/** x extent of the hatch window, from the hatch stations (centred on the truck if there are none). */
function hatchSpan(level: LevelDef, cx: number): [number, number] {
  const xs = level.stations.filter((st) => st.kind === STATION.hatch).map((st) => st.pos.x);
  return [(xs.length ? Math.min(...xs) : cx - 1) - 0.6, (xs.length ? Math.max(...xs) : cx + 1) + 0.6];
}

/**
 * Baked ambient occlusion for the floor: a soft purple-tinted shadow around every station and
 * along the walls. Done in vertex colors (no extra draw call, no shadow map cost) and tinted, so
 * shadows read as colored depth instead of grey dirt.
 * @param level - level grid
 * @param theme - theme (shadow tint)
 * @returns a function giving a vertex color multiplier for a floor point
 */
function makeAo(level: LevelDef, theme: Theme): (x: number, z: number, out: THREE.Color) => void {
  const { x0, x1, z0, z1 } = bounds(level);
  const tint = new THREE.Color(theme.shadowTint);
  const white = new THREE.Color('#FFFFFF');
  return (x, z, out) => {
    let a = 0;
    // Walls: strongest at the wall, fading over 0.5 tile; the back wall is taller so it is darker.
    a = Math.max(a, 0.55 * Math.max(0, 1 - (x - x0) / 0.5), 0.55 * Math.max(0, 1 - (x1 - x) / 0.5), 0.6 * Math.max(0, 1 - (z - z0) / 0.6), 0.4 * Math.max(0, 1 - (z1 - z) / 0.4));
    for (const st of level.stations) {
      const dx = Math.max(Math.abs(x - st.pos.x) - 0.47, 0);
      const dz = Math.max(Math.abs(z - st.pos.y) - 0.47, 0);
      // Shadow falls a little towards -z and -x (away from the key light), so bias the box.
      const d = Math.hypot(dx, dz);
      a = Math.max(a, 0.6 * Math.max(0, 1 - d / 0.32));
    }
    out.copy(white).lerp(tint, a * 0.8);
  };
}

/**
 * A flat grid-subdivided plane with baked occlusion colors, so the floor and rug can darken near
 * stations without extra lights.
 * @param xa - left edge
 * @param xb - right edge
 * @param za - top edge
 * @param zb - bottom edge
 * @param y - height
 * @param uv - maps a world point to texture coordinates
 * @param ao - occlusion function
 * @returns indexed geometry with position, uv and color
 */
function aoPlane(xa: number, xb: number, za: number, zb: number, y: number, uv: (x: number, z: number) => [number, number], ao: (x: number, z: number, out: THREE.Color) => void): THREE.BufferGeometry {
  const nx = Math.max(1, Math.round((xb - xa) / FLOOR_STEP));
  const nz = Math.max(1, Math.round((zb - za) / FLOOR_STEP));
  const pos: number[] = [];
  const uvs: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = xa + ((xb - xa) * i) / nx;
      const z = za + ((zb - za) * j) / nz;
      pos.push(x, y, z);
      const [u, v] = uv(x, z);
      uvs.push(u, v);
      ao(x, z, c);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const d = a + nx + 1;
      const e = d + 1;
      // Counter-clockwise seen from above, so the face looks up.
      idx.push(a, d, b, b, d, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Interior floor whose UVs come from world position, so the pattern lines up exactly with the
 * game grid (one tile per cell) whatever the truck size.
 * @param level - level grid
 * @param theme - theme
 * @returns floor geometry at y = 0
 */
function floorGeometry(level: LevelDef, theme: Theme): THREE.BufferGeometry {
  const { x0, x1, z0, z1 } = bounds(level);
  // The texture holds two tiles per side; tile edges sit on half-integers, hence the +0.5.
  return aoPlane(x0, x1, z0, z1, 0, (x, z) => [(x + 0.5) / 2, -(z + 0.5) / 2], makeAo(level, theme));
}

/** The rug rectangle: a runner down the walkway between the hatch row and the cab wall. */
function rugRect(level: LevelDef): { xa: number; xb: number; za: number; zb: number } {
  const { z1 } = bounds(level);
  return { xa: 0.65, xb: level.cols - 1.65, za: Math.min(level.rows - 5.2, 3.55), zb: z1 - 0.15 };
}

/**
 * Rug on the walkway, with the same baked shadows as the floor.
 * @param level - level grid
 * @param theme - theme
 * @returns rug geometry just above the floor
 */
function rugGeometry(level: LevelDef, theme: Theme): THREE.BufferGeometry {
  const { xa, xb, za, zb } = rugRect(level);
  return aoPlane(xa, xb, za, zb, 0.006, (x, z) => [(x - xa) / (xb - xa), 1 - (z - za) / (zb - za)], makeAo(level, theme));
}

/**
 * A potted plant: terracotta pot, soil and a puff of leaves, optionally with blooms.
 * @param m - matte builder
 * @param x - world x
 * @param y - base height
 * @param z - world z
 * @param k - scale
 * @param bloom - bloom color, or null for a leafy plant
 */
function plant(m: ModelBuilder, x: number, y: number, z: number, k: number, bloom: string | null): void {
  m.add(cyl(0.1 * k, 0.075 * k, 0.15 * k, 8), PROP.terracotta, { pos: [x, y + 0.075 * k, z] });
  m.add(cyl(0.11 * k, 0.11 * k, 0.025 * k, 8), '#B8522C', { pos: [x, y + 0.155 * k, z] });
  m.add(sphere(0.14 * k, 8, 6), PROP.leaf, { pos: [x, y + 0.27 * k, z], scale: [1, 0.85, 1] });
  m.add(sphere(0.1 * k, 8, 6), PROP.leafLight, { pos: [x + 0.07 * k, y + 0.34 * k, z + 0.03 * k] });
  m.add(sphere(0.09 * k, 8, 6), PROP.leafDark, { pos: [x - 0.08 * k, y + 0.3 * k, z - 0.02 * k] });
  if (bloom) for (const [dx, dz] of [[0.04, 0.1], [-0.08, 0.05], [0.1, -0.04]] as const) m.add(sphere(0.045 * k, 6, 5), bloom, { pos: [x + dx * k, y + 0.42 * k, z + dz * k] });
}

/**
 * A pan hanging flat on a wall, facing +z, with its handle pointing sideways.
 * @param m - matte builder
 * @param x - centre x
 * @param y - centre y
 * @param z - wall surface z
 * @param r - pan radius
 * @param color - pan color
 */
function wallPan(m: ModelBuilder, x: number, y: number, z: number, r: number, color: string): void {
  m.add(cylZ(r, 0.05, 14), color, { pos: [x, y, z + 0.03] });
  m.add(cylZ(r * 0.8, 0.055, 14), '#2B2D36', { pos: [x, y, z + 0.035] });
  m.add(rbox(r * 1.1, 0.045, 0.04, 0.015), '#2B2D36', { pos: [x + r * 1.5, y, z + 0.03] });
}

/**
 * A row of spice jars on a shelf board, with a bright lid each.
 * @param m - matte builder
 * @param x - first jar x
 * @param y - shelf top height
 * @param z - jar z
 * @param n - number of jars
 * @param gap - spacing
 * @param colors - jar content colors, cycled
 */
function jarRow(m: ModelBuilder, x: number, y: number, z: number, n: number, gap: number, colors: readonly string[]): void {
  for (let i = 0; i < n; i++) {
    const tall = 0.13 + ((i * 7) % 3) * 0.03;
    m.add(cyl(0.05, 0.05, tall, 8), colors[i % colors.length]!, { pos: [x + i * gap, y + tall / 2, z] });
    m.add(cyl(0.052, 0.052, 0.035, 8), PROP.jarLid, { pos: [x + i * gap, y + tall + 0.015, z] });
  }
}

/**
 * Fine detail on the truck shell: a tiled splashback on the back wall, rivets along the wall
 * caps, a rope of little lamps down each side wall, and utensils and crockery on the cab-end wall.
 * @param m - matte builder
 * @param s - steel builder
 * @param w - wood builder
 * @param l - lamp builder
 * @param t - theme
 * @param level - level grid
 */
function truckDetails(m: ModelBuilder, s: ModelBuilder, w: ModelBuilder, l: ModelBuilder, t: Theme, level: LevelDef): void {
  const { x0, x1, z0, z1 } = bounds(level);
  const [hx0, hx1] = hatchSpan(level, (x0 + x1) / 2);

  // Tiles in running bond above the wainscot, either side of the hatch window.
  const tile = 0.17;
  for (const [a, b] of [[x0, hx0 - 0.08], [hx1 + 0.08, x1]] as const) {
    for (let row = 0; row < 5; row++) {
      for (let x = a + tile / 2 + (row % 2) * (tile / 2), i = 0; x + tile / 2 <= b; x += tile, i++) {
        const color = (i + row * 2) % 7 === 0 ? t.wainscot : (i + row) % 2 ? '#FFFFFF' : '#F1F5F8';
        m.add(rbox(tile - 0.018, tile - 0.018, 0.016, 0.004), color, { pos: [x, 0.55 + row * tile, z0 + 0.008] });
      }
    }
  }

  // Rivets on the trim caps: the caps face the camera, so these read from above.
  for (const x of [x0 - WALL / 2, x1 + WALL / 2]) {
    for (let z = z0 + 0.2; z < z1; z += 0.55) s.add(cyl(0.035, 0.04, 0.02, 8), '#FFF4DA', { pos: [x, SIDE_WALL_H + 0.065, z] });
  }
  for (let x = x0 + 0.3; x < x1; x += 0.55) s.add(cyl(0.03, 0.035, 0.02, 8), '#FFF4DA', { pos: [x, LOW_WALL_H + 0.065, z1 + WALL - 0.05] });

  // Rope lamps along the inside of each side wall, on a thin cord.
  for (const x of [x0 + 0.035, x1 - 0.035]) {
    m.add(rbox(0.012, 0.012, z1 - z0 - 0.4, 0.003), '#2B2D36', { pos: [x, 0.9, (z0 + z1) / 2] });
    for (let z = z0 + 0.4; z < z1 - 0.2; z += 0.42) l.add(sphere(0.04, 6, 5), PROP.bulb, { pos: [x, 0.87, z] });
  }

  // Cab-end wall top: a board with a knife and a crock of utensils, and a stack of bowls.
  const y = LOW_WALL_H + 0.06;
  const z = z1 + WALL / 2;
  w.add(rbox(0.42, 0.025, 0.2, 0.008), t.wood, { pos: [x0 + 1.85, y + 0.012, z] });
  s.add(rbox(0.22, 0.01, 0.045, 0.003), '#E6EAF0', { pos: [x0 + 1.82, y + 0.03, z], rot: [0, 0.3, 0] });
  m.add(rbox(0.1, 0.025, 0.035, 0.008), '#2B2D36', { pos: [x0 + 1.97, y + 0.035, z - 0.045], rot: [0, 0.3, 0] });
  const ux = x1 - 1.85;
  m.add(cyl(0.085, 0.07, 0.17, 10), t.wainscot, { pos: [ux, y + 0.085, z] });
  for (const [dx, lean, color] of [[-0.04, 0.35, t.wood], [0.01, -0.05, '#D8DEE8'], [0.05, -0.4, t.wood]] as const) {
    w.add(rbox(0.022, 0.22, 0.022, 0.007), t.woodDark, { pos: [ux + dx, y + 0.24, z], rot: [0, 0, lean] });
    m.add(sphere(0.04, 7, 5), color, { pos: [ux + dx - lean * 0.12, y + 0.36, z], scale: [1, 1.2, 0.45] });
  }
  for (let i = 0; i < 3; i++) m.add(dome(0.09, 12), i % 2 ? '#FFFFFF' : t.trim, { pos: [x1 - 2.25, y + 0.09 + i * 0.045, z], rot: [Math.PI, 0, 0] });
}

/**
 * Truck body: chassis, tall painted walls with wainscot, baseboards and trim, wheels, the cab,
 * the hatch window frame with a sign, and the interior clutter (shelves, pans, menu board, clock,
 * plants, radio, spice jars, bins).
 * @param m - matte builder
 * @param s - steel builder
 * @param w - wood builder
 * @param l - lamp builder (unlit bulbs)
 * @param t - theme
 * @param level - level grid
 */
function truckBody(m: ModelBuilder, s: ModelBuilder, w: ModelBuilder, l: ModelBuilder, t: Theme, level: LevelDef): void {
  const { x0, x1, z0, z1 } = bounds(level);
  const cx = (x0 + x1) / 2;
  const outerX0 = x0 - WALL;
  const outerX1 = x1 + WALL;
  const outerZ0 = z0 - WALL;
  const outerZ1 = z1 + WALL;
  const len = outerZ1 - outerZ0;
  const cz = (outerZ0 + outerZ1) / 2;
  const width = outerX1 - outerX0;
  const bottom = STREET_Y + 0.17;
  const [hx0, hx1] = hatchSpan(level, cx);
  const hcx = (hx0 + hx1) / 2;
  const rnd = decoRandom(21);

  // Chassis skirt at the cab end and the back (the side walls already reach the ground).
  for (const z of [outerZ0 + WALL / 2, outerZ1 - WALL / 2]) {
    m.add(rbox(width, -0.01 - bottom, WALL, 0.06), t.body, { pos: [cx, (bottom - 0.01) / 2, z] });
  }

  // Side walls: body-colored outer layer, painted inner layer, teal wainscot, white baseboard
  // and a rail, a chunky trim cap and an accent stripe on the outside.
  for (const side of [-1, 1]) {
    const edge = side < 0 ? x0 : x1;
    const outer = edge + side * (WALL - WALL_OUTER / 2);
    const inner = edge + side * ((WALL - WALL_OUTER) / 2);
    m.add(rbox(WALL_OUTER, SIDE_WALL_H - bottom, len, 0.05), t.body, { pos: [outer, (SIDE_WALL_H + bottom) / 2, cz] });
    m.add(rbox(WALL - WALL_OUTER, SIDE_WALL_H - bottom, len, 0.03), t.wall, { pos: [inner, (SIDE_WALL_H + bottom) / 2, cz] });
    m.add(rbox(0.04, 0.42, len - 0.1, 0.015), t.wainscot, { pos: [edge - side * 0.01, 0.21, cz] });
    m.add(rbox(0.07, 0.05, len - 0.1, 0.02), PROP.white, { pos: [edge - side * 0.02, 0.44, cz] });
    m.add(rbox(0.08, 0.06, len - 0.1, 0.02), PROP.white, { pos: [edge - side * 0.02, 0.03, cz] });
    m.add(rbox(WALL + 0.06, 0.08, len + 0.06, 0.035), t.trim, { pos: [edge + side * (WALL / 2), SIDE_WALL_H + 0.02, cz] });
    m.add(rbox(0.03, 0.09, len - 0.3, 0.012), t.accent, { pos: [edge + side * (WALL + 0.005), 0.05, cz] });
  }
  // Cab-end low wall.
  m.add(rbox(width, LOW_WALL_H - bottom, WALL, 0.06), t.body, { pos: [cx, (LOW_WALL_H + bottom) / 2, z1 + WALL / 2] });
  m.add(rbox(width + 0.06, 0.08, WALL + 0.06, 0.035), t.trim, { pos: [cx, LOW_WALL_H + 0.02, z1 + WALL / 2] });
  m.add(rbox(width - 0.5, 0.35, 0.04, 0.015), t.wainscot, { pos: [cx, 0.3, z1 - 0.005] });

  // Back wall with the hatch window: two full-height panels and a header, painted inside.
  const panels: [number, number][] = [[outerX0, hx0], [hx1, outerX1]];
  for (const [a, b] of panels) {
    const pw = b - a;
    const px = (a + b) / 2;
    m.add(rbox(pw, BACK_WALL_H - bottom, WALL_OUTER, 0.05), t.body, { pos: [px, (BACK_WALL_H + bottom) / 2, z0 - WALL + WALL_OUTER / 2] });
    m.add(rbox(pw, BACK_WALL_H - bottom, WALL - WALL_OUTER, 0.03), t.wall, { pos: [px, (BACK_WALL_H + bottom) / 2, z0 - (WALL - WALL_OUTER) / 2] });
    m.add(rbox(pw - 0.1, 0.42, 0.04, 0.015), t.wainscot, { pos: [px, 0.21, z0 + 0.01] });
    m.add(rbox(pw - 0.1, 0.05, 0.07, 0.02), PROP.white, { pos: [px, 0.44, z0 + 0.02] });
    m.add(rbox(pw + 0.06, 0.08, WALL + 0.06, 0.035), t.trim, { pos: [px, BACK_WALL_H + 0.02, z0 - WALL / 2] });
  }
  // Header over the window and the sill under it.
  m.add(rbox(hx1 - hx0, 0.3, WALL, 0.04), t.body, { pos: [hcx, BACK_WALL_H - 0.15, z0 - WALL / 2] });
  m.add(rbox(hx1 - hx0 + 0.06, 0.08, WALL + 0.06, 0.035), t.trim, { pos: [hcx, BACK_WALL_H + 0.02, z0 - WALL / 2] });
  m.add(rbox(hx1 - hx0, LOW_WALL_H - bottom, WALL, 0.05), t.body, { pos: [hcx, (LOW_WALL_H + bottom) / 2, z0 - WALL / 2] });
  m.add(rbox(hx1 - hx0 + 0.06, 0.08, WALL + 0.06, 0.035), t.trim, { pos: [hcx, LOW_WALL_H + 0.02, z0 - WALL / 2] });
  // Window frame posts, chunky and trim-colored so the opening reads as a hatch.
  for (const x of [hx0, hx1]) m.add(rbox(0.14, BACK_WALL_H - LOW_WALL_H, 0.2, 0.05), t.trim, { pos: [x, (BACK_WALL_H + LOW_WALL_H) / 2, z0 - WALL / 2] });

  // Wheels with steel hubs, poking out of each side.
  const wheelY = STREET_Y + 0.3;
  for (const wz of [z0 + 1.6, z1 - 1.4]) {
    for (const side of [-1, 1]) {
      const wx = side < 0 ? outerX0 - 0.06 : outerX1 + 0.06;
      m.add(cyl(0.3, 0.3, 0.24, 18), '#25262D', { pos: [wx, wheelY, wz], rot: [0, 0, Math.PI / 2] });
      s.add(cyl(0.15, 0.15, 0.26, 12), '#D5DAE2', { pos: [wx, wheelY, wz], rot: [0, 0, Math.PI / 2] });
      m.add(rbox(0.12, 0.08, 0.86, 0.03), t.steelDark, { pos: [side < 0 ? outerX0 - 0.02 : outerX1 + 0.02, wheelY + 0.36, wz] });
    }
  }

  // Cab past the bottom row: hood, windshield, wipers, mirrors, grille, bumper, headlights and a
  // little plate. Mostly below the play area; it tells the player which way the truck faces.
  const cabZ = outerZ1 + 0.75;
  m.add(rbox(width - 0.2, 0.75, 1.5, 0.18), t.body, { pos: [cx, bottom + 0.375, cabZ] });
  m.add(rbox(width - 0.6, 0.45, 0.9, 0.16), t.body, { pos: [cx, bottom + 0.95, cabZ - 0.2] });
  m.add(rbox(width - 0.75, 0.32, 0.05, 0.03), '#9FD8F5', { pos: [cx, bottom + 0.98, cabZ + 0.27], rot: [-0.35, 0, 0] });
  m.add(rbox(width - 0.5, 0.1, 0.5, 0.04), t.trim, { pos: [cx, bottom + 0.62, cabZ + 0.25] });
  for (const side of [-1, 1]) {
    m.add(sphere(0.14, 10, 8), '#FFF3C4', { pos: [cx + side * (width / 2 - 0.55), bottom + 0.45, cabZ + 0.72], scale: [1, 1, 0.5] });
    m.add(rbox(0.14, 0.2, 0.08, 0.03), t.steelDark, { pos: [cx + side * (width / 2 - 0.05), bottom + 0.9, cabZ - 0.1] });
  }
  for (let i = 0; i < 5; i++) m.add(rbox(width * 0.4, 0.025, 0.03, 0.01), t.steelDark, { pos: [cx, bottom + 0.3 + i * 0.07, cabZ + 0.76] });
  m.add(rbox(0.5, 0.2, 0.03, 0.01), '#FFFFFF', { pos: [cx, bottom + 0.14, cabZ + 0.78] });
  m.add(rbox(0.38, 0.06, 0.02, 0.005), t.accent, { pos: [cx, bottom + 0.14, cabZ + 0.8] });
  s.add(rbox(width - 0.1, 0.12, 0.12, 0.05), '#D5DAE2', { pos: [cx, bottom + 0.12, cabZ + 0.76] });

  // Sign above the window: a chunky plaque with a burger on it, flanked by lamp globes.
  const hz = z0 - WALL / 2;
  m.add(rbox(1.3, 0.34, 0.14, 0.06), t.body, { pos: [hcx, BACK_WALL_H + 0.3, hz + 0.05], rot: [-0.3, 0, 0] });
  m.add(cyl(0.34, 0.34, 0.07, 24), t.trim, { pos: [hcx, BACK_WALL_H + 0.52, hz + 0.02], rot: [Math.PI / 2 - 0.3, 0, 0] });
  for (const [dy, bw, bh, c] of [[0.09, 0.4, 0.12, FOOD.bun], [0, 0.44, 0.06, FOOD.pattyCooked], [-0.08, 0.4, 0.08, FOOD.bun]] as const) {
    m.add(rbox(bw, bh, 0.04, Math.min(bh / 2 - 0.002, 0.05)), c, { pos: [hcx, BACK_WALL_H + 0.52 + dy * 0.9, hz + 0.08 - dy * 0.1], rot: [-0.3, 0, 0] });
  }
  for (const side of [-1, 1]) l.add(sphere(0.1, 8, 6), PROP.bulb, { pos: [hcx + side * 0.62, BACK_WALL_H + 0.36, hz + 0.1] });

  // --- Interior clutter on the back wall, left panel: hanging pans, utensils and a spice shelf.
  const wz = z0 + 0.0;
  s.add(cyl(0.02, 0.02, 1.55, 6), t.steel, { pos: [(outerX0 + 0.1 + hx0 - 0.15) / 2, 1.28, wz + 0.05], rot: [0, 0, Math.PI / 2] });
  const panColors = ['#E8432E', '#2B2D36', '#F4A81D', '#7B4FD6'];
  [-0.5, 0.0, 0.5, 0.95].forEach((px, i) => wallPan(m, px + 0.0, 1.0, wz, 0.15 - (i % 2) * 0.02, panColors[i]!));
  // Ladle and spatula hanging off the rail.
  m.add(rbox(0.03, 0.28, 0.03, 0.01), '#CCD2DC', { pos: [1.25, 1.14, wz + 0.05] });
  m.add(sphere(0.06, 8, 6), '#CCD2DC', { pos: [1.25, 0.98, wz + 0.05], scale: [1, 0.6, 0.6] });
  m.add(rbox(0.03, 0.2, 0.03, 0.01), '#CCD2DC', { pos: [1.12, 1.18, wz + 0.05] });
  m.add(rbox(0.09, 0.09, 0.02, 0.008), t.accent, { pos: [1.12, 1.04, wz + 0.05] });
  // Spice shelf: a wooden board on brackets with jars.
  w.add(rbox(1.7, 0.05, 0.2, 0.02), t.woodDark, { pos: [0.2, 0.66, wz + 0.1] });
  jarRow(m, -0.55, 0.685, wz + 0.1, 8, 0.2, [t.accent, PROP.bloomYellow, '#7BC47F', '#F28C28', '#FFFFFF', '#B07DE8']);
  plant(m, 1.3, 0.685, wz + 0.1, 0.9, PROP.bloomPink);

  // Right panel: chalk menu board with colored lines, a wall clock, a shelf with a radio and a plant.
  const rx = (hx1 + outerX1) / 2;
  w.add(rbox(1.0, 0.62, 0.05, 0.03), t.woodDark, { pos: [rx - 0.35, 1.0, wz + 0.03], rot: [-0.05, 0, 0] });
  m.add(rbox(0.9, 0.52, 0.03, 0.02), PROP.chalk, { pos: [rx - 0.35, 1.0, wz + 0.06], rot: [-0.05, 0, 0] });
  [0.16, 0.06, -0.04, -0.14].forEach((dy, i) => {
    m.add(rbox(0.5 - i * 0.07, 0.035, 0.02, 0.01), i % 2 ? PROP.bloomYellow : '#FFFFFF', { pos: [rx - 0.5 - i * 0.03, 1.0 + dy, wz + 0.085] });
    m.add(sphere(0.035, 6, 5), [FOOD.tomato, FOOD.cheese, FOOD.lettuce, FOOD.bun][i]!, { pos: [rx - 0.04, 1.0 + dy, wz + 0.085] });
  });
  m.add(cylZ(0.2, 0.05, 20), '#FFFFFF', { pos: [rx + 0.62, 1.05, wz + 0.04] });
  m.add(ring(0.2, 0.03, 20), t.trim, { pos: [rx + 0.62, 1.05, wz + 0.07], rot: [Math.PI / 2, 0, 0] });
  m.add(rbox(0.025, 0.14, 0.02, 0.008), '#25262D', { pos: [rx + 0.62, 1.1, wz + 0.075] });
  m.add(rbox(0.1, 0.025, 0.02, 0.008), '#25262D', { pos: [rx + 0.66, 1.05, wz + 0.075] });
  w.add(rbox(1.5, 0.05, 0.2, 0.02), t.woodDark, { pos: [rx, 0.62, wz + 0.1] });
  m.add(rbox(0.34, 0.2, 0.14, 0.05), t.accent, { pos: [rx - 0.5, 0.74, wz + 0.1] });
  m.add(cyl(0.05, 0.05, 0.02, 10), '#FFFFFF', { pos: [rx - 0.58, 0.745, wz + 0.18], rot: [Math.PI / 2, 0, 0] });
  m.add(rbox(0.012, 0.012, 0.18, 0.004), '#E6E6E6', { pos: [rx - 0.38, 0.86, wz + 0.1], rot: [0, 0, 0.5] });
  plant(m, rx + 0.35, 0.645, wz + 0.1, 1.0, PROP.bloomRed);
  jarRow(m, rx + 0.02, 0.645, wz + 0.1, 3, 0.15, [FOOD.tomato, PROP.bloomYellow, PROP.leaf]);

  // Side wall shelves (above the crate and grill columns): a board and jars; the wall is
  // foreshortened, so these read as colored dots along the top edge.
  for (const side of [-1, 1]) {
    const sx = side < 0 ? x0 + 0.13 : x1 - 0.13;
    w.add(rbox(0.26, 0.05, len - 3.0, 0.02), t.woodDark, { pos: [sx, 0.68, cz + 0.1] });
    for (let i = 0; i < 9; i++) {
      const c = [t.accent, PROP.bloomYellow, '#7BC47F', '#F28C28', '#FFFFFF', '#B07DE8'][i % 6]!;
      const jz = cz + 0.1 - (len - 3.4) / 2 + i * ((len - 3.4) / 8);
      m.add(cyl(0.05, 0.05, 0.12 + (i % 3) * 0.03, 8), c, { pos: [sx, 0.74 + (i % 3) * 0.015, jz] });
    }
  }

  // Cab-end wall top: a row of plants, a radio, a stack of cups and bottles, and a bin.
  const wy = LOW_WALL_H + 0.06;
  const wzb = z1 + WALL / 2;
  plant(m, x0 + 0.5, wy, wzb, 1.1, PROP.bloomRed);
  plant(m, x0 + 1.2, wy, wzb, 0.9, null);
  plant(m, x1 - 0.5, wy, wzb, 1.1, PROP.bloomYellow);
  plant(m, x1 - 1.2, wy, wzb, 0.9, PROP.bloomPink);
  m.add(rbox(0.5, 0.2, 0.2, 0.06), t.accent, { pos: [cx - 1.2, wy + 0.1, wzb] });
  m.add(cyl(0.06, 0.06, 0.02, 10), '#FFFFFF', { pos: [cx - 1.34, wy + 0.1, wzb + 0.1], rot: [Math.PI / 2, 0, 0] });
  s.add(cyl(0.012, 0.012, 0.3, 5), t.steel, { pos: [cx - 1.0, wy + 0.3, wzb], rot: [0, 0, -0.5] });
  for (let i = 0; i < 4; i++) {
    const c = [FOOD.tomato, PROP.bloomYellow, '#FFFFFF', PROP.leaf][i]!;
    m.add(cyl(0.045, 0.055, 0.2, 8), c, { pos: [cx + 0.2 + i * 0.16 + rnd() * 0.02, wy + 0.1, wzb] });
    m.add(cyl(0.012, 0.025, 0.06, 6), c, { pos: [cx + 0.2 + i * 0.16, wy + 0.23, wzb] });
  }
  // Stacked cups.
  for (let i = 0; i < 4; i++) m.add(cyl(0.07, 0.05, 0.07, 10), i % 2 ? '#FFFFFF' : t.accent, { pos: [cx - 0.35, wy + 0.04 + i * 0.05, wzb] });

  // Floor props in the strips beside the tile grid (never on a walkable tile).
  const lx = x0 + 0.2;
  const rx2 = x1 - 0.2;
  // Mop bucket and mop.
  m.add(cyl(0.14, 0.11, 0.2, 10), PROP.bloomYellow, { pos: [lx, 0.1, z1 - 0.7] });
  s.add(cyl(0.012, 0.012, 0.85, 5), t.steel, { pos: [lx, 0.55, z1 - 0.7], rot: [0.1, 0, 0.15] });
  m.add(sphere(0.07, 7, 5), '#EDEFF5', { pos: [lx + 0.08, 0.14, z1 - 0.7], scale: [1, 0.7, 1] });
  // Stacked produce boxes and a fire extinguisher on the left, a gas cylinder and a towel on the right.
  w.add(rbox(0.3, 0.2, 0.34, 0.03), t.wood, { pos: [lx, 0.1, 1.15] });
  w.add(rbox(0.26, 0.18, 0.3, 0.03), t.woodDark, { pos: [lx, 0.29, 1.15] });
  m.add(sphere(0.07, 7, 5), FOOD.tomato, { pos: [lx - 0.04, 0.42, 1.12] });
  m.add(sphere(0.07, 7, 5), FOOD.lettuce, { pos: [lx + 0.05, 0.42, 1.2] });
  m.add(cyl(0.07, 0.07, 0.34, 10), '#E8302A', { pos: [lx, 0.19, 7.0] });
  m.add(cyl(0.03, 0.04, 0.06, 8), '#2B2D36', { pos: [lx, 0.4, 7.0] });
  m.add(cyl(0.12, 0.12, 0.5, 10), '#3FA7E8', { pos: [rx2, 0.25, 4.3] });
  m.add(dome(0.12, 10), '#3FA7E8', { pos: [rx2, 0.5, 4.3] });
  m.add(cyl(0.03, 0.03, 0.06, 6), '#2B2D36', { pos: [rx2, 0.64, 4.3] });
  plant(m, rx2, 0, 1.3, 1.4, PROP.bloomPink);
  plant(m, lx, 0, 3.3 + 0.0, 1.4, null);
  // Little corner basket of buns by the back wall to keep the empty (0,0) tile area lively.
  w.add(cyl(0.12, 0.09, 0.12, 10), t.wood, { pos: [rx2, 0.06, z0 + 0.35] });
  for (const [dx, dz] of [[-0.04, 0], [0.05, 0.03], [0.0, -0.05]] as const) m.add(sphere(0.06, 8, 6), FOOD.bun, { pos: [rx2 + dx, 0.15, z0 + 0.35 + dz], scale: [1, 0.8, 1] });

  // String lights and bunting along the back wall's roofline: bulbs sag between posts.
  const sagY = (u: number) => BACK_WALL_H + 0.18 - Math.sin(u * Math.PI) * 0.1;
  const bx0 = outerX0 + 0.2;
  const bx1 = outerX1 - 0.2;
  const n = 18;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    l.add(sphere(0.045, 6, 5), i % 3 === 0 ? '#FFB36B' : PROP.bulb, { pos: [bx0 + (bx1 - bx0) * u, sagY(u), z0 - 0.05] });
    s.add(rbox((bx1 - bx0) / n + 0.01, 0.01, 0.01, 0.004), t.steelDark, { pos: [bx0 + (bx1 - bx0) * (u + 0.5 / n), sagY(u + 0.5 / n) + 0.01, z0 - 0.05] });
  }
}

/**
 * Street furniture and sidewalk props, laid out in data order so each level theme can vary them
 * later. Kept clear of the queue lane in front of the hatch.
 * @param m - matte builder
 * @param s - steel builder
 * @param w - wood builder
 * @param l - lamp builder
 * @param t - theme
 * @param level - level grid
 * @param bare - draw only the curb: the level's own scenery supplies markings and props
 */
function street(m: ModelBuilder, s: ModelBuilder, w: ModelBuilder, l: ModelBuilder, t: Theme, level: LevelDef, bare: boolean): void {
  const { x0, x1, z0, z1 } = bounds(level);
  const cx = (x0 + x1) / 2;
  const curbZ = z0 - 0.45;
  const rnd = decoRandom(77);
  // Sidewalk: the curb face (the textured top is a separate plane), a pale curb edge, and
  // alternating yellow curb paint blocks.
  m.add(new THREE.PlaneGeometry(40, SIDEWALK_Y - STREET_Y), t.sidewalk, { pos: [cx, (SIDEWALK_Y + STREET_Y) / 2, curbZ] });
  m.add(rbox(40, 0.06, 0.16, 0.03), '#FFF8EA', { pos: [cx, SIDEWALK_Y - 0.02, curbZ - 0.06] });
  for (let x = x0 - 6; x < x1 + 6; x += 1.4) m.add(rbox(0.7, 0.062, 0.17, 0.03), PROP.bloomYellow, { pos: [x, SIDEWALK_Y - 0.019, curbZ - 0.06] });

  if (bare) return;

  // Parking bay lines either side of the truck plus a crosswalk at the far end.
  for (const x of [x0 - 0.95, x1 + 0.95]) m.add(rbox(0.1, 0.01, z1 - z0 + 1.5, 0.004), '#F4F1E8', { pos: [x, STREET_Y + 0.005, (z0 + z1) / 2 + 0.6] });
  for (const x of [x0 - 4.5, x1 + 4.5]) {
    for (let z = z0; z < z1 + 4; z += 1.6) m.add(rbox(0.12, 0.01, 0.8, 0.004), '#F4F1E8', { pos: [x, STREET_Y + 0.005, z] });
  }
  for (let i = 0; i < 12; i++) m.add(rbox(0.45, 0.01, 1.4, 0.004), '#F4F1E8', { pos: [x0 - 2 + i * 0.95, STREET_Y + 0.005, z1 + 3.4] });

  // Trees: trunk plus a lollipop crown of three greens, in clusters at the back of the sidewalk.
  const tree = (x: number, z: number, k: number) => {
    m.add(cyl(0.07 * k, 0.1 * k, 0.8 * k, 8), '#7A5638', { pos: [x, 0.4 * k, z] });
    m.add(sphere(0.55 * k, 12, 9), PROP.leaf, { pos: [x, 1.2 * k, z] });
    m.add(sphere(0.38 * k, 10, 8), PROP.leafLight, { pos: [x + 0.3 * k, 1.5 * k, z + 0.15 * k] });
    m.add(sphere(0.34 * k, 10, 8), PROP.leafDark, { pos: [x - 0.3 * k, 1.05 * k, z - 0.1 * k] });
  };
  tree(-0.6, -5.4, 0.95);
  tree(2.2, -5.8, 0.9);
  tree(4.8, -5.6, 1.0);
  tree(7.3, -5.2, 0.9);
  tree(7.0, -2.0, 0.85);
  tree(-0.7, -2.2, 0.8);

  // Hedge along the back with flower dots, and a row of colored planters.
  for (let x = -2; x <= 9.5; x += 1.15) {
    m.add(rbox(1.1, 0.4, 0.55, 0.2), x % 2 > 1 ? PROP.leafDark : PROP.leaf, { pos: [x, 0.2, -3.9] });
    for (let k = 0; k < 3; k++) m.add(sphere(0.05, 6, 5), [PROP.bloomRed, PROP.bloomPink, PROP.bloomYellow][(k + Math.round(x)) % 3]!, { pos: [x + (k - 1) * 0.3 + rnd() * 0.1, 0.42, -3.62] });
  }
  for (const [x, z, c] of [[0.5, -3.0, t.accent], [6.4, -3.3, t.wainscot], [5.0, -4.3, t.trim]] as const) {
    m.add(rbox(0.7, 0.3, 0.45, 0.08), c, { pos: [x, 0.15, z] });
    for (let k = 0; k < 4; k++) m.add(sphere(0.12, 8, 6), [PROP.leaf, PROP.bloomRed, PROP.bloomPink, PROP.bloomYellow][k]!, { pos: [x - 0.24 + k * 0.16, 0.35, z] });
  }

  // Bench beside the queue: wood slats on steel legs.
  const bx = x1 - 1.0;
  const bz = -2.6;
  for (let i = 0; i < 3; i++) w.add(rbox(1.3, 0.05, 0.12, 0.02), t.wood, { pos: [bx, 0.42, bz - 0.15 + i * 0.15] });
  w.add(rbox(1.3, 0.25, 0.05, 0.02), t.wood, { pos: [bx, 0.62, bz - 0.27] });
  for (const dx of [-0.55, 0.55]) s.add(rbox(0.06, 0.42, 0.42, 0.02), t.steelDark, { pos: [bx + dx, 0.21, bz] });

  // Lamp post with a glowing globe, beside the queue on the left.
  const lx = x0 + 0.3;
  const lz = curbZ - 0.5;
  s.add(cyl(0.12, 0.14, 0.12, 12), t.steelDark, { pos: [lx, 0.06, lz] });
  s.add(cyl(0.045, 0.06, 2.2, 10), t.steelDark, { pos: [lx, 1.2, lz] });
  m.add(dome(0.2, 14), t.accent, { pos: [lx, 2.3, lz] });
  l.add(sphere(0.14, 10, 8), PROP.bulb, { pos: [lx, 2.26, lz] });

  // Parked scooter: round body, seat, handlebar, two wheels and a headlight.
  const sx = x1 - 0.6;
  const sz = -1.75;
  m.add(cyl(0.16, 0.16, 0.1, 14), '#25262D', { pos: [sx, 0.16, sz + 0.35], rot: [0, 0, Math.PI / 2] });
  m.add(cyl(0.16, 0.16, 0.1, 14), '#25262D', { pos: [sx, 0.16, sz - 0.35], rot: [0, 0, Math.PI / 2] });
  m.add(rbox(0.22, 0.2, 0.75, 0.09), '#3FB8E8', { pos: [sx, 0.32, sz] });
  m.add(rbox(0.2, 0.07, 0.34, 0.03), '#2B2D36', { pos: [sx, 0.47, sz - 0.1] });
  s.add(cyl(0.02, 0.02, 0.4, 6), t.steel, { pos: [sx, 0.5, sz + 0.34] });
  s.add(rbox(0.4, 0.03, 0.03, 0.01), t.steel, { pos: [sx, 0.7, sz + 0.34] });
  l.add(sphere(0.05, 7, 5), PROP.bulb, { pos: [sx, 0.62, sz + 0.4] });

  // Trash bin with a lid, a newspaper box and an A-frame menu sign.
  m.add(cyl(0.2, 0.17, 0.55, 12), '#3C8DD9', { pos: [0.5, 0.28, -1.8] });
  m.add(cyl(0.22, 0.22, 0.05, 12), '#2A6BB0', { pos: [0.5, 0.58, -1.8] });
  m.add(rbox(0.3, 0.42, 0.3, 0.05), t.accent, { pos: [-0.15, 0.21, -1.8] });
  m.add(rbox(0.22, 0.12, 0.02, 0.01), '#FFFFFF', { pos: [-0.15, 0.3, -1.64] });
  const ax = x1 - 2.1;
  const az = -3.0;
  w.add(rbox(0.5, 0.62, 0.05, 0.02), t.woodDark, { pos: [ax, 0.32, az], rot: [-0.28, 0, 0] });
  m.add(rbox(0.42, 0.52, 0.03, 0.02), PROP.chalk, { pos: [ax, 0.33, az + 0.03], rot: [-0.28, 0, 0] });
  m.add(sphere(0.09, 8, 6), FOOD.bun, { pos: [ax, 0.4, az + 0.07], scale: [1, 0.6, 0.4] });
  m.add(rbox(0.28, 0.04, 0.02, 0.01), '#FFFFFF', { pos: [ax, 0.24, az + 0.08], rot: [-0.28, 0, 0] });

  // A traffic cone and a manhole cover by the truck, plus a puddle of bright paint.
  const coneX = x1 + 1.3;
  const coneZ = z1 - 0.5;
  m.add(rbox(0.36, 0.04, 0.36, 0.015), '#F26B1D', { pos: [coneX, STREET_Y + 0.02, coneZ] });
  m.add(cyl(0.03, 0.14, 0.4, 12), '#F26B1D', { pos: [coneX, STREET_Y + 0.24, coneZ] });
  m.add(cyl(0.085, 0.1, 0.07, 12), '#FFFFFF', { pos: [coneX, STREET_Y + 0.25, coneZ] });
  m.add(cyl(0.34, 0.34, 0.012, 16), '#4A4F7A', { pos: [x0 - 1.8, STREET_Y + 0.008, z0 + 3.4] });
}

/**
 * Awning over the hatch: a striped slab sloping down and away from the wall, with a scalloped
 * valance. Stripe UVs come from x so the stripes run front to back across slab and valance.
 * @param level - level grid
 * @returns awning geometry
 */
function awningGeometry(level: LevelDef): THREE.BufferGeometry {
  const { x0, x1, z0 } = bounds(level);
  const cx = (x0 + x1) / 2;
  const [hx0, hx1] = hatchSpan(level, cx);
  const aw = hx1 - hx0 + 0.9;
  const acx = (hx0 + hx1) / 2;
  const g = new THREE.BoxGeometry(aw, 0.06, 0.8);
  const parts: THREE.BufferGeometry[] = [g.toNonIndexed()];
  g.dispose();
  const n = 14;
  for (let i = 0; i < n; i++) {
    const disc = new THREE.CircleGeometry(aw / n / 2, 10, Math.PI, Math.PI).toNonIndexed();
    disc.translate(-aw / 2 + (i + 0.5) * (aw / n), -0.02, -0.4);
    parts.push(disc);
  }
  const merged = new ModelBuilder();
  for (const p of parts) {
    for (const name of Object.keys(p.attributes)) if (!['position', 'normal', 'uv'].includes(name)) p.deleteAttribute(name);
    const pos = p.attributes.position!;
    const uv = p.attributes.uv!;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + aw / 2) / aw, 0.5);
    merged.add(p, '#FFFFFF');
  }
  const out = merged.build();
  out.rotateX(-0.3);
  out.translate(acx, BACK_WALL_H + 0.12, z0 - WALL - 0.34);
  return out;
}

/**
 * Bunting under the awning edge and the glowing bulb strings, as unlit/matte flags.
 * @param m - matte builder
 * @param l - lamp builder
 * @param t - theme
 * @param level - level grid
 */
function bunting(m: ModelBuilder, t: Theme, level: LevelDef): void {
  const { x0, x1, z0 } = bounds(level);
  const cx = (x0 + x1) / 2;
  const [hx0, hx1] = hatchSpan(level, cx);
  const colors = [t.accent, t.trim, t.wainscot, '#FFFFFF', '#FF8FC2'];
  const a = hx0 - 0.35;
  const b = hx1 + 0.35;
  const n = 14;
  const z = z0 - WALL - 0.7;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    const y = BACK_WALL_H + 0.0 - Math.sin(u * Math.PI) * 0.0;
    m.add(flag(0.2, 0.22), colors[i % colors.length]!, { pos: [a + (b - a) * u, y, z], rot: [0.0, 0, 0] });
  }
}

/**
 * The truck, its floor and the street, merged per material for a handful of draw calls.
 * @param props.level - level whose grid the truck wraps
 * @param props.theme - active theme
 * @param props.bareStreet - leave the street and pavement empty for a level environment to dress
 */
export function TruckDressing({ level, theme, bareStreet = false }: { level: LevelDef; theme: Theme; bareStreet?: boolean }) {
  const built = useMemo(() => {
    const m = new ModelBuilder();
    const s = new ModelBuilder();
    const w = new ModelBuilder();
    const l = new ModelBuilder();
    truckBody(m, s, w, l, theme, level);
    street(m, s, w, l, theme, level, bareStreet);
    bunting(m, theme, level);
    truckDetails(m, s, w, l, theme, level);
    // Darken everything towards the ground it stands on.
    const ao = { floor: 0, reach: 0.75, strength: 0.3, tint: theme.shadowTint };
    return { matte: shade(m.build(), ao), steel: shade(s.build(), ao), wood: shade(w.build(), ao), lamp: l.build(), floor: floorGeometry(level, theme), rug: rugGeometry(level, theme), awning: awningGeometry(level) };
  }, [level, theme, bareStreet]);

  const floorMat = useMemo(() => new THREE.MeshStandardMaterial({ map: floorTexture(theme), vertexColors: true, roughness: 0.8 }), [theme]);
  const rugMat = useMemo(() => new THREE.MeshStandardMaterial({ map: rugTexture(theme), vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), [theme]);
  const awningMat = useMemo(() => new THREE.MeshStandardMaterial({ map: awningTexture(theme), roughness: 0.9, side: THREE.DoubleSide }), [theme]);
  const streetMat = useMemo(() => {
    const map = streetTexture(theme).clone();
    map.repeat.set(10, 5);
    map.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map, roughness: 1 });
  }, [theme]);
  const sidewalkMat = useMemo(() => {
    const map = sidewalkTexture(theme).clone();
    map.repeat.set(40, 12);
    map.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map, roughness: 0.95 });
  }, [theme]);

  const { x0, x1, z0 } = bounds(level);
  const cx = (x0 + x1) / 2;
  const curbZ = z0 - 0.45;
  return (
    <group raycast={() => null}>
      <mesh geometry={built.floor} material={floorMat} receiveShadow raycast={() => null} />
      <mesh geometry={built.rug} material={rugMat} receiveShadow raycast={() => null} />
      <mesh geometry={built.matte} material={matteMat} castShadow receiveShadow raycast={() => null} />
      <mesh geometry={built.steel} material={steelMat} castShadow receiveShadow raycast={() => null} />
      <mesh geometry={built.wood} material={woodMat} castShadow receiveShadow raycast={() => null} />
      <mesh geometry={built.lamp} material={lampMat} raycast={() => null} />
      <mesh geometry={built.awning} material={awningMat} castShadow raycast={() => null} />
      {/* The street starts at the curb (nothing under the sidewalk) and is drawn last, so pixels
          already covered by the truck fail the depth test before any shading. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, STREET_Y, curbZ + STREET_DEPTH / 2]} material={streetMat} receiveShadow renderOrder={1} raycast={() => null}>
        <planeGeometry args={[STREET_DEPTH * 2, STREET_DEPTH]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, SIDEWALK_Y + 0.001, curbZ - 6]} material={sidewalkMat} receiveShadow raycast={() => null}>
        <planeGeometry args={[40, 12]} />
      </mesh>
    </group>
  );
}
