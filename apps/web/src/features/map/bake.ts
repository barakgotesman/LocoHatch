import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Placement } from '../../rendering/models/build';

/**
 * Map geometry baker. Like the kitchen's ModelBuilder (one merged geometry with vertex colors),
 * plus a per-vertex `motion` attribute (sway amplitude, bob amplitude, phase) that the map's
 * shared prop material reads in its vertex shader. Why: hundreds of swaying trees, bobbing boats
 * and fluttering flags then cost zero extra draw calls and zero per-frame CPU work; one time
 * uniform animates all of them.
 */

/** A color, or a function picking a color per triangle from its centroid (stripes, gradients). */
export type Paint = string | ((centroid: THREE.Vector3) => string);

/** How a part moves. Sway grows with height above the prop's base; bob moves the part rigidly. */
export interface Motion {
  /** Sideways sway per unit of height. */
  sway?: number;
  /** Vertical bob amplitude. */
  bob?: number;
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpP = new THREE.Vector3();
const tmpS = new THREE.Vector3();
const tmpC = new THREE.Color();
const centroid = new THREE.Vector3();

/** Occlusion baked into placed props: how high from the foot it reaches and how dark it gets. */
const AO_REACH = 0.45;
const AO_STRENGTH = 0.26;

/**
 * Matrix from a placement.
 * @param at - placement
 * @returns a shared matrix (copy it if you keep it)
 */
export function placementMatrix(at: Placement = {}): THREE.Matrix4 {
  const [px, py, pz] = at.pos ?? [0, 0, 0];
  const [rx, ry, rz] = at.rot ?? [0, 0, 0];
  const [sx, sy, sz] = at.scale ?? [1, 1, 1];
  return tmpM.compose(tmpP.set(px, py, pz), tmpQ.setFromEuler(tmpE.set(rx, ry, rz)), tmpS.set(sx, sy, sz));
}

/** Collects colored, optionally moving parts and merges them into one geometry. */
export class Baker {
  private parts: THREE.BufferGeometry[] = [];

  /**
   * Add a primitive (consumed: transformed in place).
   * @param geometry - fresh primitive in local space
   * @param paint - flat color or per-triangle color function (evaluated after placement)
   * @param at - placement inside the model
   * @param motion - sway/bob of this part
   * @returns this baker
   */
  add(geometry: THREE.BufferGeometry, paint: Paint, at: Placement = {}, motion: Motion = {}): this {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    // Every part carries uvs so parts merge; only textured materials (halos, signs) read them.
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position!.count * 2), 2));
    g.applyMatrix4(placementMatrix(at));
    const pos = g.attributes.position!;
    const count = pos.count;
    const colors = new Float32Array(count * 3);
    const motionArr = new Float32Array(count * 3);
    for (let t = 0; t < count; t += 3) {
      if (typeof paint === 'string') tmpC.set(paint);
      else {
        centroid.set(0, 0, 0);
        for (let k = 0; k < 3; k++) centroid.x += pos.getX(t + k) / 3;
        for (let k = 0; k < 3; k++) centroid.y += pos.getY(t + k) / 3;
        for (let k = 0; k < 3; k++) centroid.z += pos.getZ(t + k) / 3;
        tmpC.set(paint(centroid));
      }
      for (let k = 0; k < 3 && t + k < count; k++) {
        const i = t + k;
        colors.set([tmpC.r, tmpC.g, tmpC.b], i * 3);
        // Sway is proportional to height, so trunks stay planted and crowns move.
        motionArr[i * 3] = (motion.sway ?? 0) * Math.max(0, pos.getY(i));
        motionArr[i * 3 + 1] = motion.bob ?? 0;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('motion', new THREE.BufferAttribute(motionArr, 3));
    this.parts.push(g);
    return this;
  }

  /**
   * Add a copy of a baked model (from another Baker), placed by a matrix. Its motion phase is
   * set here so neighbouring copies do not move in lockstep.
   * @param model - baked geometry with color and motion attributes
   * @param matrix - world placement
   * @param phase - motion phase for this copy
   * @returns this baker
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

  /** True when nothing was added. */
  get empty(): boolean {
    return this.parts.length === 0;
  }

  /**
   * Merge everything added so far.
   * @returns one geometry with position, normal, uv, color and motion
   */
  build(): THREE.BufferGeometry {
    if (this.parts.length === 0) return new THREE.BufferGeometry();
    const merged = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    if (!merged) throw new Error('Baker: parts could not be merged');
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    return merged;
  }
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
