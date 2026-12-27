/**
 * Render quality tier. Weak phones keep the same scene but pay for less: a smaller shadow map,
 * no rim light and no sparks. Display only; it never changes what happens in the game.
 */

export type Quality = 'low' | 'high';

/** What the browser tells us about the device. Either field can be missing (iOS has no memory). */
export interface DeviceHints {
  cores?: number;
  memoryGb?: number;
}

/** At or below either of these a device is treated as weak. */
const LOW_CORES = 4;
const LOW_MEMORY_GB = 3;

/** Settings per tier. weather and ambient scale particle counts and street-life counts (1 = full). */
export const QUALITY = {
  low: { shadowMapSize: 512, rimLight: false, sparks: false, weather: 0.4, ambient: 0.6 },
  high: { shadowMapSize: 1024, rimLight: true, sparks: true, weather: 1, ambient: 1 },
} as const;

/**
 * Pick a tier from device hints. Unknown values count as capable, because Safari reports no
 * memory and recent iPhones would otherwise be downgraded.
 * @param hints - core count and memory, if known
 * @returns the tier to draw with
 */
export function pickQuality(hints: DeviceHints): Quality {
  const weakCpu = hints.cores !== undefined && hints.cores <= LOW_CORES;
  const weakMemory = hints.memoryGb !== undefined && hints.memoryGb <= LOW_MEMORY_GB;
  return weakCpu || weakMemory ? 'low' : 'high';
}

/**
 * The tier of this device.
 * @returns quality tier
 */
export function deviceQuality(): Quality {
  if (typeof navigator === 'undefined') return 'high';
  const nav = navigator as Navigator & { deviceMemory?: number };
  return pickQuality({ cores: nav.hardwareConcurrency, memoryGb: nav.deviceMemory });
}
