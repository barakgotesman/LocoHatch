import * as THREE from 'three';

/** One helicopter's flight: height above the horizon and depth (apparent units, world z), size, speed, direction, pause between passes (s) and where in its cycle it starts (0..1). */
export interface Flight {
  y: number;
  z: number;
  size: number;
  speed: number;
  dir: 1 | -1;
  gap: number;
  start: number;
}

/** Helicopters stay this far past the screen edge before turning back (apparent units), so they never pop in view. */
export const FLIGHT_MARGIN = 2;

/**
 * Where a flight is along its route right now, or null while it rests offscreen. The route spans
 * the visible width (plus a margin), so a phone sees the same passes a wide window does.
 * @param flight - route and timing
 * @param t - elapsed seconds
 * @param camera - the scene camera
 * @param size - canvas size
 * @returns the apparent x (at truck depth), or null when out of sight
 */
export function routeX(flight: Flight, t: number, camera: THREE.Camera, size: { width: number; height: number }): number | null {
  const half = camera instanceof THREE.PerspectiveCamera ? Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (size.width / size.height) * 20 : 6;
  const travel = 2 * (half + FLIGHT_MARGIN);
  const period = travel / flight.speed + flight.gap;
  const u = ((t + flight.start * period) % period) * flight.speed;
  return u < travel ? flight.dir * (-(half + FLIGHT_MARGIN) + u) : null;
}
