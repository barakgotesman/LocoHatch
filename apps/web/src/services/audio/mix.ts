import type { SfxId } from './manifest';

/**
 * Mix levels and voice rules. Audio tunables live here, not in components.
 * Files are already level-balanced by the generator, so most gains are 1.
 */
export const MIX = {
  /** Bus for all effects. */
  sfx: 0.9,
  /** Bus for all music. Well under the effects: the effects carry the gameplay information. */
  music: 0.3,
  /** Level-end stingers, relative to the music bus (they are the moment, so a bit louder). */
  stinger: 1.6,
  /** Station ambience loops (grill sizzle, fryer bubbles), relative to the effects bus. */
  loops: 0.3,
  /** Music level while the game is paused. */
  duck: 0.35,
  /** Combo layer level per streak multiplier (index = multiplier; x1 is silent). */
  combo: [0, 0, 0.4, 0.7, 1] as const,
  /** Seconds for music crossfades (play <-> rush, track changes). */
  crossfadeSec: 0.45,
  /** Hard cap on effect voices playing at once, so busy ticks never pile up into noise. */
  maxVoices: 14,
  /** A station loop that never got its stop event is cut after this long. */
  loopSafetySec: 30,
} as const;

/** Per-sound limits. */
export interface SfxRule {
  /** Same sound may not restart sooner than this (ms). */
  minGapMs: number;
  /** At most this many copies of the sound at once; the oldest is cut for a new one. */
  maxVoices: number;
  /** Random playback-rate spread (+/-) so repeated sounds do not sound robotic. */
  jitter: number;
  /** Low-priority sounds are dropped first when the global voice cap is hit. */
  low?: boolean;
}

const DEFAULT_RULE: SfxRule = { minGapMs: 50, maxVoices: 2, jitter: 0 };

const RULES: Partial<Record<SfxId, Partial<SfxRule>>> = {
  tap: { minGapMs: 30, maxVoices: 2, jitter: 0.05, low: true },
  took: { minGapMs: 40, jitter: 0.04, low: true },
  placed: { minGapMs: 40, jitter: 0.04, low: true },
  plated: { jitter: 0.03 },
  blocked: { minGapMs: 150, maxVoices: 1, jitter: 0.03, low: true },
  rejected: { minGapMs: 250, maxVoices: 1 },
  dash: { minGapMs: 80, jitter: 0.06, low: true },
  trashed: { jitter: 0.04 },
  trashed_burnt: { jitter: 0.03 },
  sizzle_start: { minGapMs: 120, jitter: 0.05 },
  fry_start: { minGapMs: 120, jitter: 0.05 },
  chop_start: { minGapMs: 120, jitter: 0.04 },
  ticket_new: { minGapMs: 200, maxVoices: 1 },
  ticket_expired: { minGapMs: 300, maxVoices: 1 },
  coin: { minGapMs: 80, jitter: 0.04 },
  perfect: { minGapMs: 100 },
  count_tick: { minGapMs: 300, maxVoices: 1 },
};

/**
 * The effective rule for a sound.
 * @param id - sound effect id
 */
export function ruleFor(id: SfxId): SfxRule {
  return { ...DEFAULT_RULE, ...RULES[id] };
}
