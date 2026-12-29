import { currentLevel as currentFrom, levelNumber, newlyUnlocked, unlockedLevels as unlockedFrom } from '@loco/shared';
import type { Progress } from '../../storage/progress';

/**
 * Which levels are open, and where the player is on the road. The rules live in
 * `packages/shared/src/content/progression.ts`; this file only adds the dev URL switch and reads
 * saved progress. Kept free of Three.js so the app shell can import it without loading the 3D chunk.
 */

/** Dev-only URL switch that opens every level, for phone testing. */
export const UNLOCK_PARAM = 'unlock';
export const UNLOCK_ALL = 'all';

/**
 * Whether the dev-only "open everything" switch is on.
 * @returns true only in dev builds with ?unlock=all
 */
function unlockAllRequested(): boolean {
  return import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get(UNLOCK_PARAM) === UNLOCK_ALL;
}

/**
 * Open levels for the saved progress (all of them with the dev switch on).
 * @param progress - saved progress
 * @returns ids of open levels
 */
export function unlockedLevels(progress: Progress): Set<string> {
  return unlockedFrom(progress.levels, unlockAllRequested());
}

export { levelNumber, newlyUnlocked };

/**
 * Where the truck parks for the saved progress.
 * @param progress - saved progress
 * @param open - open level ids
 * @returns a level id
 */
export function currentLevel(progress: Progress, open: Set<string>): string {
  return currentFrom(progress.levels, open);
}
