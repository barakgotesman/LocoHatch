import { LEVEL_ORDER } from './levels.js';

/** The part of a saved result the progression rules read. */
export type StarResults = Readonly<Record<string, { stars: number } | undefined>>;

/**
 * Whether a level has at least one star. The single definition of "cleared", so the map, the
 * unlock rule and the postcard cannot drift apart.
 * @param results - saved results by level id
 * @param levelId - level id
 * @returns true when the player earned a star there
 */
export function hasStar(results: StarResults, levelId: string): boolean {
  return (results[levelId]?.stars ?? 0) > 0;
}

/**
 * Open levels: the first is always open; each next one opens once the previous has a star
 * (spec: one star is always reachable without upgrades).
 * @param results - saved results by level id
 * @param openAll - open everything (a dev switch the caller decides on)
 * @returns ids of open levels
 */
export function unlockedLevels(results: StarResults, openAll = false): Set<string> {
  const open = new Set<string>();
  LEVEL_ORDER.forEach((id, i) => {
    const prev = LEVEL_ORDER[i - 1];
    if (i === 0 || openAll || (prev !== undefined && hasStar(results, prev))) open.add(id);
  });
  return open;
}

/**
 * Where the truck parks: the furthest open level without a star, else the furthest open level.
 * @param results - saved results by level id
 * @param open - open level ids
 * @returns a level id
 */
export function currentLevel(results: StarResults, open: ReadonlySet<string>): string {
  const openInOrder = LEVEL_ORDER.filter((id) => open.has(id));
  return openInOrder.find((id) => !hasStar(results, id)) ?? openInOrder.at(-1) ?? LEVEL_ORDER[0]!;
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
