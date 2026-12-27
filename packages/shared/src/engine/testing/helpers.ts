import { LEVELS, getLevel } from '../../content/levels.js';
import type { LevelDef } from '../../content/types.js';
import { TICKS_PER_SEC } from '../constants.js';
import { step } from '../step.js';
import type { Command, GameEvent, GameState } from '../types.js';

/**
 * Test-only helpers shared by the engine test files. Not exported from the package.
 */

/**
 * Run n idle ticks, collecting events.
 * @param state - start state
 * @param n - ticks to run
 * @returns final state and every event
 */
export function idle(state: GameState, n: number): { state: GameState; events: GameEvent[] } {
  let s = state;
  const events: GameEvent[] = [];
  for (let i = 0; i < n; i++) {
    const r = step(s, []);
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
}

/**
 * Send taps on stations in order and run until chef 0 has finished all of them.
 * @param state - start state
 * @param stationIds - stations to tap, in order
 * @returns final state and every event
 */
export function doTaps(state: GameState, stationIds: string[]): { state: GameState; events: GameEvent[] } {
  let s = state;
  const events: GameEvent[] = [];
  const cmds: Command[] = stationIds.map((stationId) => ({ type: 'tapStation', chef: 0, stationId }));
  let first = true;
  for (let i = 0; i < 2000; i++) {
    const r = step(s, first ? cmds : []);
    first = false;
    s = r.state;
    events.push(...r.events);
    const chef = s.chefs[0]!;
    if (chef.queue.length === 0 && chef.path.length === 0) break;
  }
  return { state: s, events };
}

/**
 * Put an order on the rail without waiting for the spawner, and stop further spawns.
 * @param state - start state
 * @param recipeId - what the customer wants
 * @returns a copy with the ticket added
 */
export function withTicket(state: GameState, recipeId = 'burger'): GameState {
  const s = JSON.parse(JSON.stringify(state)) as GameState;
  const patienceTicks = getLevel(s.levelId).patienceSec * TICKS_PER_SEC;
  s.tickets.push({ id: s.nextTicketId++, recipeId, patienceTicks, remainingTicks: patienceTicks });
  s.nextSpawnTick = 1e9;
  return s;
}

/**
 * Make a hand-built level available to `getLevel` for one test file. Test levels use ids that
 * are not in LEVEL_LIST, so they never join the campaign or the balance suite.
 * @param def - the level
 * @returns the same level, for chaining
 */
export function registerTestLevel(def: LevelDef): LevelDef {
  LEVELS[def.id] = def;
  return def;
}
