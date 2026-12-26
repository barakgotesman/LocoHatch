/**
 * Advance a mulberry32 generator stored in `holder.rng` and return a float in [0, 1).
 * Mutates `holder`; callers pass a state they already cloned.
 * @param holder - object carrying the 32-bit generator state
 * @returns the next pseudo-random float
 */
export function nextFloat(holder: { rng: number }): number {
  holder.rng = (holder.rng + 0x6d2b79f5) | 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * Pick an integer in [0, n).
 * @param holder - object carrying the generator state
 * @param n - exclusive upper bound, at least 1
 * @returns the integer
 */
export function nextInt(holder: { rng: number }, n: number): number {
  return Math.floor(nextFloat(holder) * n);
}
