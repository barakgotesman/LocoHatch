import { z } from 'zod';
import { POSTCARD_FRAME_IDS } from '@loco/shared';
import type { PostcardFrameId } from '@loco/shared';

/**
 * The one thing remembered about postcards: the frame the player picked last. It has its own
 * small versioned key (not the main progress blob) so this feature never forces a migration of
 * progress. No image, name or score is ever stored.
 */
const STORAGE_KEY = 'lochatch.postcard';

const PrefsV1Schema = z.object({ version: z.literal(1), frame: z.enum(POSTCARD_FRAME_IDS).nullable() });
export type PostcardPrefs = z.infer<typeof PrefsV1Schema>;

const DEFAULT_PREFS: PostcardPrefs = { version: 1, frame: null };

/**
 * Turn any saved blob into current-version prefs. Pure, so the migration path is testable; the
 * next schema version adds its step here before the current check falls through.
 * @param raw - parsed JSON from storage
 * @returns current prefs, or the defaults when the blob is corrupt or from an unknown version
 */
export function migratePostcardPrefs(raw: unknown): PostcardPrefs {
  const v1 = PrefsV1Schema.safeParse(raw);
  return v1.success ? v1.data : { ...DEFAULT_PREFS };
}

/**
 * The frame the player chose last time.
 * @returns a frame id, or null when they never chose one (frames then follow stop and stars)
 */
export function loadSavedFrame(): PostcardFrameId | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? migratePostcardPrefs(JSON.parse(raw)).frame : null;
  } catch {
    // Blocked or corrupt storage: the postcard still works, it just forgets the choice.
    return null;
  }
}

/**
 * Remember the frame the player chose.
 * @param frame - frame id
 */
export function saveFrame(frame: PostcardFrameId): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, frame } satisfies PostcardPrefs));
  } catch {
    // Nothing useful to do.
  }
}
