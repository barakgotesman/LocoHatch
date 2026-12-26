import { LEVEL_ORDER } from '@loco/shared';
import type { Progress } from '../../storage/progress';

/**
 * Which levels are open, and where the player is on the road. Kept free of Three.js so the app
 * shell can import it without loading the 3D chunk.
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
 * Open levels: the first is always open; each next one opens once the previous has a star
 * (spec: one star is always reachable without upgrades).
 * @param progress - saved progress
 * @returns ids of open levels
 */
export function unlockedLevels(progress: Progress): Set<string> {
  const open = new Set<string>();
  const all = unlockAllRequested();
  LEVEL_ORDER.forEach((id, i) => {
    const prev = LEVEL_ORDER[i - 1];
    if (i === 0 || all || (prev !== undefined && (progress.levels[prev]?.stars ?? 0) > 0)) open.add(id);
  });
  return open;
}

/**
 * Where the truck parks: the furthest open level without a star, else the furthest open level.
 * @param progress - saved progress
 * @param open - open level ids
 * @returns a level id
 */
export function currentLevel(progress: Progress, open: Set<string>): string {
  const openInOrder = LEVEL_ORDER.filter((id) => open.has(id));
  return openInOrder.find((id) => (progress.levels[id]?.stars ?? 0) === 0) ?? openInOrder.at(-1) ?? LEVEL_ORDER[0]!;
}

/**
 * 1-based level number shown to the player, from campaign order.
 * @param levelId - level id
 * @returns the number, or 0 if unknown
 */
export function levelNumber(levelId: string): number {
  return LEVEL_ORDER.indexOf(levelId) + 1;
}

/**
 * The level a finished run opened, for the map's cloud reveal.
 * @param before - open levels before the run
 * @param after - open levels after it
 * @returns the first newly opened level in campaign order, or null
 */
export function newlyUnlocked(before: ReadonlySet<string>, after: ReadonlySet<string>): string | null {
  return LEVEL_ORDER.find((id) => after.has(id) && !before.has(id)) ?? null;
}
