/**
 * Render quality tier. Weak phones keep the same scene but pay for less: a smaller shadow map,
 * no rim light, no sparks and no bloom or tone mapping. Display only; it never changes what happens in the game.
 */

export type Quality = 'low' | 'high';

/** What the browser tells us about the device. Either field can be missing (iOS has no memory). */
export interface DeviceHints {
  cores?: number;
  memoryGb?: number;
}

/** Night scenes (warm bulbs carry the light) glow this much more than day scenes. */
export const BLOOM_NIGHT_GAIN = 1.6;

/** At or below either of these a device is treated as weak. */
const LOW_CORES = 4;
const LOW_MEMORY_GB = 3;

/** Settings per tier. weather and ambient scale particle counts and street-life counts (1 = full). */
export const QUALITY = {
  low: { shadowMapSize: 512, rimLight: false, sparks: false, weather: 0.4, ambient: 0.6, bloom: 0, lampBoost: 1 },
  // bloom is the glow strength by day; night scenes get BLOOM_NIGHT_GAIN times more. lampBoost
  // pushes bulbs above white so only they (not plates or steel) cross the bloom threshold.
  high: { shadowMapSize: 1024, rimLight: true, sparks: true, weather: 1, ambient: 1, bloom: 0.35, lampBoost: 2.4 },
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

/** The player's choice from Settings; 'auto' lets the device decide. */
let override: 'auto' | Quality = 'auto';

/**
 * Apply the Graphics quality setting. Scenes read the tier when they mount, so a change takes
 * effect from the next level or screen.
 * @param choice - auto, or a tier to force
 */
export function setQualityChoice(choice: 'auto' | Quality): void {
  override = choice;
}

/**
 * The tier to draw with: the player's choice, else what the device suggests.
 * @returns quality tier
 */
export function deviceQuality(): Quality {
  if (override !== 'auto') return override;
  if (typeof navigator === 'undefined') return 'high';
  const nav = navigator as Navigator & { deviceMemory?: number };
  return pickQuality({ cores: nav.hardwareConcurrency, memoryGb: nav.deviceMemory });
}
