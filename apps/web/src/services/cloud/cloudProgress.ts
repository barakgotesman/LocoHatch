import { CHEF_SKIN_IDS, HAT_COLOR_IDS } from '@loco/shared';
import type { ChefLook } from '@loco/shared';
import { z } from 'zod';

/** Stars and best score per level, the same shape the device stores. */
export type LevelResults = Record<string, { stars: number; best: number }>;

/** What is synced for a signed-in player: level results and the chef they picked. Settings stay on the device. */
const CloudDocSchema = z.object({
  levels: z.record(z.string(), z.object({ stars: z.number().int().min(0).max(3), best: z.number().int().min(0) })),
  look: z.object({ skin: z.enum(CHEF_SKIN_IDS), hat: z.enum(HAT_COLOR_IDS) }),
});

/** The synced document (without the server-side timestamp). */
export type CloudDoc = z.infer<typeof CloudDocSchema>;

/**
 * Validate a document read from the cloud. A bad or foreign shape is ignored rather than trusted.
 * @param raw - the stored document data
 * @returns the document, or null when it is missing or invalid
 */
export function parseCloudDoc(raw: unknown): CloudDoc | null {
  const parsed = CloudDocSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

/**
 * Merge this device's results with the cloud's. Levels never lose progress: each level keeps the
 * higher stars and the higher best score from either side. The chef look comes from the cloud when
 * it has one (the account's choice follows the player to a new phone), else from this device.
 * Pure, so it is tested directly.
 * @param local - this device's level results and look
 * @param remote - the cloud document, or null for a first sign-in
 * @returns the merged result to keep on the device and upload
 */
export function mergeCloud(local: { levels: LevelResults; look: ChefLook }, remote: CloudDoc | null): CloudDoc {
  const levels: LevelResults = { ...(remote?.levels ?? {}) };
  for (const [id, mine] of Object.entries(local.levels)) {
    const theirs = levels[id];
    levels[id] = { stars: Math.max(mine.stars, theirs?.stars ?? 0), best: Math.max(mine.best, theirs?.best ?? 0) };
  }
  return { levels, look: remote?.look ?? { skin: local.look.skin, hat: local.look.hat } };
}
