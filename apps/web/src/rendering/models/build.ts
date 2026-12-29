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
const tmpCentroid = new THREE.Vector3();

/** A color, or a function picking a color per triangle from its centroid (stripes, gradients). */
export type Paint = string | ((centroid: THREE.Vector3) => string);

/** How a part moves. Sway grows with height above the prop's base; bob moves the part rigidly. */
export interface Motion {
  /** Sideways sway per unit of height. */
  sway?: number;
  /** Vertical bob amplitude. */
  bob?: number;
}

/** Builder options. */
export interface BuilderOptions {
  /**
   * Also write a per-vertex `motion` attribute (sway amplitude, bob amplitude, phase) that the
   * map's shared prop material reads in its vertex shader. Why: hundreds of swaying trees,
   * bobbing boats and fluttering flags then cost zero extra draw calls and zero per-frame CPU
   * work; one time uniform animates all of them. Off for kitchen models (no extra attribute).
   */
  motion?: boolean;
}

/** Options for scenery builders (map and home backdrop): every part carries the motion attribute. */
export const MOTION: BuilderOptions = { motion: true };

/** Occlusion baked into placed props: how high from the foot it reaches and how dark it gets. */
const AO_REACH = 0.45;
const AO_STRENGTH = 0.26;

/**
 * Matrix from a placement.
 * @param at - placement
 * @returns a shared matrix (copy it if you keep it)
 */
function placementMatrix(at: Placement): THREE.Matrix4 {
  const [px, py, pz] = at.pos ?? [0, 0, 0];
  const [rx, ry, rz] = at.rot ?? [0, 0, 0];
  const [sx, sy, sz] = at.scale ?? [1, 1, 1];
  return tmpMatrix.compose(tmpPos.set(px, py, pz), tmpQuat.setFromEuler(tmpEuler.set(rx, ry, rz)), tmpScale.set(sx, sy, sz));
}

/** Collects colored (optionally moving) primitives and merges them into one geometry. */
export class ModelBuilder {
  private parts: THREE.BufferGeometry[] = [];
  private readonly motion: boolean;

  /**
   * @param options - see {@link BuilderOptions}
   */
  constructor(options: BuilderOptions = {}) {
    this.motion = options.motion === true;
  }

  /**
   * Add a primitive. The geometry is consumed (transformed in place), so pass a fresh one.
   * @param geometry - primitive in its local space
   * @param paint - CSS color, or a per-triangle color function (evaluated after placement)
   * @param at - placement inside the model
   * @param motion - sway/bob of this part (only kept when the builder was made with `motion`)
   * @returns this builder, for chaining
   */
  add(geometry: THREE.BufferGeometry, paint: Paint, at: Placement = {}, motion: Motion = {}): this {
    // mergeGeometries needs every part to share the same attribute set and indexing.
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    }
    // Every part carries uvs so parts merge; only textured materials (halos, signs) read them.
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count * 2), 2));
    }
    g.applyMatrix4(placementMatrix(at));
    const pos = g.attributes.position!;
    const count = pos.count;
    const colors = new Float32Array(count * 3);
    const motionArr = this.motion ? new Float32Array(count * 3) : null;
    // Vertex colors are linear; THREE.Color.set already converts sRGB input to linear.
    for (let t = 0; t < count; t += 3) {
      // Only a function is a per-triangle painter. Anything else goes straight to Color.set, which
      // ignores a missing value and keeps the previous colour (some scenery indexes a palette with a
      // negative modulo; that has always drawn with the previous part's colour, so it stays safe).
      if (typeof paint !== 'function') tmpColor.set(paint);
      else {
        tmpCentroid.set(0, 0, 0);
        for (let k = 0; k < 3; k++) tmpCentroid.x += pos.getX(t + k) / 3;
        for (let k = 0; k < 3; k++) tmpCentroid.y += pos.getY(t + k) / 3;
        for (let k = 0; k < 3; k++) tmpCentroid.z += pos.getZ(t + k) / 3;
        tmpColor.set(paint(tmpCentroid));
      }
      for (let k = 0; k < 3 && t + k < count; k++) {
        const i = t + k;
        colors[i * 3] = tmpColor.r;
        colors[i * 3 + 1] = tmpColor.g;
        colors[i * 3 + 2] = tmpColor.b;
        if (motionArr) {
          // Sway is proportional to height, so trunks stay planted and crowns move.
          motionArr[i * 3] = (motion.sway ?? 0) * Math.max(0, pos.getY(i));
          motionArr[i * 3 + 1] = motion.bob ?? 0;
        }
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (motionArr) g.setAttribute('motion', new THREE.BufferAttribute(motionArr, 3));
    this.parts.push(g);
    return this;
  }

  /**
   * Add a copy of a model baked by another motion builder, placed by a matrix, with its feet
   * darkened and its motion phase set so neighbouring copies do not move in lockstep.
   * @param model - baked geometry with color and motion attributes
   * @param matrix - world placement
   * @param phase - motion phase for this copy
   * @returns this builder
   */
  place(model: THREE.BufferGeometry, matrix: THREE.Matrix4, phase = 0): this {
    const g = model.clone();
    // Darken towards the foot while y is still the prop's own height; a little violet stays.
    const local = g.attributes.position!;
    const color = g.attributes.color!;
    for (let i = 0; i < local.count; i++) {
      const k = Math.min(1, Math.max(0, 1 - local.getY(i) / AO_REACH)) * AO_STRENGTH;
      color.setXYZ(i, color.getX(i) * (1 - k), color.getY(i) * (1 - k), color.getZ(i) * (1 - k * 0.6));
    }
    g.applyMatrix4(matrix);
    const m = g.attributes.motion!;
    // Amplitudes scale with the copy, so a big tree sways a little more than a small one.
    const s = new THREE.Vector3().setFromMatrixScale(matrix).y;
    for (let i = 0; i < m.count; i++) m.setXYZ(i, m.getX(i) * s, m.getY(i) * s, phase);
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
    g.applyMatrix4(placementMatrix(at));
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

/**
 * Two-color stripes around the y axis, for awnings, umbrellas and tents.
 * @param a - first color
 * @param b - second color
 * @param count - number of stripes around
 * @param cx - stripe centre x in the part's final space
 * @param cz - stripe centre z
 * @returns a paint function
 */
export function stripes(a: string, b: string, count: number, cx = 0, cz = 0): Paint {
  return (c) => {
    const ang = Math.atan2(c.z - cz, c.x - cx) + Math.PI;
    return Math.floor((ang / (Math.PI * 2)) * count) % 2 === 0 ? a : b;
  };
}

/**
 * Straight stripes along one axis (awnings seen from the front).
 * @param a - first color
 * @param b - second color
 * @param width - stripe width in world units
 * @param axis - axis the stripes alternate along
 * @returns a paint function
 */
export function bands(a: string, b: string, width: number, axis: 'x' | 'y' | 'z' = 'x'): Paint {
  return (c) => (Math.floor(c[axis] / width + 1000) % 2 === 0 ? a : b);
}

/** A ModelBuilder that always writes the motion attribute (scenery that sways or bobs). */
export class MotionModelBuilder extends ModelBuilder {
  /** Creates a builder with the motion attribute on. */
  constructor() {
    super(MOTION);
  }
}
