import { z } from 'zod';

const STORAGE_KEY = 'lochatch.progress';

const ProgressSchema = z.object({
  version: z.literal(1),
  levels: z.record(z.string(), z.object({ stars: z.number().int().min(0).max(3), best: z.number().int().min(0) })),
  settings: z.object({ sound: z.boolean() }),
});

export type Progress = z.infer<typeof ProgressSchema>;

const DEFAULT_PROGRESS: Progress = { version: 1, levels: {}, settings: { sound: true } };

/**
 * Read saved progress. Anything missing, corrupt or from an unknown version falls back to
 * defaults, because losing a save is better than crashing on a bad one.
 * @returns validated progress
 */
export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_PROGRESS);
    const parsed = ProgressSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : structuredClone(DEFAULT_PROGRESS);
  } catch {
    // Storage can be blocked (private mode) or throw; the game must still run.
    return structuredClone(DEFAULT_PROGRESS);
  }
}

/**
 * Persist progress. Failures are swallowed for the same reason as in loadProgress.
 * @param progress - the data to save
 */
export function saveProgress(progress: Progress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Nothing useful to do: the game continues without saving.
  }
}

/**
 * Record a finished level, keeping the best result.
 * @param levelId - level played
 * @param score - final score
 * @param stars - stars earned
 * @returns the updated progress (already saved)
 */
export function recordResult(levelId: string, score: number, stars: number): Progress {
  const progress = loadProgress();
  const old = progress.levels[levelId];
  progress.levels[levelId] = { stars: Math.max(old?.stars ?? 0, stars), best: Math.max(old?.best ?? 0, score) };
  saveProgress(progress);
  return progress;
}

/**
 * Save the sound toggle.
 * @param sound - whether sound is on
 */
export function saveSoundSetting(sound: boolean): void {
  const progress = loadProgress();
  progress.settings.sound = sound;
  saveProgress(progress);
}
