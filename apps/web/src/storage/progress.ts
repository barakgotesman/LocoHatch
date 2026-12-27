import { z } from 'zod';
import { CHEF_SKIN_IDS, DEFAULT_LOOK, HAT_COLOR_IDS } from '@loco/shared';
import type { ChefLook } from '@loco/shared';

const STORAGE_KEY = 'lochatch.progress';

const LevelsSchema = z.record(z.string(), z.object({ stars: z.number().int().min(0).max(3), best: z.number().int().min(0) }));
const SettingsSchema = z.object({ sound: z.boolean() });

/** Version 1 (M1-M3): stars, best scores and the sound toggle. Kept only to migrate from. */
const ProgressV1Schema = z.object({
  version: z.literal(1),
  levels: LevelsSchema,
  settings: SettingsSchema,
});

/** Version 2 (M4): adds the ids of levels whose intro tutorial the player has already seen. Kept only to migrate from. */
const ProgressV2Schema = z.object({
  version: z.literal(2),
  levels: LevelsSchema,
  settings: SettingsSchema,
  seenIntros: z.array(z.string()),
});

const LookSchema = z.object({ skin: z.enum(CHEF_SKIN_IDS), hat: z.enum(HAT_COLOR_IDS) });

/** Version 3: adds the chef skin and hat colour the player chose (cosmetic, defaults to the classic chef). */
const ProgressSchema = z.object({
  version: z.literal(3),
  levels: LevelsSchema,
  settings: SettingsSchema,
  seenIntros: z.array(z.string()),
  look: LookSchema,
});

export type Progress = z.infer<typeof ProgressSchema>;

const DEFAULT_PROGRESS: Progress = { version: 3, levels: {}, settings: { sound: true }, seenIntros: [], look: { ...DEFAULT_LOOK } };

/**
 * Turn any saved blob into current-version progress, migrating older versions step by step.
 * Pure (no storage access) so the migration can be tested directly.
 * @param raw - parsed JSON from storage
 * @returns current progress, or null when the blob is corrupt or from an unknown version
 */
export function migrateProgress(raw: unknown): Progress | null {
  const current = ProgressSchema.safeParse(raw);
  if (current.success) return current.data;
  const v2 = ProgressV2Schema.safeParse(raw);
  if (v2.success) return { ...v2.data, version: 3, look: { ...DEFAULT_LOOK } };
  const v1 = ProgressV1Schema.safeParse(raw);
  if (v1.success) {
    // A level already played was learned without a tutorial, so its intro counts as seen and
    // returning players are not interrupted. They can still rewatch it from the pause menu.
    return { ...v1.data, version: 3, seenIntros: Object.keys(v1.data.levels), look: { ...DEFAULT_LOOK } };
  }
  return null;
}

/**
 * Read saved progress. Anything missing, corrupt or from an unknown version falls back to
 * defaults, because losing a save is better than crashing on a bad one. Older versions are
 * migrated, and the migrated shape is written back so the next load is direct.
 * @returns validated progress
 */
export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_PROGRESS);
    const parsed: unknown = JSON.parse(raw);
    const progress = migrateProgress(parsed);
    if (!progress) return structuredClone(DEFAULT_PROGRESS);
    if (progress.version !== (parsed as { version?: unknown }).version) saveProgress(progress);
    return progress;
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

/**
 * Whether the player has already seen a level's intro tutorial.
 * @param levelId - level id
 * @returns true once markIntroSeen ran for it
 */
export function hasSeenIntro(levelId: string): boolean {
  return loadProgress().seenIntros.includes(levelId);
}

/**
 * Remember that a level's intro was shown, so it is not forced on the next attempt.
 * @param levelId - level id
 */
export function markIntroSeen(levelId: string): void {
  const progress = loadProgress();
  if (progress.seenIntros.includes(levelId)) return;
  progress.seenIntros.push(levelId);
  saveProgress(progress);
}

/**
 * The chef look saved on this device (classic chef unless the player picked another).
 * @returns skin and hat colour
 */
export function loadLook(): ChefLook {
  return { ...loadProgress().look };
}

/**
 * Save the chef skin and hat colour.
 * @param look - the player's choice
 */
export function saveLook(look: ChefLook): void {
  const progress = loadProgress();
  progress.look = { skin: look.skin, hat: look.hat };
  saveProgress(progress);
}
