import * as THREE from 'three';
import { blobMat, decalGeometry } from '../../rendering/decals';

/**
 * Contact shadows of the map props: one soft decal per prop, stretched away from the sun and all
 * drawn in a single instanced call. A real shadow map would redraw every prop on the map.
 */

/** Where the map's sun stands, relative to what it lights. Shadows fall the opposite way. */
export const SUN_OFFSET: [number, number, number] = [-5, 12, 6];

/** Cool violet, so shadows stay part of the sunny palette. */
const SHADOW_COLOR = '#3E3A78';
/** Props lower than this (towels, boards) lie flat and need no shadow. */
const MIN_HEIGHT = 0.15;
/** Tall buildings would otherwise throw shadows across the whole road. */
const MAX_CAST_HEIGHT = 1.8;
/** How far above the ground the decal floats, against z-fighting. */
const LIFT = 0.018;

const size = new THREE.Vector3();

/**
 * The shadow of one prop.
 * @param model - the prop's geometry, standing at y = 0
 * @param x - world x
 * @param y - ground height
 * @param z - world z
 * @param rotY - prop rotation
 * @param scale - prop scale
 * @returns the decal matrix, or null for props too flat to cast one
 */
export function propShadow(model: THREE.BufferGeometry, x: number, y: number, z: number, rotY: number, scale: number): THREE.Matrix4 | null {
  if (!model.boundingBox) model.computeBoundingBox();
  model.boundingBox!.getSize(size);
  const height = size.y * scale;
  if (height < MIN_HEIGHT) return null;
  const cast = Math.min(height, MAX_CAST_HEIGHT) * 0.6;
  const [sx, sy, sz] = SUN_OFFSET;
  const dx = (-sx / sy) * cast;
  const dz = (-sz / sy) * cast;
  // Footprint from the model, grown so the soft rim reaches past the walls.
  const w = size.x * scale * 1.35 + Math.abs(dx);
  const d = size.z * scale * 1.35 + Math.abs(dz);
  // Buildings are boxes, so the oval turns with them (after sizing, to avoid skew).
  return new THREE.Matrix4()
    .makeTranslation(x + dx / 2, y + LIFT, z + dz / 2)
    .multiply(new THREE.Matrix4().makeRotationY(rotY))
    .multiply(new THREE.Matrix4().makeScale(w, 1, d));
}

const material = blobMat.clone();
material.color.set(SHADOW_COLOR);
material.opacity = 0.42;

/**
 * All prop shadows as one instanced mesh.
 * @param matrices - decal matrices
 * @returns the mesh
 */
export function shadowMesh(matrices: readonly THREE.Matrix4[]): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(decalGeometry, material, matrices.length);
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.raycast = () => {};
  return mesh;
}
