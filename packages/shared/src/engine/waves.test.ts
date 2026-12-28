import { describe, expect, it } from 'vitest';
import { LEVEL_1, LEVEL_6 } from '../content/levels.js';
import type { LevelDef } from '../content/types.js';
import { NO_MORE_WAVES, WAVE_WARNING_SEC, nextWaveArrival, waveArrivalTicks } from '../content/waves.js';
import { TICKS_PER_SEC } from './constants.js';
import { createGame } from './init.js';
import { step } from './step.js';
import { registerTestLevel } from './testing/helpers.js';
import type { GameEvent, GameState } from './types.js';

/** A tiny wave level: a calm gap, a burst of 3, another gap, a burst of 2. Patience is long so nobody leaves. */
const WAVY: LevelDef = registerTestLevel({
  ...LEVEL_1,
  id: 'test-waves',
  durationSec: 60,
  patienceSec: 100,
  maxOpenTickets: 6,
  firstTicketSec: 10,
  waves: [
    { startSec: 10, intervalSec: 2, count: 3 },
    { startSec: 30, intervalSec: 1, count: 2 },
  ],
});

/**
 * Run a game for some ticks, noting the tick of each new ticket and each wave warning.
 * @param levelId - level to play
 * @param seed - rng seed
 * @param ticks - how many ticks to run
 * @returns arrival ticks, warnings and the end state
 */
function run(levelId: string, seed: number, ticks: number): { arrivals: number[]; warnings: Array<{ tick: number; e: GameEvent }>; state: GameState } {
  let s = createGame(levelId, seed);
  const arrivals: number[] = [];
  const warnings: Array<{ tick: number; e: GameEvent }> = [];
  for (let i = 0; i < ticks; i++) {
    const at = s.tick;
    const r = step(s, []);
    s = r.state;
    for (const e of r.events) {
      if (e.type === 'ticketNew') arrivals.push(at);
      if (e.type === 'waveIncoming') warnings.push({ tick: at, e });
    }
  }
  return { arrivals, warnings, state: s };
}

describe('spawn waves', () => {
  it('lists arrival ticks from the data', () => {
    expect(waveArrivalTicks(WAVY)).toEqual([200, 240, 280, 600, 620]);
    expect(nextWaveArrival(WAVY, 200)).toBe(240);
    expect(nextWaveArrival(WAVY, 620)).toBe(NO_MORE_WAVES);
    expect(waveArrivalTicks(LEVEL_6)).toEqual([]);
  });

  it('spawns nobody in the calm gaps and exactly the burst when it is due', () => {
    const { arrivals } = run(WAVY.id, 1, 50 * TICKS_PER_SEC);
    expect(arrivals).toHaveLength(5);
    // The step that turns tick t into t+1 spawns the order due at t (see updateTickets).
    const due = waveArrivalTicks(WAVY);
    arrivals.forEach((tick, i) => expect(Math.abs(tick - due[i]!)).toBeLessThanOrEqual(1));
  });

  it('warns once, a few seconds before each burst', () => {
    const { warnings } = run(WAVY.id, 1, 50 * TICKS_PER_SEC);
    expect(warnings.map((w) => w.e)).toEqual([
      { type: 'waveIncoming', wave: 0, inSec: WAVE_WARNING_SEC },
      { type: 'waveIncoming', wave: 1, inSec: WAVE_WARNING_SEC },
    ]);
    const lead = WAVE_WARNING_SEC * TICKS_PER_SEC;
    expect(warnings.map((w) => w.tick)).toEqual([200 - lead, 600 - lead]);
  });

  it('is deterministic: the same seed gives the same game, another seed the same timing', () => {
    const a = run(WAVY.id, 7, 50 * TICKS_PER_SEC);
    expect(run(WAVY.id, 7, 50 * TICKS_PER_SEC).state).toEqual(a.state);
    expect(run(WAVY.id, 8, 50 * TICKS_PER_SEC).arrivals).toEqual(a.arrivals);
  });

  it('keeps the calm gap calm: an empty rail does not pull the next order closer', () => {
    const { arrivals } = run(WAVY.id, 3, 9 * TICKS_PER_SEC);
    expect(arrivals).toEqual([]);
  });

  it('holds a burst customer back while the rail is full instead of dropping the schedule', () => {
    const crowded = registerTestLevel({ ...WAVY, id: 'test-waves-full', maxOpenTickets: 1 });
    const { arrivals, state } = run(crowded.id, 1, 15 * TICKS_PER_SEC);
    expect(arrivals).toHaveLength(1);
    expect(state.tickets).toHaveLength(1);
  });

  it('a level without waves is untouched: no warning, first order at firstTicketSec', () => {
    expect(createGame(LEVEL_1.id, 1).nextSpawnTick).toBe(Math.round(LEVEL_1.firstTicketSec * TICKS_PER_SEC));
    const { warnings, arrivals } = run(LEVEL_1.id, 1, 40 * TICKS_PER_SEC);
    expect(warnings).toHaveLength(0);
    expect(arrivals.length).toBeGreaterThan(1);
  });
});
