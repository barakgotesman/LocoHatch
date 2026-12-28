/**
 * Camera framing tunables. One place, so the fit can be tuned from phone screenshots without
 * touching the rig. Units are tiles unless noted; the truck shell is about 0.45 tiles wider than
 * the grid on each side.
 */
export const CAMERA_FIT = {
  /** Vertical field of view in degrees (also set on the Canvas). */
  vfovDeg: 35,
  /** Angle of the camera above the floor, degrees. Higher = more top-down = less depth to fit. */
  elevationDeg: 69,
  /** Extra tiles kept on each side of the grid (truck wall, bunting). */
  marginX: 0.62,
  /** Extra tiles kept in front of the hatch row (customer queue) and behind the last row. */
  marginTop: 2.7,
  marginBottom: 2.7,
  /** Height above the floor that must stay in frame at the far edge (hat, hatch sign), tiles. */
  headroom: 0.9,
};

/** The camera pose that frames a level. */
export interface CameraPose {
  /** Camera position in world units. */
  position: [number, number, number];
  /** Point the camera looks at. */
  target: [number, number, number];
}

/**
 * Work out where the camera must stand to frame a grid on a screen of a given shape. Pure, so it
 * can be tested and tuned without a renderer. The distance is the larger of the width fit and the
 * depth fit, so portrait phones are limited by width and wide screens by depth.
 * @param cols - grid columns
 * @param rows - grid rows
 * @param aspect - screen width / height
 * @param fit - tunables (defaults to CAMERA_FIT)
 * @returns camera position and look-at target
 */
export function fitCamera(cols: number, rows: number, aspect: number, fit: Readonly<typeof CAMERA_FIT> = CAMERA_FIT): CameraPose {
  const vfov = (fit.vfovDeg * Math.PI) / 180;
  const elevation = (fit.elevationDeg * Math.PI) / 180;
  const half = Math.tan(vfov / 2);
  const cx = (cols - 1) / 2;
  // Frame from `marginTop` tiles above the hatch row to `marginBottom` tiles below the last row;
  // the look-at point is the middle of that span, which keeps the customer queue in frame.
  const zNear = -fit.marginTop;
  const zFar = rows - 1 + fit.marginBottom;
  const cz = (zNear + zFar) / 2;
  const halfD = (zFar - zNear) / 2;
  const halfW = cols / 2 + fit.marginX;
  const distW = halfW / (half * aspect);
  const distH = (halfD * Math.sin(elevation) + fit.headroom) / half;
  const dist = Math.max(distW, distH);
  return {
    position: [cx, Math.sin(elevation) * dist, cz + Math.cos(elevation) * dist],
    target: [cx, 0, cz],
  };
}
