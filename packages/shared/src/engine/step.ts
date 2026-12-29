import { AWARDS } from '../content/awards.js';
import { getLevel } from '../content/levels.js';
import { TICKS_PER_SEC } from './constants.js';
import { applyCommand, updateChef } from './commands.js';
import { updateFire } from './fire.js';
import { updateMovers } from './moverStep.js';
import { updatePower } from './power.js';
import { computeAwards, starsFor } from './results.js';
import { tally } from './serving.js';
import { updateHeat } from './stations/heat.js';
import { updateMachines } from './stations/machines.js';
import { updateTickets } from './tickets.js';
import { updateTruck } from './truck.js';
import type { Command, GameEvent, GameState, StepResult } from './types.js';
import { clone } from './util.js';

/**
 * Advance the game by exactly one tick (TICK_MS). The only function that changes game state.
 * @param state - current state; never mutated
 * @param commands - player intents received since the last tick
 * @returns the next state and the events that happened during this tick
 */
export function step(state: GameState, commands: readonly Command[]): StepResult {
  const s = clone(state);
  const events: GameEvent[] = [];
  if (s.phase === 'finished') return { state: s, events };

  const level = getLevel(s.levelId);
  for (const command of commands) applyCommand(s, level, command, events);
  for (const chef of s.chefs) updateChef(s, level, chef, events);
  updatePower(s, level, events);
  updateHeat(s, level, events);
  updateFire(s, level, events);
  updateTruck(s, level, events);
  updateMachines(s, level, events);
  updateTickets(s, level, events);
  updateMovers(s, level, events);
  tally(s, events);

  s.tick += 1;
  if (s.tick >= level.durationSec * TICKS_PER_SEC) {
    s.phase = 'finished';
    events.push({ type: 'levelEnd', score: s.score, stars: starsFor(level, s.score), awards: computeAwards(s.chefStats, AWARDS) });
  }
  return { state: s, events };
}
