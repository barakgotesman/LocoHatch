import { useMemo } from 'react';
import * as THREE from 'three';
import type { LevelDef } from '@loco/shared';
import { awningTexture, floorTexture, matteMat, sidewalkTexture, steelMat, streetTexture, woodMat } from '../materials';
import { STATION } from '../ids';
import type { Theme } from '../theme';
import { FOOD } from '../theme';
import { ModelBuilder, cyl, decoRandom, dome, rbox, sphere } from './build';

/**
 * The truck shell and the street around it. Everything static is merged per material, so the
 * whole world outside the stations costs about eight draw calls. Grid convention: tile (x, y)
 * is centred on world (x, 0, y); the hatch row is y = 0 (top of the screen) and the cab is past
 * the last row (bottom of the screen). +z faces the camera.
 */

/** Ground levels. The truck floor is y = 0; the street sits lower so the truck body shows. */
const STREET_Y = -0.45;
const SIDEWALK_Y = 0;
/** Depth of the street plane from the curb towards the cab (it is twice as wide). */
const STREET_DEPTH = 30;

/** Truck shell bounds around a level grid, in world units. */
function bounds(level: LevelDef) {
  return {
    x0: -0.7,
    x1: level.cols - 0.3,
    z0: -0.7,
    z1: level.rows - 0.5,
  };
}

/**
 * Interior floor whose UVs come from world position, so the texture's checker lines up exactly
 * with the game grid (one tile per cell) whatever the truck size.
 * @param level - level grid
 * @returns floor geometry at y = 0
 */
function floorGeometry(level: LevelDef): THREE.BufferGeometry {
  const { x0, x1, z0, z1 } = bounds(level);
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
  g.rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const pos = g.attributes.position!;
  const uv = g.attributes.uv!;
  // The texture holds a 2x2 checker, so one texture repeat spans two tiles; tile edges sit on
  // half-integers, hence the +0.5.
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + 0.5) / 2, -(pos.getZ(i) + 0.5) / 2);
  uv.needsUpdate = true;
  return g;
}

/**
 * Truck body: chassis skirt, low walls with a trim cap and accent stripe, wheels, the cab past
 * the bottom row, and the hatch frame with a sign on top.
 * @param m - matte builder
 * @param s - steel builder
 * @param t - theme
 * @param level - level grid
 */
function truckBody(m: ModelBuilder, s: ModelBuilder, t: Theme, level: LevelDef): void {
  const { x0, x1, z0, z1 } = bounds(level);
  const cx = (x0 + x1) / 2;
  const wall = 0.3;
  const outerX0 = x0 - wall;
  const outerX1 = x1 + wall;
  const outerZ0 = z0 - wall;
  const outerZ1 = z1 + wall;
  const len = outerZ1 - outerZ0;
  const cz = (outerZ0 + outerZ1) / 2;
  const width = outerX1 - outerX0;
  const bottom = STREET_Y + 0.17;

  // Chassis skirt: only the visible band at the front and back ends (the side walls already
  // reach the ground). A solid block under the floor would be shaded and then hidden by the
  // floor, and overdraw is the main cost on low-end GPUs.
  for (const z of [outerZ0 + wall / 2, outerZ1 - wall / 2]) {
    m.add(rbox(width, -0.01 - bottom, wall, 0.06), t.body, { pos: [cx, (bottom - 0.01) / 2, z] });
  }
  // Side walls, back wall and the low hatch-side wall.
  for (const x of [x0 - wall / 2, x1 + wall / 2]) {
    m.add(rbox(wall, 0.5 - bottom, len, 0.08), t.body, { pos: [x, (0.5 + bottom) / 2, cz] });
    m.add(rbox(wall + 0.05, 0.07, len + 0.05, 0.03), t.trim, { pos: [x, 0.52, cz] });
    // Accent stripe along the outside of the body.
    const out = x < cx ? -1 : 1;
    m.add(rbox(0.03, 0.09, len - 0.3, 0.012), t.accent, { pos: [x + out * (wall / 2 + 0.005), 0.05, cz] });
  }
  m.add(rbox(width, 0.5 - bottom, wall, 0.08), t.body, { pos: [cx, (0.5 + bottom) / 2, z1 + wall / 2] });
  m.add(rbox(width + 0.05, 0.07, wall + 0.05, 0.03), t.trim, { pos: [cx, 0.52, z1 + wall / 2] });
  m.add(rbox(width, 0.4 - bottom, wall, 0.08), t.body, { pos: [cx, (0.4 + bottom) / 2, z0 - wall / 2] });
  m.add(rbox(width + 0.05, 0.07, wall + 0.05, 0.03), t.trim, { pos: [cx, 0.42, z0 - wall / 2] });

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

  // Cab past the bottom row: hood, windshield and headlights. Mostly below the play area, it
  // tells the player which way the truck faces.
  const cabZ = outerZ1 + 0.75;
  m.add(rbox(width - 0.2, 0.75, 1.5, 0.18), t.body, { pos: [cx, bottom + 0.375, cabZ] });
  m.add(rbox(width - 0.6, 0.45, 0.9, 0.16), t.body, { pos: [cx, bottom + 0.95, cabZ - 0.2] });
  m.add(rbox(width - 0.75, 0.32, 0.05, 0.03), '#2F3D5C', { pos: [cx, bottom + 0.98, cabZ + 0.27], rot: [-0.35, 0, 0] });
  for (const side of [-1, 1]) m.add(sphere(0.12, 10, 8), '#FFF3C4', { pos: [cx + side * (width / 2 - 0.55), bottom + 0.45, cabZ + 0.72], scale: [1, 1, 0.5] });
  s.add(rbox(width - 0.1, 0.12, 0.12, 0.05), '#D5DAE2', { pos: [cx, bottom + 0.12, cabZ + 0.76] });

  // Hatch frame: two posts and a header above the serving wall, with a round burger sign.
  const hatchXs = level.stations.filter((st) => st.kind === STATION.hatch).map((st) => st.pos.x);
  const hx0 = (hatchXs.length ? Math.min(...hatchXs) : cx - 1) - 0.6;
  const hx1 = (hatchXs.length ? Math.max(...hatchXs) : cx + 1) + 0.6;
  const hz = z0 - wall / 2;
  for (const x of [hx0, hx1]) m.add(rbox(0.12, 0.75, 0.14, 0.04), t.body, { pos: [x, 0.8, hz] });
  m.add(rbox(hx1 - hx0 + 0.2, 0.14, 0.18, 0.05), t.body, { pos: [(hx0 + hx1) / 2, 1.2, hz] });
  const signX = (hx0 + hx1) / 2;
  m.add(cyl(0.34, 0.34, 0.06, 24), t.trim, { pos: [signX, 1.55, hz], rot: [Math.PI / 2 - 0.2, 0, 0] });
  // The sign's burger: crown, patty and heel as flat layers facing the camera.
  for (const [dy, w, h, c] of [[0.09, 0.4, 0.12, FOOD.bun], [0, 0.44, 0.06, FOOD.pattyCooked], [-0.08, 0.4, 0.08, FOOD.bun]] as const) {
    m.add(rbox(w, h, 0.04, Math.min(h / 2 - 0.002, 0.05)), c, { pos: [signX, 1.55 + dy, hz + 0.04], rot: [-0.2, 0, 0] });
  }

  // Interior clutter on the wall caps: a spice row and squeeze bottles. Small, but it says
  // "kitchen" and breaks up the long flat walls.
  const rnd = decoRandom(21);
  const jarColors = [t.accent, '#F4D35E', '#7BC47F', '#F28C28', '#FFFFFF'];
  for (let i = 0; i < 5; i++) {
    m.add(cyl(0.05, 0.05, 0.12, 8), jarColors[i % jarColors.length]!, { pos: [x0 - wall / 2, 0.62, z1 - 0.4 - i * 0.16] });
  }
  for (let i = 0; i < 3; i++) {
    const c = i === 0 ? '#E8432E' : i === 1 ? '#F4C430' : '#FFFFFF';
    m.add(cyl(0.045, 0.055, 0.2, 8), c, { pos: [x1 + wall / 2, 0.66, z0 + 0.6 + i * 0.15 + rnd() * 0.02] });
    m.add(cyl(0.01, 0.025, 0.06, 6), c, { pos: [x1 + wall / 2, 0.79, z0 + 0.6 + i * 0.15] });
  }
}

/**
 * Office park street furniture: curb, planters with round trees, a bench, a lamp post, hedges,
 * parking lines and a cone. Kept to the edges so the kitchen stays clear.
 * @param m - matte builder
 * @param s - steel builder
 * @param w - wood builder
 * @param t - theme
 * @param level - level grid
 */
function street(m: ModelBuilder, s: ModelBuilder, w: ModelBuilder, t: Theme, level: LevelDef): void {
  const { x0, x1, z0, z1 } = bounds(level);
  const cx = (x0 + x1) / 2;
  const curbZ = z0 - 0.45;
  // Sidewalk: only its curb face is geometry (the textured top is a separate plane), so the
  // pavement is shaded once instead of twice. Then a pale curb edge.
  m.add(new THREE.PlaneGeometry(40, SIDEWALK_Y - STREET_Y), t.sidewalk, { pos: [cx, (SIDEWALK_Y + STREET_Y) / 2, curbZ] });
  m.add(rbox(40, 0.06, 0.16, 0.03), '#EEEAE2', { pos: [cx, SIDEWALK_Y - 0.02, curbZ - 0.06] });

  // Parking bay lines either side of the truck.
  for (const x of [x0 - 0.95, x1 + 0.95]) m.add(rbox(0.1, 0.01, z1 - z0 + 1.5, 0.004), '#F4F1E8', { pos: [x, STREET_Y + 0.005, (z0 + z1) / 2 + 0.6] });
  for (const x of [x0 - 4.5, x1 + 4.5]) {
    for (let z = z0; z < z1 + 4; z += 1.6) m.add(rbox(0.12, 0.01, 0.8, 0.004), '#F4F1E8', { pos: [x, STREET_Y + 0.005, z] });
  }

  // Planters with lollipop trees at both ends of the sidewalk.
  for (const x of [x0 - 2.2, x1 + 2.2]) {
    m.add(rbox(1.0, 0.4, 1.0, 0.06), '#B8B2A7', { pos: [x, 0.2, curbZ - 1.6] });
    m.add(rbox(0.86, 0.06, 0.86, 0.03), '#6B4A2E', { pos: [x, 0.41, curbZ - 1.6] });
    m.add(cyl(0.06, 0.08, 0.7, 8), '#7A5638', { pos: [x, 0.75, curbZ - 1.6] });
    m.add(sphere(0.55, 14, 10), t.grass, { pos: [x, 1.35, curbZ - 1.6] });
    m.add(sphere(0.38, 12, 9), '#9BCB7F', { pos: [x + 0.25, 1.55, curbZ - 1.4] });
  }
  // Low hedge along the back of the sidewalk.
  for (let i = -6; i <= 12; i += 1.2) m.add(rbox(1.15, 0.5, 0.6, 0.22), '#5E9E57', { pos: [i, 0.25, curbZ - 3.6] });

  // Bench beside the queue: wood slats on steel legs.
  const bx = x1 + 1.6;
  const bz = curbZ - 1.9;
  for (let i = 0; i < 3; i++) w.add(rbox(1.3, 0.05, 0.12, 0.02), t.wood, { pos: [bx, 0.42, bz - 0.15 + i * 0.15] });
  w.add(rbox(1.3, 0.25, 0.05, 0.02), t.wood, { pos: [bx, 0.62, bz - 0.27] });
  for (const dx of [-0.55, 0.55]) s.add(rbox(0.06, 0.42, 0.42, 0.02), t.steelDark, { pos: [bx + dx, 0.21, bz] });

  // Lamp post at the left of the queue.
  const lx = x0 - 1.1;
  const lz = curbZ - 0.5;
  s.add(cyl(0.12, 0.14, 0.12, 12), t.steelDark, { pos: [lx, 0.06, lz] });
  s.add(cyl(0.045, 0.06, 2.2, 10), t.steelDark, { pos: [lx, 1.2, lz] });
  m.add(dome(0.2, 14), t.steelDark, { pos: [lx, 2.3, lz] });
  m.add(sphere(0.12, 10, 8), '#FFF6D8', { pos: [lx, 2.28, lz] });

  // A traffic cone behind the truck: tiny, but it sells the "parked on a street" read.
  const coneX = x1 + 1.3;
  const coneZ = z1 - 0.5;
  m.add(rbox(0.36, 0.04, 0.36, 0.015), '#F26B1D', { pos: [coneX, STREET_Y + 0.02, coneZ] });
  m.add(cyl(0.03, 0.14, 0.4, 12), '#F26B1D', { pos: [coneX, STREET_Y + 0.24, coneZ] });
  m.add(cyl(0.085, 0.1, 0.07, 12), '#FFFFFF', { pos: [coneX, STREET_Y + 0.25, coneZ] });
}

/**
 * Awning over the hatch: a box whose top carries the striped texture, sloping down and away
 * from the truck, plus a scalloped valance.
 * @param level - level grid
 * @returns awning geometry with UVs scaled for eight stripes
 */
function awningGeometry(level: LevelDef): THREE.BufferGeometry {
  const { x0, x1, z0 } = bounds(level);
  const cx = (x0 + x1) / 2;
  const w = x1 - x0 + 0.2;
  const g = new THREE.BoxGeometry(w, 0.05, 0.75);
  // Valance: small half-discs hanging off the outer edge, sharing the box's material.
  const parts: THREE.BufferGeometry[] = [g.toNonIndexed()];
  g.dispose();
  const n = 12;
  for (let i = 0; i < n; i++) {
    const disc = new THREE.CircleGeometry(w / n / 2, 10, Math.PI, Math.PI).toNonIndexed();
    disc.translate(-w / 2 + (i + 0.5) * (w / n), -0.02, -0.375);
    parts.push(disc);
  }
  for (const p of parts) {
    for (const name of Object.keys(p.attributes)) if (!['position', 'normal', 'uv'].includes(name)) p.deleteAttribute(name);
  }
  // Recompute UVs from x so stripes run front to back and line up across box and valance.
  const merged = new ModelBuilder();
  const geoms = parts.map((p) => {
    const pos = p.attributes.position!;
    const uv = p.attributes.uv!;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, 0.5);
    return p;
  });
  for (const p of geoms) merged.add(p, '#FFFFFF');
  const out = merged.build();
  out.rotateX(-0.32);
  out.translate(cx, 1.1, z0 - 0.75);
  return out;
}

/**
 * The truck, its floor and the street, merged per material for a handful of draw calls.
 * @param props.level - level whose grid the truck wraps
 * @param props.theme - active theme
 */
export function TruckDressing({ level, theme }: { level: LevelDef; theme: Theme }) {
  const built = useMemo(() => {
    const m = new ModelBuilder();
    const s = new ModelBuilder();
    const w = new ModelBuilder();
    truckBody(m, s, theme, level);
    street(m, s, w, theme, level);
    return { matte: m.build(), steel: s.build(), wood: w.build(), floor: floorGeometry(level), awning: awningGeometry(level) };
  }, [level, theme]);

  const floorMat = useMemo(() => new THREE.MeshStandardMaterial({ map: floorTexture(theme), roughness: 0.85 }), [theme]);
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
      <mesh geometry={built.matte} material={matteMat} castShadow receiveShadow raycast={() => null} />
      <mesh geometry={built.steel} material={steelMat} castShadow receiveShadow raycast={() => null} />
      <mesh geometry={built.wood} material={woodMat} castShadow receiveShadow raycast={() => null} />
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
