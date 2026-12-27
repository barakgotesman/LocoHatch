import { LevelEndEventSchema } from '@loco/shared';
import type { AwardResult } from '@loco/shared';

/**
 * Read the awards off a level-end event. In co-op the event came over the wire, so it is checked
 * with the shared schema first; anything malformed simply shows no awards, never an error.
 * @param event - the `levelEnd` event
 * @returns the awards the engine decided, or an empty list
 */
export function parseAwards(event: unknown): AwardResult[] {
  const parsed = LevelEndEventSchema.safeParse(event);
  return parsed.success ? (parsed.data.awards ?? []) : [];
}
