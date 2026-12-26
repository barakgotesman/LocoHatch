import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

/** Camera tunables of the map (presentation only). */
export const FOV = 40;
export const ELEVATION = (56 * Math.PI) / 180;
/** Half width of the world that must fit across a portrait screen. */
const VIEW_HALF_WIDTH = 3.6;
/** The view leans toward the sea, so the shore is always on screen. */
const VIEW_CENTRE_X = -0.35;
const MIN_CAMERA_DIST = 11;
/** A pointer that travelled further than this (px) was a drag, not a tap. */
export const DRAG_TAP_PX = 8;

/** Shared mutable camera focus, so the truck and the drag handler can both steer the camera. */
export interface Focus {
  z: number;
  /** True after the player dragged; the camera stops following the truck until it drives again. */
  manual: boolean;
}

/**
 * Camera: follows the focus point, fits the road's width on any aspect, and turns vertical drags
 * into scrolling along the road (clamped to the first and last pad).
 * @param props.focus - shared focus
 * @param props.minZ - furthest point up the road
 * @param props.maxZ - start of the road
 * @param props.light - optional light that travels with the camera, so shadows stay sharp
 */
export function CameraRig({
  focus,
  minZ,
  maxZ,
  light,
}: {
  focus: React.RefObject<Focus>;
  minZ: number;
  maxZ: number;
  light?: React.RefObject<THREE.DirectionalLight | null>;
}) {
  const { camera, size, gl } = useThree();
  const dist = useMemo(() => {
    const aspect = size.width / size.height;
    return Math.max(MIN_CAMERA_DIST, VIEW_HALF_WIDTH / (Math.tan((FOV * Math.PI) / 360) * aspect));
  }, [size]);
  const shownZ = useRef(focus.current.z);

  useEffect(() => {
    const el = gl.domElement;
    let startY: number | null = null;
    let startZ = 0;
    // World units of road per screen pixel, so the ground tracks the finger.
    const perPx = (2 * dist * Math.tan((FOV * Math.PI) / 360)) / Math.sin(ELEVATION) / size.height;
    const down = (e: PointerEvent) => {
      startY = e.clientY;
      startZ = focus.current.z;
    };
    const move = (e: PointerEvent) => {
      if (startY === null) return;
      const dy = e.clientY - startY;
      if (Math.abs(dy) < DRAG_TAP_PX && !focus.current.manual) return;
      focus.current.manual = true;
      // Finger down pulls the world down, which moves the camera up the road (toward -z).
      focus.current.z = THREE.MathUtils.clamp(startZ - dy * perPx, minZ, maxZ);
    };
    const up = () => {
      startY = null;
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('pointerleave', up);
    };
  }, [gl, dist, size, focus, minZ, maxZ]);

  useFrame((_, delta) => {
    // Ease toward the focus so following the truck and releasing a drag both feel soft.
    shownZ.current += (focus.current.z - shownZ.current) * Math.min(1, delta * 8);
    const z = shownZ.current;
    camera.position.set(VIEW_CENTRE_X, Math.sin(ELEVATION) * dist, z + Math.cos(ELEVATION) * dist);
    camera.lookAt(VIEW_CENTRE_X, 0, z);
    const l = light?.current;
    if (l) {
      // The key light and its target slide along with the view, so one small shadow map covers
      // whatever is on screen.
      l.position.set(-5, 12, z + 6);
      l.target.position.set(0, 0, z);
      l.target.updateMatrixWorld();
    }
  });
  return null;
}
