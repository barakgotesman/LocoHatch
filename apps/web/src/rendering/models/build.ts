import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Procedural model kit. A model is a list of primitives, each with its own color and transform,
 * merged into ONE BufferGeometry with per-vertex colors. Why: a station built from 15 boxes would
 * otherwise cost 15 draw calls (30 with shadows); merged it costs one, which is what keeps the
 * whole truck under the 100 draw call budget on phones.
 */

/** Bevels at or below this radius are skipped (plain box). */
const SHARP_RADIUS = 0.015;
/** Parts thinner than this on any axis are drawn as plain boxes. */
const SHARP_MIN_SIZE = 0.06;

/** Where and how a primitive sits inside its model. Angles in radians. */
export interface Placement {
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

const tmpMatrix = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();
const tmpColor = new THREE.Color();

/** Collects colored primitives and merges them into one geometry. */
export class ModelBuilder {
  private parts: THREE.BufferGeometry[] = [];

  /**
   * Add a primitive. The geometry is consumed (transformed in place), so pass a fresh one.
   * @param geometry - primitive in its local space
   * @param color - CSS color, baked into the vertex colors
   * @param at - placement inside the model
   * @returns this builder, for chaining
   */
  add(geometry: THREE.BufferGeometry, color: string, at: Placement = {}): this {
    // mergeGeometries needs every part to share the same attribute set and indexing.
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    }
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count * 2), 2));
    }
    tmpColor.set(color);
    // Vertex colors are linear; THREE.Color.set already converts sRGB input to linear.
    const count = g.attributes.position!.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const [px, py, pz] = at.pos ?? [0, 0, 0];
    const [rx, ry, rz] = at.rot ?? [0, 0, 0];
    const [sx, sy, sz] = at.scale ?? [1, 1, 1];
    tmpMatrix.compose(tmpPos.set(px, py, pz), tmpQuat.setFromEuler(tmpEuler.set(rx, ry, rz)), tmpScale.set(sx, sy, sz));
    g.applyMatrix4(tmpMatrix);
    this.parts.push(g);
    return this;
  }

  /**
   * Add a copy of a geometry that already carries vertex colors (e.g. a cached food model),
   * keeping its colors. The source is cloned, never modified.
   * @param geometry - colored geometry
   * @param at - placement inside the model
   * @returns this builder, for chaining
   */
  addBaked(geometry: THREE.BufferGeometry, at: Placement = {}): this {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    const [px, py, pz] = at.pos ?? [0, 0, 0];
    const [rx, ry, rz] = at.rot ?? [0, 0, 0];
    const [sx, sy, sz] = at.scale ?? [1, 1, 1];
    tmpMatrix.compose(tmpPos.set(px, py, pz), tmpQuat.setFromEuler(tmpEuler.set(rx, ry, rz)), tmpScale.set(sx, sy, sz));
    g.applyMatrix4(tmpMatrix);
    this.parts.push(g);
    return this;
  }

  /** True when nothing was added. */
  get empty(): boolean {
    return this.parts.length === 0;
  }

  /**
   * Merge everything added so far.
   * @returns one geometry with position, normal, uv and color attributes
   */
  build(): THREE.BufferGeometry {
    if (this.parts.length === 0) return new THREE.BufferGeometry();
    const merged = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    if (!merged) throw new Error('ModelBuilder: parts could not be merged');
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    return merged;
  }
}

/**
 * Beveled box. Every edge in the diorama is rounded, so nothing reads razor sharp.
 * @param w - width (x)
 * @param h - height (y)
 * @param d - depth (z)
 * @param r - bevel radius, clamped so it never exceeds half the smallest side
 * @returns geometry centred on the origin
 */
export function rbox(w: number, h: number, d: number, r = 0.04): THREE.BufferGeometry {
  const radius = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  // Small parts (grate bars, slats, trims) read the same with sharp edges at phone size, and a
  // plain box is 12 triangles instead of 108; triangles are the main cost in software GL.
  if (radius <= SHARP_RADIUS || Math.min(w, h, d) < SHARP_MIN_SIZE) return new THREE.BoxGeometry(w, h, d);
  return new RoundedBoxGeometry(w, h, d, 1, radius);
}

/**
 * Cylinder (or cone frustum) standing on the y axis.
 * @param rTop - top radius
 * @param rBottom - bottom radius
 * @param h - height
 * @param seg - radial segments; low counts give a chunky faceted look and fewer triangles
 * @returns geometry centred on the origin
 */
export function cyl(rTop: number, rBottom: number, h: number, seg = 16): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(rTop, rBottom, h, seg);
}

/**
 * Sphere.
 * @param r - radius
 * @param w - width segments
 * @param h - height segments
 * @returns geometry centred on the origin
 */
export function sphere(r: number, w = 12, h = 10): THREE.BufferGeometry {
  return new THREE.SphereGeometry(r, w, h);
}

/**
 * Upper half of a sphere (a dome), flat side down at y = 0.
 * @param r - radius
 * @param seg - segments
 * @returns geometry with its flat base on the origin
 */
export function dome(r: number, seg = 16): THREE.BufferGeometry {
  return new THREE.SphereGeometry(r, seg, Math.max(4, seg / 2), 0, Math.PI * 2, 0, Math.PI / 2);
}

/**
 * Torus lying flat in the xz plane.
 * @param r - ring radius
 * @param tube - tube radius
 * @param seg - radial segments around the ring
 * @returns geometry centred on the origin
 */
export function ring(r: number, tube: number, seg = 20): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, tube, 6, seg);
  g.rotateX(Math.PI / 2);
  return g;
}

/**
 * Lathe (a turned shape like a plate or a bowl) from a 2D profile.
 * @param profile - [radius, height] points from the centre outwards
 * @param seg - segments around
 * @returns geometry around the y axis
 */
export function lathe(profile: [number, number][], seg = 20): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), seg);
}

/**
 * Deterministic pseudo-random sequence for decoration (sesame seeds, leaf jitter). Rendering may
 * not use the game RNG, and Math.random would make every remount look different.
 * @param seed - any integer
 * @returns a function returning numbers in [0, 1)
 */
export function decoRandom(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

/** How `shade` darkens a model. */
export interface Shade {
  /** Height the model stands on. */
  floor: number;
  /** Height above the floor where the darkening has faded out. */
  reach: number;
  /** 0..1 darkening at floor level. */
  strength: number;
  /** Color the dark parts lean to, so occlusion reads as tinted shadow rather than dirt. */
  tint: string;
}

/**
 * Fake ambient occlusion in the vertex colors: surfaces darken towards the ground and on faces
 * that look down. Costs nothing at render time.
 * @param g - geometry with position, normal and color attributes, changed in place
 * @param shading - how strong and how tall the effect is
 * @returns the same geometry
 */
export function shade(g: THREE.BufferGeometry, { floor, reach, strength, tint }: Shade): THREE.BufferGeometry {
  const pos = g.attributes.position;
  const nrm = g.attributes.normal;
  const col = g.attributes.color;
  if (!pos || !nrm || !col) return g;
  tmpColor.set(tint);
  for (let i = 0; i < pos.count; i++) {
    const low = Math.min(1, Math.max(0, 1 - (pos.getY(i) - floor) / reach));
    const under = Math.max(0, -nrm.getY(i));
    const k = Math.min(1, low * strength + under * 0.3);
    col.setXYZ(i, col.getX(i) * (1 - k + k * tmpColor.r), col.getY(i) * (1 - k + k * tmpColor.g), col.getZ(i) * (1 - k + k * tmpColor.b));
  }
  col.needsUpdate = true;
  return g;
}

/**
 * Flat two-sided triangle in the xy plane (bunting flags, pennants), pointing down.
 * @param w - width of the top edge
 * @param h - height from the top edge to the tip
 * @returns geometry with a front (+z) and a reversed back (-z) face, top edge on y = 0
 */
export function flag(w: number, h: number): THREE.BufferGeometry {
  const hw = w / 2;
  const pos = [-hw, 0, 0, hw, 0, 0, 0, -h, 0, hw, 0, 0, -hw, 0, 0, 0, -h, 0];
  const nrm = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3));
  return g;
}

/**
 * Cylinder lying along the z axis (jar on its side, pan handle, hose).
 * @param r - radius
 * @param len - length along z
 * @param seg - radial segments
 * @returns geometry centred on the origin
 */
export function cylZ(r: number, len: number, seg = 8): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  g.rotateX(Math.PI / 2);
  return g;
}

/**
 * Push vertices of a geometry outwards/inwards by a smooth noise so round shapes look hand-made
 * (lettuce ruffles, burnt patty edges). Works on non-indexed or indexed geometry.
 * @param g - geometry to deform in place
 * @param amount - maximum radial displacement
 * @param freq - number of bumps around the circumference
 * @param seed - phase offset
 * @returns the same geometry
 */
export function wobble(g: THREE.BufferGeometry, amount: number, freq: number, seed = 0): THREE.BufferGeometry {
  const pos = g.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 1e-4) continue;
    const a = Math.atan2(z, x);
    const k = 1 + (amount * (Math.sin(a * freq + seed) + 0.5 * Math.sin(a * freq * 2.3 + seed * 1.7))) / Math.max(r, 0.05);
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}
