import { getLevel } from '../content/levels.js';
import { isMachineKind } from '../content/machines.js';
import { TICKS_PER_SEC } from './constants.js';
import type { GameState, StationState } from './types.js';

/**
 * Create the starting state of a level.
 * @param levelId - which level to play
 * @param seed - RNG seed; the same seed always produces the same order list
 * @param players - number of chefs, limited by the level's spawn points
 * @returns a fresh state at tick 0
 */
export function createGame(levelId: string, seed: number, players = 1): GameState {
  const level = getLevel(levelId);
  const stations: Record<string, StationState> = {};
  for (const def of level.stations) {
    // Only machines carry `inputs`, so states of levels without machines are unchanged.
    stations[def.id] = isMachineKind(def.kind) ? { thing: null, progressTicks: 0, inputs: [] } : { thing: null, progressTicks: 0 };
  }

  return {
    levelId,
    tick: 0,
    phase: 'playing',
    rng: seed | 0,
    chefs: level.chefSpawns.slice(0, players).map((p, id) => ({
      id,
      pos: { x: p.x, y: p.y },
      path: [],
      queue: [],
      held: null,
      dashing: false,
      dashCooldownTicks: 0,
    })),
    stations,
    tickets: [],
    nextTicketId: 1,
    nextSpawnTick: Math.round(level.firstTicketSec * TICKS_PER_SEC),
    score: 0,
    streak: 0,
    stats: { served: 0, expired: 0, trashed: 0, bestStreak: 0, ...(level.regulars ? { regularsServed: 0, vipsServed: 0 } : {}) },
    chefStats: level.chefSpawns.slice(0, players).map(() => ({ chops: 0, plated: 0, served: 0, perfect: 0, passed: 0, burntTrashed: 0 })),
    placedBy: {},
    // Only levels with a regulars block carry the extra state, so every other level is unchanged.
    ...(level.regulars ? { customers: { loyalty: {}, vipsArrived: 0 } } : {}),
  };
}
