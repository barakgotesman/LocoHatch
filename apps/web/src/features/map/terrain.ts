import * as THREE from 'three';
import { PLAIN_UV } from './mapMaterials';
import { STOPS, WATER_Y, blendStops, heightAt, regionSpans } from './mapLayout';
import type { MapSlot } from './mapLayout';

/**
 * Terrain of the map: one continuous Mediterranean coast (sea on the left, foam, sand, a
 * wave-patterned promenade, paved town) and the road along it. All raw triangles with vertex
 * colors, merged into one mesh per ground texture.
 */

/** Road surface width. */
export const ROAD_WIDTH = 1.05;
/** Raised kerb width on each side of the road. */
const KERB = 0.14;
/** Road surface height above the ground. */
export const ROAD_LIFT = 0.07;
/** Average x of the waterline. */
const SHORE_X = -2.75;
/** Width of the promenade behind the sand. */
export const PROMENADE_WIDTH = 0.6;
/** How far inland the paving reaches (past the edge of any phone screen). */
/** East edge of the land. Wide desktop windows see well past the road, so it reaches beyond the fog. */
const LAND_EDGE_X = 20;
/** Width of the slope from the water up to dry sand. */
const BEACH_SLOPE = 0.45;
/** Row length of the terrain strips along z. */
const STEP = 0.22;

const COLOR = {
  road: '#646675',
  kerbBlue: '#2C6FB7',
  kerbWhite: '#F6F1E6',
  kerbSide: '#8C8778',
  dash: '#F6F1E6',
  foam: '#FFFFFF',
  shallow: '#7FD6CE',
  wetSand: '#C9A873',
  sand: '#EBD3A0',
  quay: '#B48D5E',
  promLight: '#F1E9D6',
  promDark: '#C29A73',
} as const;

/** Flat triangle soup with color and uv; the terrain's mini builder. */
class Soup {
  private pos: number[] = [];
  private col: number[] = [];
  private uv: number[] = [];
  private c = new THREE.Color();

  /**
   * Quad a-b-c-d around its edge. Materials are double-sided, so winding does not matter.
   * @param a - corner
   * @param b - corner
   * @param c - corner
   * @param d - corner
   * @param color - flat color
   * @param textured - map xz onto the ground pattern, else sample its white patch
   */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: string, textured = false): void {
    this.c.set(color);
    for (const p of [a, b, c, a, c, d]) {
      this.pos.push(p.x, p.y, p.z);
      this.col.push(this.c.r, this.c.g, this.c.b);
      if (textured) this.uv.push(p.x / 3, -p.z / 3);
      else this.uv.push(PLAIN_UV[0], PLAIN_UV[1]);
    }
  }

  /**
   * Finish as a geometry with flat normals, all facing up or out.
   * @returns geometry
   */
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

/**
 * Waterline x at a point along the coast: two sine octaves make coves that never repeat visibly.
 * @param z - world z
 * @returns x of the water's edge
 */
export function shoreX(z: number): number {
  return SHORE_X + 0.28 * Math.sin(z * 0.42 + 1.1) + 0.1 * Math.sin(z * 1.37);
}

/**
 * Inland edge of the sand, where the promenade starts.
 * @param slots - pads
 * @param z - world z
 * @returns x
 */
export function sandEdgeX(slots: readonly MapSlot[], z: number): number {
  return shoreX(z) + blendStops(slots, z, (s) => s.sand);
}

/** The terrain, one geometry per ground texture. */
export interface Coast {
  sand: THREE.BufferGeometry;
  paving: THREE.BufferGeometry;
}

/**
 * Build the coast from the near end of the map to the far end.
 * @param slots - pads
 * @returns sand and paving geometries
 */
export function buildCoast(slots: readonly MapSlot[]): Coast {
  const spans = regionSpans(slots);
  const near = spans[0]![0];
  const far = spans.at(-1)![1];
  const sand = new Soup();
  const paving = new Soup();
  const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  const rows = Math.ceil((near - far) / STEP);
  for (let i = 0; i < rows; i++) {
    const z0 = near - i * STEP;
    const z1 = near - (i + 1) * STEP;
    const zm = (z0 + z1) / 2;
    const h0 = heightAt(slots, z0);
    const h1 = heightAt(slots, z1);
    const s0 = shoreX(z0);
    const s1 = shoreX(z1);
    const w = blendStops(slots, zm, (s) => s.sand);
    const quay = w < 0.25;
    const stop = STOPS[Math.max(0, spans.findIndex(([n, f]) => zm <= n && zm > f))]!;
    /** A strip between two offsets from the waterline; a null height follows the ground. */
    const strip = (soup: Soup, a: number, b: number, ya: number | null, yb: number | null, color: string, textured = false): void =>
      soup.quad(v(s0 + a, ya ?? h0, z0), v(s0 + b, yb ?? h0, z0), v(s1 + b, yb ?? h1, z1), v(s1 + a, ya ?? h1, z1), color, textured);
    const sea = WATER_Y - 0.05;

    // Shallows and a foam line that thickens and thins along the coast.
    const foam = 0.12 + 0.06 * Math.sin(zm * 2.6);
    strip(sand, -0.7, -foam, WATER_Y + 0.008, WATER_Y + 0.008, COLOR.shallow);
    strip(sand, -foam, 0.04, WATER_Y + 0.02, WATER_Y + 0.02, COLOR.foam);
    if (quay) {
      // Stone harbour wall straight down into the water.
      strip(sand, 0, 0.001, sea, null, COLOR.quay);
      strip(paving, 0, 0.18, null, null, COLOR.promLight);
    } else {
      const slope = Math.min(BEACH_SLOPE, w * 0.6);
      strip(sand, 0, slope, sea, null, COLOR.wetSand);
      strip(sand, slope, w, null, null, COLOR.sand, true);
    }

    const prom = quay ? 0.18 : w;
    // Promenade: wave lines, the signature paving of the sea front.
    const cells = 6;
    for (let k = 0; k < cells; k++) {
      const wave = (k + 0.5) / cells + 0.3 * Math.sin(zm * 3.2);
      strip(paving, prom + (k / cells) * PROMENADE_WIDTH, prom + ((k + 1) / cells) * PROMENADE_WIDTH, null, null, Math.floor(wave * 3 + 10) % 2 ? COLOR.promDark : COLOR.promLight);
    }
    // Town ground out to the edge; the beach stretch stays sandy.
    const inland = prom + PROMENADE_WIDTH;
    const soup = stop.region === 'beach' ? sand : paving;
    soup.quad(v(s0 + inland, h0, z0), v(LAND_EDGE_X, h0, z0), v(LAND_EDGE_X, h1, z1), v(s1 + inland, h1, z1), stop.top, true);
  }
  // Close the near and far ends so the land reads as solid.
  for (const z of [near, far]) {
    const h = heightAt(slots, z);
    sand.quad(v(shoreX(z), WATER_Y - 0.05, z), v(LAND_EDGE_X, WATER_Y - 0.05, z), v(LAND_EDGE_X, h, z), v(shoreX(z), h, z), COLOR.quay);
  }
  return { sand: sand.build(), paving: paving.build() };
}

/**
 * The road: dark asphalt, the blue-and-white painted kerbs of the city, white centre dashes,
 * following the ground height.
 * @param slots - pads
 * @param curve - road curve
 * @returns geometry (vertex colors, plain uvs)
 */
export function buildRoad(slots: readonly MapSlot[], curve: THREE.Curve<THREE.Vector3>): THREE.BufferGeometry {
  const s = new Soup();
  const samples = slots.length * 24;
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const half = ROAD_WIDTH / 2;
  const at = (u: number, off: number, lift: number): THREE.Vector3 => {
    curve.getPointAt(u, p);
    curve.getTangentAt(u, t);
    const side = new THREE.Vector3(t.z, 0, -t.x).normalize();
    const y = heightAt(slots, p.z) + lift;
    return new THREE.Vector3(p.x + side.x * off, y, p.z + side.z * off);
  };
  for (let i = 0; i < samples; i++) {
    const u0 = i / samples;
    const u1 = (i + 1) / samples;
    const strip = (o0: number, o1: number, l0: number, l1: number, color: string): void =>
      s.quad(at(u0, o0, l0), at(u0, o1, l1), at(u1, o1, l1), at(u1, o0, l0), color);
    strip(-half, half, ROAD_LIFT, ROAD_LIFT, COLOR.road);
    const kerb = i % 4 < 2 ? COLOR.kerbBlue : COLOR.kerbWhite;
    for (const sd of [-1, 1]) {
      strip(sd * half, sd * (half + KERB), ROAD_LIFT + 0.04, ROAD_LIFT + 0.04, kerb);
      strip(sd * half, sd * half, ROAD_LIFT, ROAD_LIFT + 0.04, COLOR.kerbSide);
      strip(sd * (half + KERB), sd * (half + KERB), ROAD_LIFT + 0.04, -0.06, COLOR.kerbSide);
    }
    if (i % 6 < 3) strip(-0.04, 0.04, ROAD_LIFT + 0.006, ROAD_LIFT + 0.006, COLOR.dash);
  }
  return s.build();
}
