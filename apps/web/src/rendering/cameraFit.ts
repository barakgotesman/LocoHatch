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
  marginBottom: 1,
  /** Height above the floor that must stay in frame at the far edge (hat, hatch sign), tiles. */
  headroom: 0.9,
  /**
   * Screen pixels at the bottom kept free of the truck for the HUD corners (score, clock, Pause).
   * The camera fits the grid into the band above it, so no station sits under a HUD plate.
   */
  hudBottomPx: 140,
  /** Screen pixels at the top kept free for the order rail's slips hanging below the safe area. */
  hudTopPx: 0,
};

/** The camera pose that frames a level. */
export interface CameraPose {
  /** Camera position in world units. */
  position: [number, number, number];
  /** Point the camera looks at. */
  target: [number, number, number];
  /**
   * Pixels to shift the rendered image upwards (negative = down) so the framed truck is centred in
   * the free band between the HUD insets. Apply with `camera.setViewOffset(w, h, 0, shift, w, h)`.
   */
  viewShiftPx: number;
}

/**
 * Work out where the camera must stand to frame a grid on a screen of a given shape. Pure, so it
 * can be tested and tuned without a renderer. The distance is the larger of the width fit and the
 * depth fit, so portrait phones are limited by width and wide screens by depth.
 * @param cols - grid columns
 * @param rows - grid rows
 * @param aspect - screen width / height
 * @param screenHeightPx - screen height in pixels, used to turn the HUD insets into a fraction
 * @param fit - tunables (defaults to CAMERA_FIT)
 * @returns camera position, look-at target and the view shift that keeps the grid clear of the HUD
 */
export function fitCamera(
  cols: number,
  rows: number,
  aspect: number,
  screenHeightPx = 0,
  fit: Readonly<typeof CAMERA_FIT> = CAMERA_FIT,
): CameraPose {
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
  // The HUD covers the top and bottom of the screen, so the depth must fit in the free band only
  // (capped so a tiny window cannot make the band vanish).
  const top = screenHeightPx > 0 ? fit.hudTopPx : 0;
  const bottom = screenHeightPx > 0 ? fit.hudBottomPx : 0;
  const band = screenHeightPx > 0 ? Math.max(0.5, 1 - (top + bottom) / screenHeightPx) : 1;
  const distH = (halfD * Math.sin(elevation) + fit.headroom) / (half * band);
  const dist = Math.max(distW, distH);
  return {
    position: [cx, Math.sin(elevation) * dist, cz + Math.cos(elevation) * dist],
    target: [cx, 0, cz],
    viewShiftPx: (bottom - top) / 2,
  };
}
