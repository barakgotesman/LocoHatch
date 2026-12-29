import type { LevelDef } from './types.js';
import { LEVEL_1 } from './campaign/level01.js';
import { LEVEL_2 } from './campaign/level02.js';
import { LEVEL_3 } from './campaign/level03.js';
import { LEVEL_4 } from './campaign/level04.js';
import { LEVEL_5 } from './campaign/level05.js';
import { LEVEL_6 } from './campaign/level06.js';
import { LEVEL_7 } from './campaign/level07.js';
import { LEVEL_8 } from './campaign/level08.js';
import { LEVEL_9 } from './campaign/level09.js';
import { LEVEL_10 } from './campaign/level10.js';
import { LEVEL_11 } from './campaign/level11.js';
import { LEVEL_12 } from './campaign/level12.js';
import { LEVEL_13 } from './campaign/level13.js';
import { LEVEL_14 } from './campaign/level14.js';
import { LEVEL_15 } from './campaign/level15.js';
import { LEVEL_16 } from './campaign/level16.js';
import { LEVEL_17 } from './campaign/level17.js';
import { LEVEL_18 } from './campaign/level18.js';
import { LEVEL_19 } from './campaign/level19.js';
import { LEVEL_20 } from './campaign/level20.js';

/** Levels 1-6 stay importable from here: the golden and combo tests use them directly. */
export { LEVEL_1, LEVEL_2, LEVEL_3, LEVEL_4, LEVEL_5, LEVEL_6 };

/** Campaign order. The home screen and "continue" walk this list. */
export const LEVEL_LIST: readonly LevelDef[] = [
  LEVEL_1,
  LEVEL_2,
  LEVEL_3,
  LEVEL_4,
  LEVEL_5,
  LEVEL_6,
  LEVEL_7,
  LEVEL_8,
  LEVEL_9,
  LEVEL_10,
  LEVEL_11,
  LEVEL_12,
  LEVEL_13,
  LEVEL_14,
  LEVEL_15,
  LEVEL_16,
  LEVEL_17,
  LEVEL_18,
  LEVEL_19,
  LEVEL_20,
];

export const LEVELS: Record<string, LevelDef> = Object.fromEntries(LEVEL_LIST.map((l) => [l.id, l]));

/** Level ids in campaign order. */
export const LEVEL_ORDER: readonly string[] = LEVEL_LIST.map((l) => l.id);

/**
 * Look up a level.
 * @param id - level id
 * @returns the definition
 * @throws if the id is unknown
 */
export function getLevel(id: string): LevelDef {
  const def = LEVELS[id];
  if (!def) throw new Error(`Unknown level: ${id}`);
  return def;
}
