/**
 * Player-chosen volume for the two audio buses. Pure maths plus two numbers of state; the audio
 * graph reads them when it is built and when a slider moves. Kept free of Web Audio so it can be
 * tested in node.
 */
import { MIX } from './mix';

/** Which bus a volume applies to. */
export type Bus = 'music' | 'sfx';

/** Slider range: whole percent. 100 is the mix the game was balanced at (MIX.music / MIX.sfx). */
export const VOLUME_MIN = 0;
export const VOLUME_MAX = 100;

const level: Record<Bus, number> = { music: VOLUME_MAX, sfx: VOLUME_MAX };
let master = VOLUME_MAX;

/**
 * Force any input into a whole percent between 0 and 100.
 * @param value - raw slider or saved value (NaN and non-numbers fall back to the maximum)
 * @returns whole percent in range
 */
export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return VOLUME_MAX;
  return Math.min(VOLUME_MAX, Math.max(VOLUME_MIN, Math.round(value)));
}

/**
 * Map a slider percent to a gain multiplier. Loudness is perceived roughly logarithmically, so a
 * squared curve makes the lower half of the slider useful instead of crammed near silence.
 * @param percent - slider value
 * @returns 0 to 1
 */
export function percentToScale(percent: number): number {
  const p = clampPercent(percent) / VOLUME_MAX;
  return p * p;
}

/**
 * The gain a bus should have right now: the balanced mix level times the player's volume.
 * @param bus - music or sfx
 * @returns gain for the bus's GainNode
 */
export function busGain(bus: Bus): number {
  return MIX[bus] * percentToScale(level[bus]);
}

/**
 * Remember a bus volume.
 * @param bus - music or sfx
 * @param percent - slider value (clamped)
 */
export function setBusVolume(bus: Bus, percent: number): void {
  level[bus] = clampPercent(percent);
}

/**
 * The remembered volume of a bus.
 * @param bus - music or sfx
 * @returns whole percent
 */
export function getBusVolume(bus: Bus): number {
  return level[bus];
}

/**
 * Remember the master volume (it scales both buses, through the audio graph's master node).
 * @param percent - slider value (clamped)
 */
export function setMasterVolume(percent: number): void {
  master = clampPercent(percent);
}

/**
 * The remembered master volume.
 * @returns whole percent
 */
export function getMasterVolume(): number {
  return master;
}

/**
 * The gain of the master node: 0 is silent, 1 (master 100) leaves the balanced mix untouched.
 * The audible level of a bus is MIX[bus] x masterGain() x scale(bus volume).
 * @returns 0 to 1
 */
export function masterGain(): number {
  return percentToScale(master);
}
