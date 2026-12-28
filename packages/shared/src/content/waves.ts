import { TICKS_PER_SEC } from '../engine/constants.js';
import type { LevelDef } from './types.js';

/** Sentinel arrival tick once every wave is done. Finite on purpose: game state is serialised as JSON, which turns Infinity into null. */
export const NO_MORE_WAVES = Number.MAX_SAFE_INTEGER;

/** Seconds of warning the player gets before a wave's first customer arrives (cue: tone + pulse). */
export const WAVE_WARNING_SEC = 3;

/**
 * Every tick at which a wave customer arrives, sorted and without repeats.
 * @param level - level definition
 * @returns arrival ticks; empty for a level without waves
 */
export function waveArrivalTicks(level: LevelDef): number[] {
  const ticks = new Set<number>();
  for (const w of level.waves ?? []) {
    for (let i = 0; i < w.count; i++) ticks.add(Math.round((w.startSec + i * w.intervalSec) * TICKS_PER_SEC));
  }
  return [...ticks].sort((a, b) => a - b);
}

/**
 * The first wave arrival strictly after a tick.
 * @param level - level definition
 * @param tick - current tick
 * @returns the arrival tick, or NO_MORE_WAVES when none is left
 */
export function nextWaveArrival(level: LevelDef, tick: number): number {
  return waveArrivalTicks(level).find((t) => t > tick) ?? NO_MORE_WAVES;
}

/**
 * The index of the wave whose warning starts at this tick, if any.
 * @param level - level definition
 * @param tick - current tick
 * @returns the wave index, or -1
 */
export function waveWarningAt(level: LevelDef, tick: number): number {
  const waves = level.waves ?? [];
  return waves.findIndex((w) => Math.round(w.startSec * TICKS_PER_SEC) - WAVE_WARNING_SEC * TICKS_PER_SEC === tick);
}
