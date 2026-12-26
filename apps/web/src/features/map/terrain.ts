import * as THREE from 'three';
import { decoRandom } from '../../rendering/models/build';
import { PLAIN_UV } from './mapMaterials';
import { STOPS, WATER_Y, heightAt, regionSpans } from './mapLayout';
import type { MapSlot } from './mapLayout';

/**
 * Terrain of the map: one raised island slab per region with a bevelled lip, banded strata
 * walls, a foam rim and a shallow-water halo; plus the hero road. All raw triangles with vertex
 * colors, merged per region so each region is one draw call.
 */

/** Island half width before the coastline noise. */
export const ISLAND_HALF = 4.5;
/** Road surface width. */
export const ROAD_WIDTH = 1.05;
/** Raised kerb width on each side of the road. */
const KERB = 0.16;
/** Road surface height above the ground. */
export const ROAD_LIFT = 0.07;
const SLAB_BOTTOM = WATER_Y - 0.6;
/** How far the strata walls flare out per unit of drop, so cliffs look sturdy, not cut. */
const FLARE = 0.12;

const COLOR = {
  road: '#FFD45C',
  roadDark: '#F4B93A',
  kerb: '#FF8A3D',
  kerbSide: '#A24B22',
  dash: '#FFFFFF',
  foam: '#FFFFFF',
  shallow: '#8CE8F5',
} as const;

/** Flat triangle soup with color and uv; the terrain's mini builder. */
class Soup {
  pos: number[] = [];
  col: number[] = [];
  uv: number[] = [];
  private c = new THREE.Color();

  /**
   * One triangle.
   * @param a - corner
   * @param b - corner
   * @param d - corner
   * @param color - flat color
   * @param uvMode - 'world' maps xz to the ground pattern, 'plain' samples the white patch
   */
  tri(a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, color: string, uvMode: 'world' | 'plain'): void {
    this.c.set(color);
    for (const p of [a, b, d]) {
      this.pos.push(p.x, p.y, p.z);
      this.col.push(this.c.r, this.c.g, this.c.b);
      if (uvMode === 'world') this.uv.push(p.x / 3, -p.z / 3);
      else this.uv.push(PLAIN_UV[0], PLAIN_UV[1]);
    }
  }

  /**
   * Quad a-b-c-d (counter-clockwise seen from its front).
   * @param a - corner
   * @param b - corner
   * @param c - corner
   * @param d - corner
   * @param color - flat color
   * @param uvMode - see tri
   */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: string, uvMode: 'world' | 'plain' = 'plain'): void {
    this.tri(a, b, c, color, uvMode);
    this.tri(a, c, d, color, uvMode);
  }

  /**
   * Finish as a geometry with flat normals.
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
 * Coastline of a region: a long rounded rectangle with a noisy, cove-cut edge.
 * @param near - near z
 * @param far - far z
 * @param seed - noise seed
 * @param halfLeft - base half width on the left
 * @param halfRight - base half width on the right
 * @returns closed outline (x, z), counter-clockwise seen from above
 */
export function coastline(near: number, far: number, seed: number, halfLeft = ISLAND_HALF, halfRight = ISLAND_HALF): THREE.Vector2[] {
  const rnd = decoRandom(seed);
  const ph = [rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6];
  // Coves: two sine octaves of different wavelength, so edges never repeat visibly.
  const edge = (z: number, k: number): number => 0.35 * Math.sin(z * 0.9 + ph[k]!) + 0.22 * Math.sin(z * 2.3 + ph[k + 1]!);
  const pts: THREE.Vector2[] = [];
  const corner = 0.6;
  const step = 0.3;
  // Right edge from near to far, far edge right to left, left edge far to near, near edge left to right.
  for (let z = near - corner; z > far + corner; z -= step) pts.push(new THREE.Vector2(halfRight + edge(z, 0), z));
  for (let x = halfRight - corner; x > -halfLeft + corner; x -= step) pts.push(new THREE.Vector2(x, far + 0.08 * Math.sin(x * 3 + ph[2]!)));
  for (let z = far + corner; z < near - corner; z += step) pts.push(new THREE.Vector2(-halfLeft - edge(z, 2), z));
  for (let x = -halfLeft + corner; x < halfRight - corner; x += step) pts.push(new THREE.Vector2(x, near + 0.08 * Math.sin(x * 3 + ph[3]!)));
  // Seen from above with +z toward the viewer this winding is clockwise in (x, z); normalise.
  if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse();
  return pts;
}

/**
 * Outline pushed outward along its vertex normals.
 * @param pts - closed outline
 * @param d - distance
 * @returns new outline
 */
function offset(pts: readonly THREE.Vector2[], d: number): THREE.Vector2[] {
  const n = pts.length;
  const area = THREE.ShapeUtils.area(pts as THREE.Vector2[]);
  // Outward normal depends on winding: for counter-clockwise (positive area) it is (dy, -dx).
  const sgn = area > 0 ? 1 : -1;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n]!;
    const b = pts[(i + 1) % n]!;
    const t = new THREE.Vector2(b.x - a.x, b.y - a.y).normalize();
    return new THREE.Vector2(p.x + t.y * d * sgn, p.y - t.x * d * sgn);
  });
}

/**
 * A ring band between two outlines at a height (foam, shallows).
 * @param s - soup
 * @param inner - inner outline
 * @param outer - outer outline
 * @param y - height
 * @param color - color
 */
function band(s: Soup, inner: THREE.Vector2[], outer: THREE.Vector2[], y: number, color: string): void {
  const n = inner.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    s.quad(
      new THREE.Vector3(inner[i]!.x, y, inner[i]!.y),
      new THREE.Vector3(outer[i]!.x, y, outer[i]!.y),
      new THREE.Vector3(outer[j]!.x, y, outer[j]!.y),
      new THREE.Vector3(inner[j]!.x, y, inner[j]!.y),
      color,
    );
  }
}

/**
 * One region island: top cap with the ground pattern, a bevelled lip, wavy strata walls down
 * into the water, then foam and shallows around the waterline.
 * @param outline - coastline
 * @param stopIndex - region
 * @param seed - strata wobble seed
 * @returns geometry
 */
function island(outline: THREE.Vector2[], stopIndex: number, seed: number): THREE.BufferGeometry {
  const stop = STOPS[stopIndex]!;
  const top = stop.height;
  const s = new Soup();
  const lipIn = offset(outline, -0.12);
  // Top cap, triangulated inside the lip.
  const tris = THREE.ShapeUtils.triangulateShape(lipIn, []);
  for (const tri of tris) {
    const [a, b, c] = tri as [number, number, number];
    const v = (k: number) => new THREE.Vector3(lipIn[k]!.x, top, lipIn[k]!.y);
    // Triangulation keeps the outline's winding; counter-clockwise in (x, z) faces down, so swap.
    s.tri(v(a), v(c), v(b), stop.top, 'world');
  }
  // Bevel: from the inset edge, rounding over to the cliff edge.
  const n = outline.length;
  const rim = outline.map((p) => new THREE.Vector3(p.x, top - 0.09, p.y));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    s.quad(new THREE.Vector3(lipIn[i]!.x, top, lipIn[i]!.y), rim[i]!, rim[j]!, new THREE.Vector3(lipIn[j]!.x, top, lipIn[j]!.y), stop.lip);
  }
  // Strata: three wavy bands. Each band's boundary wobbles along the coast so the rock reads as layered.
  const rnd = decoRandom(seed);
  const ph = rnd() * 10;
  const depth = top - 0.09 - SLAB_BOTTOM;
  const levels = [0, 0.18, 0.5, 1];
  const ring = (k: number): THREE.Vector3[] => {
    const f = levels[k]!;
    return outline.map((p, i) => {
      const wob = k === 0 || k === levels.length - 1 ? 0 : 0.06 * Math.sin(i * 0.7 + ph + k) + 0.04 * Math.sin(i * 1.9 + k * 3);
      return new THREE.Vector3(p.x, top - 0.09 - f * depth + wob, p.y);
    });
  };
  const rings = levels.map((_, k) => ring(k));
  // Flare: push each ring outward in proportion to its drop.
  rings.forEach((r, k) => {
    const pushed = offset(outline, levels[k]! * depth * FLARE);
    r.forEach((v, i) => v.set(pushed[i]!.x, v.y, pushed[i]!.y));
  });
  for (let k = 0; k < levels.length - 1; k++) {
    const color = stop.strata[Math.min(k, 2)]!;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = k === 0 ? rim[i]! : rings[k]![i]!;
      const b = k === 0 ? rim[j]! : rings[k]![j]!;
      s.quad(a, rings[k + 1]![i]!, rings[k + 1]![j]!, b, color);
    }
  }
  // Waterline: where the flared wall meets the sea.
  const waterDrop = top - 0.09 - WATER_Y;
  const atWater = offset(outline, waterDrop * FLARE);
  band(s, atWater, offset(atWater, 0.16), WATER_Y + 0.02, COLOR.foam);
  band(s, offset(atWater, 0.16), offset(atWater, 0.75), WATER_Y + 0.01, COLOR.shallow);
  return s.build();
}

/** One island per region, with its outline (props are scattered inside it). */
export interface Island {
  stop: number;
  outline: THREE.Vector2[];
  geometry: THREE.BufferGeometry;
}

/**
 * Build every region island. The beach is narrower on the right, opening onto the sea.
 * @param slots - pads
 * @returns islands in stop order
 */
export function buildIslands(slots: readonly MapSlot[]): Island[] {
  return regionSpans(slots).map(([near, far], i) => {
    const right = STOPS[i]!.region === 'beach' ? ISLAND_HALF - 0.9 : ISLAND_HALF;
    const outline = coastline(near, far, 101 + i * 17, ISLAND_HALF, right);
    return { stop: i, outline, geometry: island(outline, i, 7 + i) };
  });
}

/**
 * The hero road: a thick golden ribbon with raised orange kerbs, dark kerb sides, white centre
 * dashes, following the plateau heights and ramping over bridges.
 * @param slots - pads
 * @param curve - road curve
 * @returns geometry (vertex colors, plain uvs)
 */
export function buildRoad(slots: readonly MapSlot[], curve: THREE.Curve<THREE.Vector3>): THREE.BufferGeometry {
  const s = new Soup();
  const samples = slots.length * 30;
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  // Cross-section offsets (from the centre) and heights, outermost first.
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
    const strip = (o0: number, o1: number, l0: number, l1: number, color: string): void => {
      const a = at(u0, o0, l0);
      const b = at(u1, o0, l0);
      const c = at(u1, o1, l1);
      const d = at(u0, o1, l1);
      // Choose winding so the face points up (or outward for walls) whatever the bend.
      const nrm = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a));
      if (nrm.y >= 0 || Math.abs(o0 - o1) < 1e-4) s.quad(a, b, c, d, color);
      else s.quad(a, d, c, b, color);
    };
    strip(-half, half, ROAD_LIFT, ROAD_LIFT, COLOR.road);
    for (const sd of [-1, 1]) {
      // Kerb top, inner lip and outer wall.
      strip(sd * half, sd * (half + KERB), ROAD_LIFT + 0.045, ROAD_LIFT + 0.045, COLOR.kerb);
      strip(sd * half, sd * half, ROAD_LIFT, ROAD_LIFT + 0.045, COLOR.roadDark);
      strip(sd * (half + KERB), sd * (half + KERB), ROAD_LIFT + 0.045, -0.06, COLOR.kerbSide);
    }
    if (i % 6 < 3) strip(-0.05, 0.05, ROAD_LIFT + 0.006, ROAD_LIFT + 0.006, COLOR.dash);
  }
  // Walls may wind either way on bends; the terrain material is double-sided, which flips the
  // normal per face in the shader, so lighting stays right without fixing each quad.
  return s.build();
}
