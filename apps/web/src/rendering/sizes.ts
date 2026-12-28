/**
 * Readability scales. On a phone a tile is only about 40-55 px, so the things players track
 * (chefs, what they carry, what sits on a counter) are drawn slightly larger than true to tile.
 * Pure scale factors applied to a wrapping group, so models and draw calls do not change.
 */
export const READ_SCALE = {
  /** Chef body (rig only; queue dots and the co-op ring keep their size). */
  chef: 1.14,
  /** Item carried overhead. */
  held: 1.25,
  /** Food and plates standing on a station. */
  stationItem: 1.18,
} as const;
