import { z } from 'zod';
import { CHEF_SKIN_IDS, DEFAULT_LOOK, HAT_COLOR_IDS } from '@loco/shared';
import type { ChefLook } from '@loco/shared';
import { DEFAULT_SETTINGS, SettingsV4Schema, SettingsV5Schema, upgradeSettings, upgradeSettingsV4 } from './settingsModel';
import type { Settings } from './settingsModel';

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

/** Version 3: adds the chef skin and hat colour the player chose. Kept only to migrate from. */
const ProgressV3Schema = z.object({
  version: z.literal(3),
  levels: LevelsSchema,
  settings: SettingsSchema,
  seenIntros: z.array(z.string()),
  look: LookSchema,
});

/** Version 4: settings grow volumes, haptics, reduced motion and graphics quality (see settingsModel.ts). Kept only to migrate from. */
const ProgressV4Schema = z.object({
  version: z.literal(4),
  levels: LevelsSchema,
  settings: SettingsV4Schema,
  seenIntros: z.array(z.string()),
  look: LookSchema,
});

/** Version 5: the `sound` switch becomes a `master` volume percent. */
const ProgressSchema = z.object({
  version: z.literal(5),
  levels: LevelsSchema,
  settings: SettingsV5Schema,
  seenIntros: z.array(z.string()),
  look: LookSchema,
});

export type Progress = z.infer<typeof ProgressSchema>;

const DEFAULT_PROGRESS: Progress = { version: 5, levels: {}, settings: { ...DEFAULT_SETTINGS }, seenIntros: [], look: { ...DEFAULT_LOOK } };

/**
 * Turn any saved blob into current-version progress, migrating older versions step by step.
 * Pure (no storage access) so the migration can be tested directly.
 * @param raw - parsed JSON from storage
 * @returns current progress, or null when the blob is corrupt or from an unknown version
 */
export function migrateProgress(raw: unknown): Progress | null {
  const current = ProgressSchema.safeParse(raw);
  if (current.success) return current.data;
  const v4 = ProgressV4Schema.safeParse(raw);
  if (v4.success) return { ...v4.data, version: 5, settings: upgradeSettingsV4(v4.data.settings) };
  const v3 = ProgressV3Schema.safeParse(raw);
  if (v3.success) return { ...v3.data, version: 5, settings: upgradeSettings(v3.data.settings) };
  const v2 = ProgressV2Schema.safeParse(raw);
  if (v2.success) return { ...v2.data, version: 5, settings: upgradeSettings(v2.data.settings), look: { ...DEFAULT_LOOK } };
  const v1 = ProgressV1Schema.safeParse(raw);
  if (v1.success) {
    // A level already played was learned without a tutorial, so its intro counts as seen and
    // returning players are not interrupted. They can still rewatch it from the pause menu.
    return { ...v1.data, version: 5, settings: upgradeSettings(v1.data.settings), seenIntros: Object.keys(v1.data.levels), look: { ...DEFAULT_LOOK } };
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

/** Called after every successful save, so cloud sync can upload (see services/cloud). */
let savedListener: ((progress: Progress) => void) | null = null;

/**
 * Register the one listener told after progress is saved on this device. Used by cloud sync.
 * @param listener - called with the saved progress, or null to stop listening
 */
export function onProgressSaved(listener: ((progress: Progress) => void) | null): void {
  savedListener = listener;
}

/**
 * Write progress to storage without telling the cloud listener. Failures are swallowed for the
 * same reason as in loadProgress.
 * @param progress - the data to save
 * @returns true when it was written
 */
function writeProgress(progress: Progress): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch {
    // Nothing useful to do: the game continues without saving.
    return false;
  }
}

/**
 * Persist progress, then tell the cloud listener (if signed in) so it can sync.
 * @param progress - the data to save
 */
export function saveProgress(progress: Progress): void {
  if (writeProgress(progress)) savedListener?.(progress);
}

/**
 * Store what the cloud merge produced (level results and chef look) on this device. It does not
 * notify the listener: the caller uploads the merged result itself, and this must not loop.
 * @param merged - merged level results and look
 */
export function applyCloudProgress(merged: { levels: Progress['levels']; look: Progress['look'] }): void {
  const progress = loadProgress();
  progress.levels = merged.levels;
  progress.look = { skin: merged.look.skin, hat: merged.look.hat };
  writeProgress(progress);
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

/**
 * Merge changes into the saved settings.
 * @param patch - the fields to change
 * @returns the full settings after the change (already saved)
 */
export function saveSettings(patch: Partial<Settings>): Settings {
  const progress = loadProgress();
  progress.settings = { ...progress.settings, ...patch };
  saveProgress(progress);
  return progress.settings;
}

/**
 * Forget stars, best scores and which tutorials were seen, but keep settings and the chef look.
 */
export function resetProgress(): void {
  const progress = loadProgress();
  progress.levels = {};
  progress.seenIntros = [];
  saveProgress(progress);
}

/**
 * Show every level's intro tutorial again the next time it is played.
 */
export function resetTutorials(): void {
  const progress = loadProgress();
  progress.seenIntros = [];
  saveProgress(progress);
}
