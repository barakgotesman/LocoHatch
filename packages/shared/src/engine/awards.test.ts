import { describe, expect, it } from 'vitest';
import { AWARDS, MAX_AWARDS_PER_CHEF, MAX_SOLO_HIGHLIGHTS } from '../content/awards.js';
import type { AwardDef } from '../content/awards.js';
import { TICKS_PER_SEC } from './constants.js';
import { createGame } from './init.js';
import { computeAwards } from './results.js';
import { step } from './step.js';
import { doTaps, idle } from './testing/helpers.js';
import type { ChefStats, Command, GameState } from './types.js';

/** A zeroed tally with some fields overridden. */
function stats(over: Partial<ChefStats> = {}): ChefStats {
  return { chops: 0, plated: 0, served: 0, perfect: 0, passed: 0, burntTrashed: 0, ...over };
}

const CHOP: AwardDef = { id: 'c', name: 'C', icon: 'knife', stat: 'chops', min: 3, lead: 1, needsTeam: false };
const PASS: AwardDef = { id: 'p', name: 'P', icon: 'handoff', stat: 'passed', min: 2, lead: 1, needsTeam: true };

describe('computeAwards', () => {
  it('gives an award to a clear leader at or above the minimum', () => {
    expect(computeAwards([stats({ chops: 5 }), stats({ chops: 2 })], [CHOP])).toEqual([{ id: 'c', seat: 0 }]);
    expect(computeAwards([stats({ chops: 1 }), stats({ chops: 3 })], [CHOP])).toEqual([{ id: 'c', seat: 1 }]);
  });

  it('gives nothing below the minimum', () => {
    expect(computeAwards([stats({ chops: 2 }), stats({ chops: 0 })], [CHOP])).toEqual([]);
  });

  it('skips a tie for the lead instead of sharing', () => {
    expect(computeAwards([stats({ chops: 4 }), stats({ chops: 4 })], [CHOP])).toEqual([]);
    expect(computeAwards([stats({ chops: 4 }), stats({ chops: 4 }), stats({ chops: 1 })], [CHOP])).toEqual([]);
  });

  it('works with four players', () => {
    const four = [stats({ chops: 1 }), stats({ chops: 2 }), stats({ chops: 6 }), stats({ chops: 5 })];
    expect(computeAwards(four, [CHOP])).toEqual([{ id: 'c', seat: 2 }]);
  });

  it('respects a bigger required lead', () => {
    const wide: AwardDef = { ...CHOP, lead: 3 };
    expect(computeAwards([stats({ chops: 6 }), stats({ chops: 4 })], [wide])).toEqual([]);
    expect(computeAwards([stats({ chops: 7 }), stats({ chops: 4 })], [wide])).toEqual([{ id: 'c', seat: 0 }]);
  });

  it('never awards a stat that no chef has (fire before level 11)', () => {
    const fire: AwardDef = { id: 'f', name: 'F', icon: 'flame', stat: 'fires', min: 1, lead: 1, needsTeam: false };
    expect(computeAwards([stats(), stats()], [fire])).toEqual([]);
    expect(computeAwards([stats({ fires: 2 }), stats()], [fire])).toEqual([{ id: 'f', seat: 0 }]);
  });

  it('solo: team-only awards are skipped and highlights need only the minimum', () => {
    expect(computeAwards([stats({ passed: 9 })], [PASS])).toEqual([]);
    expect(computeAwards([stats({ chops: 3 })], [CHOP])).toEqual([{ id: 'c', seat: 0 }]);
    expect(computeAwards([stats({ chops: 2 })], [CHOP])).toEqual([]);
  });

  it('solo: shows at most the highlight cap', () => {
    const many = [1, 2, 3].map((n): AwardDef => ({ ...CHOP, id: `h${n}` }));
    expect(computeAwards([stats({ chops: 9 })], many)).toHaveLength(MAX_SOLO_HIGHLIGHTS);
  });

  it('caps awards per chef and does not hand the skipped one to the runner-up', () => {
    const defs = [1, 2, 3].map((n): AwardDef => ({ ...CHOP, id: `h${n}` }));
    const out = computeAwards([stats({ chops: 9 }), stats({ chops: 4 })], defs);
    expect(out).toHaveLength(MAX_AWARDS_PER_CHEF);
    expect(out.every((a) => a.seat === 0)).toBe(true);
  });

  it('is deterministic and returns nothing for an empty crew', () => {
    const s = [stats({ chops: 5, passed: 3 }), stats({ chops: 1, passed: 1 })];
    expect(computeAwards(s, AWARDS)).toEqual(computeAwards(s, AWARDS));
    expect(computeAwards([], AWARDS)).toEqual([]);
  });
});

describe('award tallies in the engine', () => {
  it('counts a chop for the chef who cut', () => {
    const r = doTaps(createGame('2', 1), ['crate-lettuce', 'board-0']);
    expect(r.state.chefStats[0]!.chops).toBe(1);
  });

  it('credits the giver when a teammate lifts what they left on a counter', () => {
    let s: GameState = createGame('1', 1, 2);
    const tapAll = (chef: number, ids: string[]): void => {
      const cmds: Command[] = ids.map((stationId) => ({ type: 'tapStation', chef, stationId }));
      s = step(s, cmds).state;
      for (let i = 0; i < 600; i++) {
        s = step(s, []).state;
        const c = s.chefs[chef]!;
        if (c.queue.length === 0 && c.path.length === 0) break;
      }
    };
    tapAll(0, ['crate-bun', 'counter-0']);
    expect(s.placedBy['counter-0']).toBe(0);
    tapAll(1, ['counter-0']);
    expect(s.chefStats[0]!.passed).toBe(1);
    expect(s.chefStats[1]!.passed).toBe(0);
    expect(s.placedBy['counter-0']).toBeUndefined();
    // Putting something down and taking it back yourself is not a pass.
    tapAll(1, ['counter-1']);
    tapAll(1, ['counter-1']);
    expect(s.chefStats[1]!.passed).toBe(0);
  });

  it('reports awards (none for an idle crew) on level end', () => {
    const s = idle(createGame('1', 1, 2), 120 * TICKS_PER_SEC + 5);
    expect(s.events.find((e) => e.type === 'levelEnd')).toMatchObject({ type: 'levelEnd', awards: [] });
  });
});
