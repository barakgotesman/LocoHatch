import { describe, expect, it } from 'vitest';
import { createGame } from './init.js';
import { step } from './step.js';
import { legacyBotCommands } from './testing/legacyBot.js';
import type { GameEvent } from './types.js';

/**
 * Golden tests: levels 1-4 played end to end by the frozen M2 bot must produce exactly the same
 * events and final state as before multi-step recipes existed. The hash covers every event of
 * every tick plus the final state (which includes the RNG), so any rule or RNG-stream change
 * for the old content fails here. If a change to levels 1-4 is intended, regenerate the numbers
 * deliberately (and say why in the commit); never to make a new feature pass.
 * Regenerated when levels 1-4 went to a single serving hatch with counters on the freed tiles: scores
 * are identical, only the station set (and so the state hash) changed.
 */

/**
 * FNV-1a 32-bit hash of a string.
 * @param text - input
 * @returns unsigned 32-bit hash
 */
function fnv(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * Play a level with the frozen bot and hash the whole run.
 * @param levelId - level
 * @param seed - RNG seed
 * @returns hash of events and final state, plus the score
 */
function fingerprint(levelId: string, seed: number): { hash: number; score: number } {
  let s = createGame(levelId, seed);
  const events: GameEvent[] = [];
  while (s.phase === 'playing') {
    const r = step(s, legacyBotCommands(s));
    s = r.state;
    events.push(...r.events);
  }
  // Award tallies are additive stats, not rules: they are left out so the numbers below still pin the rules and the RNG.
  const rules: Record<string, unknown> = { ...s };
  delete rules.chefStats;
  delete rules.placedBy;
  // The plate pool is likewise additive: the frozen bot never comes near the cap, so every rule and RNG draw is unchanged.
  delete rules.plates;
  const eventsWithoutAwards = events.map((e) => {
    if (e.type !== 'levelEnd') return e;
    const rest: Record<string, unknown> = { ...e };
    delete rest.awards;
    return rest;
  });
  return { hash: fnv(JSON.stringify(eventsWithoutAwards) + JSON.stringify(rules)), score: s.score };
}

const GOLDEN: Record<string, Record<number, { hash: number; score: number }>> = {
  '1': { 1: { hash: 172344192, score: 6274 }, 7: { hash: 2496573404, score: 6278 } },
  '2': { 1: { hash: 64097096, score: 6386 }, 7: { hash: 3216694411, score: 6293 } },
  '3': { 1: { hash: 1008094656, score: 8270 }, 7: { hash: 802926156, score: 8319 } },
  '4': { 1: { hash: 905535617, score: 8693 }, 7: { hash: 2528565020, score: 8226 } },
};

describe('golden runs of levels 1-4', () => {
  for (const levelId of ['1', '2', '3', '4']) {
    for (const seed of [1, 7]) {
      it(`level ${levelId} seed ${seed} is unchanged`, () => {
        const got = fingerprint(levelId, seed);
        expect(got).toEqual(GOLDEN[levelId]?.[seed]);
      });
    }
  }
});
