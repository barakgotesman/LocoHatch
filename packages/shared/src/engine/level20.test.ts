import { describe, expect, it } from 'vitest';
import { getLevel } from '../content/levels.js';
import { TICKS_PER_SEC } from './constants.js';
import { createGame } from './init.js';
import { step } from './step.js';
import { playLevel } from './testing/bot.js';
import type { GameState, IngredientItem } from './types.js';

const LEVEL = getLevel('20');

/**
 * A plain ingredient for placing on counters.
 * @param id - ingredient id
 * @returns a raw item
 */
function item(id: string): IngredientItem {
  return { id, cook: 'raw', perfect: false, chopped: false };
}

describe('level 20: Drive to the Festival', () => {
  it('turns on the truck, waves, twists and fire from data, and says so in its twists', () => {
    expect(LEVEL.truck).toBeDefined();
    expect(LEVEL.waves?.length).toBeGreaterThan(0);
    expect(LEVEL.modifiers).toBeDefined();
    expect(LEVEL.fire).toBeDefined();
    expect([...(LEVEL.twists ?? [])].sort()).toEqual(['fire', 'modifiers', 'movingTruck', 'waves']);
  });

  it('schedules turns inside the level, far enough apart for the telegraph to finish', () => {
    const turns = LEVEL.truck!.turns.map((t) => t.atSec).sort((a, b) => a - b);
    expect(turns.length).toBeGreaterThanOrEqual(4);
    expect(turns[0]!).toBeGreaterThan(LEVEL.truck!.warnSec);
    expect(turns.at(-1)!).toBeLessThan(LEVEL.durationSec);
    for (let i = 1; i < turns.length; i++) expect(turns[i]! - turns[i - 1]!).toBeGreaterThan(LEVEL.truck!.warnSec * 2);
  });

  it('has plain counters in rows, so a slide has somewhere to go', () => {
    const counters = LEVEL.stations.filter((s) => s.kind === 'counter');
    expect(counters.length).toBeGreaterThanOrEqual(6);
    const rows = new Map<number, number>();
    for (const c of counters) rows.set(c.pos.y, (rows.get(c.pos.y) ?? 0) + 1);
    expect([...rows.values()].some((n) => n >= 3)).toBe(true);
  });

  it('never twists an ordered dish (the sabich layers are fixed)', () => {
    let s: GameState = createGame('20', 11);
    let seen = 0;
    for (let i = 0; i < LEVEL.durationSec * TICKS_PER_SEC; i++) {
      s = step(s, []).state;
      for (const t of s.tickets) {
        if (t.recipeId === 'sabich') {
          seen += 1;
          expect(t.modifier).toBeUndefined();
        }
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('keeps everything it was given through all the turns', () => {
    let s = createGame('20', 3);
    s.stations['counter-0']!.thing = { kind: 'ingredient', item: item('steak') };
    s.stations['counter-1']!.thing = { kind: 'plate', items: [item('pita'), item('hummus')] };
    s.stations['counter-5']!.thing = { kind: 'ingredient', item: item('fries') };
    // Park the spawner so no customer ever arrives; only the truck acts.
    s.nextSpawnTick = Number.MAX_SAFE_INTEGER;
    const count = (g: GameState): number => Object.values(g.stations).filter((st) => st.thing).length;
    let turns = 0;
    let moved = 0;
    for (let i = 0; i < LEVEL.durationSec * TICKS_PER_SEC - 1; i++) {
      const r = step(s, []);
      s = r.state;
      expect(count(s)).toBe(3);
      for (const e of r.events) {
        if (e.type === 'truckTurned') {
          turns += 1;
          moved += e.slid;
        }
      }
    }
    expect(turns).toBe(LEVEL.truck!.turns.length);
    expect(moved).toBeGreaterThan(0);
  });

  it('plays the same game twice from the same seed', () => {
    const a = playLevel('20', 2);
    const b = playLevel('20', 2);
    expect(b).toEqual(a);
  });
});
