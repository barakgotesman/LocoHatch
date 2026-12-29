import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COMBO_TUNING, comboFinishBonus, validateCombosConfig } from '../content/combos.js';
import { LEVELS, LEVEL_3, LEVEL_LIST } from '../content/levels.js';
import type { LevelDef } from '../content/types.js';
import { TICKS_PER_SEC } from './constants.js';
import { createGame } from './init.js';
import { step } from './step.js';
import { botCommands } from './testing/bot.js';
import { doTaps, idle } from './testing/helpers.js';
import { ticketAccepts, ticketPatienceTicks, ticketValue } from './tickets.js';
import type { GameEvent, GameState, IngredientItem, Ticket } from './types.js';

/**
 * Combo tickets. The fixtures live here, not in levels.ts: they are registered for this file only,
 * so no shipped level uses the feature.
 */

const COMBO = 'combo-test';
const MIXED = 'combo-mixed';

/** Level 3's truck, every order a combo of a burger and a cheeseburger (or three dishes). */
const comboLevel: LevelDef = {
  ...LEVEL_3,
  id: COMBO,
  recipes: ['burger', 'cheeseburger', 'lettuceBurger'],
  durationSec: 240,
  patienceSec: 90,
  maxOpenTickets: 4,
  combos: {
    chance: 1,
    maxOpen: 2,
    options: [
      { recipes: ['burger', 'cheeseburger'], weight: 1 },
      { recipes: ['burger', 'cheeseburger', 'lettuceBurger'], weight: 1 },
    ],
  },
};

/** The same, with ordinary orders mixed in and twists on, to prove the systems coexist. */
const mixedLevel: LevelDef = {
  ...comboLevel,
  id: MIXED,
  combos: { chance: 0.5, maxOpen: 2, options: [{ recipes: ['burger', 'cheeseburger'], weight: 1 }] },
  modifiers: { allowed: ['extra', 'remove', 'special'], chance: 0.6, maxOpen: 2, extraIngredients: ['cheese'], removable: ['cheese'] },
};

beforeAll(() => {
  LEVELS[COMBO] = comboLevel;
  LEVELS[MIXED] = mixedLevel;
});
afterAll(() => {
  delete LEVELS[COMBO];
  delete LEVELS[MIXED];
});

/**
 * Make a plain ingredient instance for a hand-built plate.
 * @param id - ingredient id
 * @param extra - field overrides
 * @returns the item
 */
function item(id: string, extra: Partial<IngredientItem> = {}): IngredientItem {
  return { id, cook: id === 'patty' ? 'cooked' : 'raw', perfect: false, chopped: id === 'lettuce', ...extra };
}

/** Plates for the three dishes of the fixtures. */
const PLATES: Record<string, () => IngredientItem[]> = {
  burger: () => [item('bun'), item('patty')],
  cheeseburger: () => [item('bun'), item('patty'), item('cheese')],
  lettuceBurger: () => [item('bun'), item('patty'), item('lettuce')],
};

/**
 * A fresh game with one combo ticket on the rail and the spawner stopped.
 * @param recipes - the combo's parts
 * @param before - ordinary tickets to put on the rail first (so the combo is not the oldest)
 * @returns the prepared state
 */
function setup(recipes: string[], before: string[] = []): GameState {
  const s = createGame(COMBO, 1);
  const def = LEVELS[COMBO]!;
  for (const recipeId of before) {
    const t = ticketPatienceTicks(def, undefined);
    s.tickets.push({ id: s.nextTicketId++, recipeId, patienceTicks: t, remainingTicks: t });
  }
  const patienceTicks = ticketPatienceTicks(def, undefined, recipes.length);
  s.tickets.push({
    id: s.nextTicketId++,
    recipeId: recipes[0]!,
    patienceTicks,
    remainingTicks: patienceTicks,
    combo: { recipes, done: recipes.map(() => false) },
  });
  s.nextSpawnTick = 1e9;
  return s;
}

/**
 * Give chef 0 a plate and serve it at the hatch.
 * @param s - state
 * @param dish - recipe id of the plate
 * @returns the new state and the events
 */
function serve(s: GameState, dish: string): { state: GameState; events: GameEvent[] } {
  s.chefs[0]!.held = { kind: 'plate', items: PLATES[dish]!() };
  return doTaps(s, ['hatch-0']);
}

describe('combo config', () => {
  it('validates the fixtures and rejects bad data', () => {
    expect(validateCombosConfig(comboLevel)).toEqual([]);
    expect(validateCombosConfig(mixedLevel)).toEqual([]);
    const bad: LevelDef = { ...comboLevel, combos: { chance: 2, maxOpen: 0, options: [{ recipes: ['burger'], weight: 0 }, { recipes: ['burger', 'nope'], weight: 1 }] } };
    expect(validateCombosConfig(bad).length).toBeGreaterThanOrEqual(5);
    const withRegulars: LevelDef = { ...comboLevel, regulars: { regulars: [], regularChance: 0 } };
    expect(validateCombosConfig(withRegulars)).toEqual([expect.stringContaining('regulars')]);
    const outside: LevelDef = { ...comboLevel, recipes: ['burger'] };
    expect(validateCombosConfig(outside).some((p) => p.includes("not in the level's recipes"))).toBe(true);
  });

  it('is off for every shipped level, and every shipped level validates', () => {
    for (const level of LEVEL_LIST) expect(validateCombosConfig(level), level.id).toEqual([]);
    for (const id of ['1', '2', '3', '4']) expect(LEVELS[id]!.combos).toBeUndefined();
  });

  it('ticketNew and tickets carry no combo field on levels without combos', () => {
    const r = idle(createGame('3', 7), 400);
    expect(r.events.filter((e) => e.type === 'ticketNew').every((e) => !('combo' in e))).toBe(true);
    expect(r.state.tickets.every((t) => !('combo' in t))).toBe(true);
  });
});

describe('spawning', () => {
  it('makes combo tickets with parts, a first-part recipeId and one scaled shared timer', () => {
    const r = idle(createGame(COMBO, 3), 3 * TICKS_PER_SEC + 200);
    const t = r.state.tickets[0]!;
    expect(t.combo).toBeDefined();
    expect(t.combo!.done.every((d) => !d)).toBe(true);
    expect(t.recipeId).toBe(t.combo!.recipes[0]);
    const parts = t.combo!.recipes.length;
    expect(t.patienceTicks).toBe(Math.round(comboLevel.patienceSec * TICKS_PER_SEC * COMBO_TUNING.patienceMult[parts]!));
    expect(r.events.find((e) => e.type === 'ticketNew')).toMatchObject({ combo: t.combo!.recipes });
  });

  it('respects maxOpen for combos, and never twists a combo', () => {
    const s = idle(createGame(COMBO, 5), 60 * TICKS_PER_SEC).state;
    expect(s.tickets.filter((t) => t.combo).length).toBeLessThanOrEqual(2);
    const m = idle(createGame(MIXED, 5), 120 * TICKS_PER_SEC);
    const combos = m.events.filter((e) => e.type === 'ticketNew' && e.combo);
    expect(combos.length).toBeGreaterThan(0);
    expect(combos.every((e) => e.type === 'ticketNew' && !e.modifier)).toBe(true);
    expect(m.events.some((e) => e.type === 'ticketNew' && !e.combo && e.modifier)).toBe(true);
  });

  it('values a combo as the parts plus the finish bonus', () => {
    const t: Ticket = { id: 1, recipeId: 'burger', patienceTicks: 1, remainingTicks: 1, combo: { recipes: ['burger', 'cheeseburger'], done: [false, false] } };
    expect(ticketValue(t)).toBe(100 + 120 + comboFinishBonus(2));
  });
});

describe('serving', () => {
  it('a partial serve ticks off one part, pays its value and keeps the ticket and streak', () => {
    const s = setup(['burger', 'cheeseburger']);
    s.streak = 2;
    const r = serve(s, 'cheeseburger');
    const part = r.events.find((e) => e.type === 'comboPart');
    expect(part).toMatchObject({ ticketId: 1, part: 1, recipeId: 'cheeseburger', remaining: 1, points: 120 * 3 });
    expect(r.events.some((e) => e.type === 'served')).toBe(false);
    expect(r.state.tickets).toHaveLength(1);
    expect(r.state.tickets[0]!.combo!.done).toEqual([false, true]);
    expect(r.state.score).toBe(360);
    expect(r.state.streak).toBe(2);
    expect(r.state.stats.served).toBe(0);
    expect(r.state.chefs[0]!.held).toBeNull();
  });

  it('rejects a dish that is not an open part, and a part already served', () => {
    const s = setup(['burger', 'cheeseburger']);
    expect(serve(s, 'lettuceBurger').events.some((e) => e.type === 'rejected')).toBe(true);
    const half = serve(setup(['burger', 'cheeseburger']), 'burger').state;
    const again = serve(half, 'burger');
    expect(again.events.some((e) => e.type === 'rejected')).toBe(true);
    expect(again.state.tickets[0]!.combo!.done).toEqual([true, false]);
  });

  it('finishing the last part serves the ticket: sum, tip and finish bonus, streak up', () => {
    const first = serve(setup(['burger', 'cheeseburger']), 'burger').state;
    const last = serve(first, 'cheeseburger');
    const served = last.events.find((e) => e.type === 'served');
    expect(served).toMatchObject({ ticketId: 1, parts: 2, inOrder: true, multiplier: 1 });
    expect(last.state.tickets).toHaveLength(0);
    expect(last.state.stats.served).toBe(1);
    expect(last.state.streak).toBe(1);
    const tip = served?.type === 'served' ? served.tip : 0;
    expect(tip).toBeGreaterThan(0);
    expect(last.state.score).toBe(100 + 120 + tip + comboFinishBonus(2));
  });

  it('parts may be served in any order, and a plate goes to the oldest ticket that wants it', () => {
    const s = setup(['burger', 'cheeseburger', 'lettuceBurger']);
    let r = serve(s, 'lettuceBurger');
    r = serve(r.state, 'burger');
    r = serve(r.state, 'cheeseburger');
    expect(r.events.find((e) => e.type === 'served')).toMatchObject({ parts: 3 });
    expect(ticketAccepts(setup(['burger', 'cheeseburger']).tickets[0]!, PLATES.burger!())).toBe(true);
  });

  it('an out-of-order part resets the streak and the finished combo does not raise it', () => {
    const s = setup(['burger', 'cheeseburger'], ['lettuceBurger']);
    s.streak = 3;
    const part = serve(s, 'burger');
    expect(part.state.streak).toBe(0);
    const done = serve(part.state, 'cheeseburger');
    expect(done.events.find((e) => e.type === 'served')).toMatchObject({ inOrder: false, multiplier: 1 });
    expect(done.state.streak).toBe(0);
  });

  it('perfect items pay on the part they sit in', () => {
    const s = setup(['burger', 'cheeseburger']);
    s.chefs[0]!.held = { kind: 'plate', items: [item('bun'), item('patty', { perfect: true })] };
    const r = doTaps(s, ['hatch-0']);
    expect(r.events.find((e) => e.type === 'comboPart')).toMatchObject({ points: 100 + 25 });
  });
});

describe('walking out half way', () => {
  it('keeps what was paid, counts one expired customer and resets the streak', () => {
    const s = setup(['burger', 'cheeseburger']);
    s.streak = 2;
    const half = serve(s, 'burger').state;
    expect(half.score).toBe(300);
    half.tickets[0]!.remainingTicks = 2;
    const r = idle(half, 3);
    expect(r.events.some((e) => e.type === 'ticketExpired')).toBe(true);
    expect(r.state.tickets).toHaveLength(0);
    expect(r.state.stats.expired).toBe(1);
    expect(r.state.stats.served).toBe(0);
    expect(r.state.streak).toBe(0);
    expect(r.state.score).toBe(300);
  });
});

describe('determinism and the bot', () => {
  /**
   * Play a combo level with the bot, collecting events.
   * @param id - level id
   * @param seed - RNG seed
   * @returns final state and every event
   */
  function play(id: string, seed: number): { state: GameState; events: GameEvent[] } {
    let s = createGame(id, seed);
    const events: GameEvent[] = [];
    while (s.phase === 'playing') {
      const r = step(s, botCommands(s));
      s = r.state;
      events.push(...r.events);
    }
    return { state: s, events };
  }

  it('the same seed replays identically, JSON state included', () => {
    const a = play(COMBO, 4);
    const b = play(COMBO, 4);
    expect(JSON.stringify(a.state)).toBe(JSON.stringify(b.state));
    expect(a.events).toEqual(b.events);
    // The state survives a JSON round trip (co-op snapshots).
    expect(JSON.parse(JSON.stringify(a.state))).toEqual(a.state);
  });

  it('the bot finishes combos, parts and all', () => {
    const r = play(COMBO, 2);
    expect(r.events.filter((e) => e.type === 'comboPart').length).toBeGreaterThan(0);
    expect(r.events.some((e) => e.type === 'served' && e.parts !== undefined)).toBe(true);
    expect(r.state.score).toBeGreaterThan(0);
  });

  it('combos, twists and plain orders coexist without trouble', () => {
    const r = play(MIXED, 6);
    expect(r.state.stats.served).toBeGreaterThan(0);
    expect(r.events.some((e) => e.type === 'served' && e.parts !== undefined)).toBe(true);
  });
});
