import * as THREE from 'three';
import type { ChefPose } from '@loco/shared';

/**
 * Where the postcard's camera looks and where the chefs may stand, as pure maths (three.js
 * vectors and cameras only, no renderer), so a test can prove every chef lands inside the frame.
 * Chefs are placed in SCREEN space first (evenly across the picture, each fully inside the safe
 * box) and then converted to world positions, so the result does not depend on how wide the
 * truck, the scenery or a chef's hat happens to be.
 */

/** Truck pose in the scenery's world: parked on the pavement in front of the buildings, hatch toward the camera. */
export const TRUCK_Z = -1.6;
export const TRUCK_YAW = -1.22;
/** Camera: field of view, distance and height from the truck, and where it looks (truck units). */
export const POSTCARD_CAM = { fov: 34, back: 11.5, side: 3.2, height: 3.2, lookY: 1.25, lookDown: 0 };
/** Chef rows: how far in front of the truck the front row stands, and the set-back of the second row. */
export const CHEF_ROWS = { forward: 3.0, rowBack: 0.9 };
/**
 * Safe box in normalised device coordinates (-1..1) that every chef must fit inside. The sides leave
 * room for the thickest frame border plus a margin; the top stays under the title block; the bottom
 * stays above the star pill and the stamp.
 */
export const CHEF_SAFE = { left: -0.78, right: 0.78, top: 0.42, bottom: -0.66 };
/** Chef size by party size: fewer chefs stand closer to the camera and fill more of the picture. */
export const CHEF_SCALE_BY_COUNT: readonly number[] = [1.7, 1.7, 1.45, 1.25, 1.1];
/** Smallest a chef may shrink to when the head would poke into the title block. */
const MIN_SCALE = 0.6;
/** How far left of the picture centre a lone chef stands (screen units, -1..1). */
const SOLO_OFFSET = 0.3;
/** A chef's width and height at scale 1, in world units (arms, hats and horns included). */
export interface ChefExtent {
  /** Half the widest side-to-side or front-to-back reach, a safe radius whatever the yaw. */
  halfWidth: number;
  /** Height of the tallest point (hat top, horns, antenna). */
  height: number;
}
/** Used when a chef's own geometry is not at hand. */
export const DEFAULT_CHEF_EXTENT: ChefExtent = { halfWidth: 0.55, height: 1.7 };

/** A chef's final spot in the scene. */
export interface ChefPlacement {
  x: number;
  z: number;
  /** Uniform scale applied to the chef model. */
  scale: number;
}

/**
 * The postcard camera for a truck at `cx`, with its matrices ready.
 * @param cx - world x of the truck
 * @param aspect - picture width over height
 * @returns the camera
 */
export function postcardCamera(cx: number, aspect: number): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(POSTCARD_CAM.fov, aspect, 0.5, 200);
  cam.position.set(cx + POSTCARD_CAM.side, POSTCARD_CAM.height, TRUCK_Z + POSTCARD_CAM.back);
  cam.lookAt(cx, POSTCARD_CAM.lookY, TRUCK_Z + POSTCARD_CAM.lookDown);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();
  return cam;
}

/**
 * Project a world point to normalised device coordinates.
 * @param cam - the postcard camera
 * @param x - world x
 * @param y - world y
 * @param z - world z
 * @returns x and y in -1..1 (outside that range means off the picture)
 */
export function toNdc(cam: THREE.PerspectiveCamera, x: number, y: number, z: number): { x: number; y: number } {
  const v = new THREE.Vector3(x, y, z).project(cam);
  return { x: v.x, y: v.y };
}

/**
 * World x on the ground line at depth `z` whose screen x is `ndcX` (bisection: screen x grows
 * with world x along a ground line in front of the camera).
 * @param cam - the postcard camera
 * @param z - world z of the ground line
 * @param ndcX - wanted screen x, -1..1
 * @param cx - world x of the truck, the search is centred on it
 * @returns world x
 */
function groundXForNdc(cam: THREE.PerspectiveCamera, z: number, ndcX: number, cx: number): number {
  let lo = cx - 30;
  let hi = cx + 30;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (toNdc(cam, mid, 0, z).x < ndcX) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Screen-space box of a chef standing at a spot (feet on the ground), including a hop.
 * @param cam - the postcard camera
 * @param spot - where and how big
 * @param extent - the chef's size at scale 1
 * @param hop - height the feet are off the ground
 * @returns left, right, bottom and top in normalised device coordinates
 */
export function chefScreenBox(
  cam: THREE.PerspectiveCamera,
  spot: ChefPlacement,
  extent: ChefExtent,
  hop = 0,
): { left: number; right: number; bottom: number; top: number } {
  const r = extent.halfWidth * spot.scale;
  const left = toNdc(cam, spot.x - r, hop, spot.z).x;
  const right = toNdc(cam, spot.x + r, hop, spot.z).x;
  const bottom = toNdc(cam, spot.x, hop, spot.z).y;
  const top = toNdc(cam, spot.x, hop + extent.height * spot.scale, spot.z).y;
  return { left: Math.min(left, right), right: Math.max(left, right), bottom, top };
}

/**
 * Place every chef so the whole body (hat and arms included) stays inside the safe box. Slots
 * from the poses (-0.82..0.82, shuffled per retake) keep their order, so each retake still looks
 * different; only the spacing and size are decided here.
 * @param cx - world x of the truck
 * @param aspect - picture width over height
 * @param poses - one pose per chef, in seat order
 * @param extents - each chef's size at scale 1, in seat order (missing entries use the default)
 * @returns one placement per pose
 */
export function placeChefs(cx: number, aspect: number, poses: readonly ChefPose[], extents: readonly ChefExtent[]): ChefPlacement[] {
  const cam = postcardCamera(cx, aspect);
  const n = poses.length;
  const base = CHEF_SCALE_BY_COUNT[Math.max(0, Math.min(CHEF_SCALE_BY_COUNT.length - 1, n))]!;
  const extentOf = (i: number): ChefExtent => extents[i] ?? DEFAULT_CHEF_EXTENT;
  const zOf = (p: ChefPose): number => TRUCK_Z + CHEF_ROWS.forward - p.row * CHEF_ROWS.rowBack;

  // One shared scale: shrink until the tallest chef's head clears the title block at the most distant row.
  let scale = base;
  while (scale > MIN_SCALE) {
    const fits = poses.every((p, i) => {
      const top = chefScreenBox(cam, { x: cx, z: zOf(p), scale }, extentOf(i), p.hop).top;
      return top <= CHEF_SAFE.top;
    });
    if (fits) break;
    scale -= 0.05;
  }

  // Centres run from the left safe edge to the right one, each side pulled in by that chef's own half width.
  const maxSlot = Math.max(0.0001, ...poses.map((p) => Math.abs(p.x)));
  return poses.map((p, i) => {
    const z = zOf(p);
    const half = (() => {
      const b = chefScreenBox(cam, { x: cx, z, scale }, extentOf(i));
      return (b.right - b.left) / 2;
    })();
    const reach = Math.max(0, Math.min(-CHEF_SAFE.left, CHEF_SAFE.right) - half);
    // A lone chef stands left of centre so the truck and its hatch stay readable behind them.
    let centre = n === 1 ? -Math.min(reach, SOLO_OFFSET) : (p.x / maxSlot) * reach;
    let x = groundXForNdc(cam, z, centre, cx);
    // Perspective makes a chef wider on the near side of the picture, so measure the real box and
    // nudge the centre inward until both edges are inside.
    for (let k = 0; k < 6; k++) {
      const box = chefScreenBox(cam, { x, z, scale }, extentOf(i), p.hop);
      const over = Math.max(0, box.right - CHEF_SAFE.right) - Math.max(0, CHEF_SAFE.left - box.left);
      if (Math.abs(over) < 0.001) break;
      centre -= over;
      x = groundXForNdc(cam, z, centre, cx);
    }
    return { x, z, scale };
  });
}
