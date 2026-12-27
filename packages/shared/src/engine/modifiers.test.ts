import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LEVELS, LEVEL_3 } from '../content/levels.js';
import { MODIFIERS } from '../content/modifiers.js';
import type { LevelDef, TicketModifier } from '../content/types.js';
import { TICKS_PER_SEC } from './constants.js';
import { createGame } from './init.js';
import { step } from './step.js';
import { ticketAccepts, ticketPatienceTicks } from './tickets.js';
import { doTaps, idle } from './testing/helpers.js';
import type { GameState, IngredientItem } from './types.js';

/** Test-only level: level 3's truck with every twist on. Registered here, never shipped. */
const FIXTURE: LevelDef = {
  ...LEVEL_3,
  id: 'mod-test',
  recipes: ['burger', 'cheeseburger', 'deluxe'],
  spawnIntervalSec: 4,
  rushSpawnIntervalSec: 3,
  maxOpenTickets: 6,
  modifiers: {
    allowed: ['extra', 'remove', 'wellDone', 'special'],
    chance: 1,
    maxOpen: 2,
    extraIngredients: ['cheese', 'lettuce'],
    removable: ['cheese', 'lettuce'],
  },
};

beforeAll(() => {
  LEVELS[FIXTURE.id] = FIXTURE;
});
afterAll(() => {
  delete LEVELS[FIXTURE.id];
});

/**
 * Make a plain ingredient instance for a hand-built plate.
 * @param id - ingredient id
 * @param extra - field overrides
 * @returns the item
 */
function item(id: string, extra: Partial<IngredientItem> = {}): IngredientItem {
  const cooked = id === 'patty';
  return { id, cook: cooked ? 'cooked' : 'raw', perfect: false, chopped: id === 'lettuce', ...extra };
}

/**
 * Put a ticket with a twist on the rail, stop the spawner, and hand chef 0 a plate.
 * @param level - level id of the game
 * @param recipeId - ordered recipe
 * @param modifier - ticket twist
 * @param plate - items on the plate chef 0 carries
 * @returns the prepared state
 */
function setup(level: string, recipeId: string, modifier: TicketModifier | undefined, plate: IngredientItem[]): GameState {
  const s = createGame(level, 1);
  const def = LEVELS[level]!;
  const patienceTicks = ticketPatienceTicks(def, modifier);
  s.tickets.push({ id: s.nextTicketId++, recipeId, patienceTicks, remainingTicks: patienceTicks, ...(modifier ? { modifier } : {}) });
  s.nextSpawnTick = 1e9;
  s.chefs[0]!.held = { kind: 'plate', items: plate };
  return s;
}

/**
 * Walk chef 0 to hatch-1 and serve.
 * @param s - state from setup
 * @returns the serve result
 */
function serveIt(s: GameState): ReturnType<typeof doTaps> {
  return doTaps(s, ['hatch-1']);
}

describe('modifiers off (existing levels)', () => {
  it('keeps the exact RNG stream and ticket shape of level 3', () => {
    // Golden values recorded before the modifier code existed.
    const r = idle(createGame('3', 7), 1500).state;
    expect(r.rng).toBe(-1895507003);
    expect(r.nextTicketId).toBe(4);
    expect(r.nextSpawnTick).toBe(1517);
    expect(r.tickets.map((t) => [t.id, t.recipeId, t.remainingTicks])).toEqual([
      [1, 'burger', 61],
      [2, 'deluxe', 325],
      [3, 'lettuceBurger', 670],
    ]);
    expect(r.tickets.every((t) => !('modifier' in t))).toBe(true);
  });

  it('no shipped level enables modifiers', () => {
    for (const id of ['1', '2', '3', '4']) expect(LEVELS[id]!.modifiers).toBeUndefined();
  });

  it('ticketNew events carry no modifier field', () => {
    const e = idle(createGame('3', 7), 400).events.filter((x) => x.type === 'ticketNew');
    expect(e.length).toBeGreaterThan(0);
    expect(e.every((x) => !('modifier' in x))).toBe(true);
  });

  it('does not tag pulled food with wellDone', () => {
    const s = createGame('3', 1);
    s.stations['grill-0']!.thing = { kind: 'ingredient', item: item('patty') };
    s.stations['grill-0']!.progressTicks = 170;
    s.chefs[0]!.pos = { x: 3, y: 2 };
    const r = doTaps(s, ['grill-0']);
    expect(r.state.chefs[0]!.held).toMatchObject({ kind: 'ingredient' });
    expect(JSON.stringify(r.state.chefs[0]!.held)).not.toContain('wellDone');
  });
});

describe('matching', () => {
  it('extra: needs the additional ingredient', () => {
    const mod: TicketModifier = { kind: 'extra', ingredient: 'cheese' };
    const ok = serveIt(setup('mod-test', 'burger', mod, [item('bun'), item('patty'), item('cheese')]));
    expect(ok.events.find((e) => e.type === 'served')).toMatchObject({ modifier: mod });
    const plain = serveIt(setup('mod-test', 'burger', mod, [item('bun'), item('patty')]));
    expect(plain.events.some((e) => e.type === 'rejected')).toBe(true);
  });

  it('remove: the plain plate is right, the plate with the topping is wrong', () => {
    const mod: TicketModifier = { kind: 'remove', ingredient: 'cheese' };
    const ok = serveIt(setup('mod-test', 'cheeseburger', mod, [item('bun'), item('patty')]));
    expect(ok.events.some((e) => e.type === 'served')).toBe(true);
    const wrong = serveIt(setup('mod-test', 'cheeseburger', mod, [item('bun'), item('patty'), item('cheese')]));
    expect(wrong.events.some((e) => e.type === 'rejected')).toBe(true);
    expect(wrong.state.tickets).toHaveLength(1);
  });

  it('wellDone: only a patty pulled in the late window is accepted', () => {
    const mod: TicketModifier = { kind: 'wellDone', ingredient: 'patty' };
    const late = serveIt(setup('mod-test', 'burger', mod, [item('bun'), item('patty', { wellDone: true })]));
    expect(late.events.some((e) => e.type === 'served')).toBe(true);
    const early = serveIt(setup('mod-test', 'burger', mod, [item('bun'), item('patty', { perfect: true })]));
    expect(early.events.some((e) => e.type === 'rejected')).toBe(true);
  });

  it('wellDone: the heat tags a patty pulled late but not one pulled early', () => {
    const pull = (ticks: number): string => {
      const s = createGame('mod-test', 1);
      s.stations['grill-0']!.thing = { kind: 'ingredient', item: item('patty') };
      s.stations['grill-0']!.progressTicks = ticks;
      s.chefs[0]!.pos = { x: 3, y: 2 };
      s.nextSpawnTick = 1e9;
      return JSON.stringify(doTaps(s, ['grill-0']).state.chefs[0]!.held);
    };
    const burnAt = 11 * TICKS_PER_SEC;
    const window = (MODIFIERS.wellDone.wellDoneWindowSec ?? 0) * TICKS_PER_SEC;
    expect(pull(burnAt - window + 5)).toContain('"wellDone":true');
    expect(pull(5 * TICKS_PER_SEC + 2)).not.toContain('wellDone');
  });

  it('special: same plate as the plain recipe', () => {
    const r = serveIt(setup('mod-test', 'burger', { kind: 'special' }, [item('bun'), item('patty')]));
    expect(r.events.some((e) => e.type === 'served')).toBe(true);
  });

  it('ticketAccepts ignores plate order', () => {
    const s = setup('mod-test', 'burger', { kind: 'extra', ingredient: 'cheese' }, []);
    expect(ticketAccepts(s.tickets[0]!, [item('cheese'), item('patty'), item('bun')])).toBe(true);
  });
});

describe('value and patience', () => {
  it('pays recipe value times mult plus bonus, then tip, perfects and streak', () => {
    const cases: Array<[TicketModifier, number]> = [
      [{ kind: 'extra', ingredient: 'cheese' }, 100 + MODIFIERS.extra.valueBonus],
      [{ kind: 'remove', ingredient: 'cheese' }, 120 + MODIFIERS.remove.valueBonus],
      [{ kind: 'wellDone', ingredient: 'patty' }, 100 + MODIFIERS.wellDone.valueBonus],
      [{ kind: 'special' }, Math.round(100 * MODIFIERS.special.valueMult)],
    ];
    const plates: Record<string, IngredientItem[]> = {
      extra: [item('bun'), item('patty'), item('cheese')],
      remove: [item('bun'), item('patty')],
      wellDone: [item('bun'), item('patty', { wellDone: true })],
      special: [item('bun'), item('patty')],
    };
    for (const [mod, base] of cases) {
      const recipe = mod.kind === 'remove' ? 'cheeseburger' : 'burger';
      const served = serveIt(setup('mod-test', recipe, mod, plates[mod.kind]!)).events.find((e) => e.type === 'served');
      if (served?.type !== 'served') throw new Error('not served');
      expect(served.points).toBe((base + served.tip) * served.multiplier);
    }
  });

  it('special tickets have shorter patience; others keep the level value', () => {
    const full = Math.round(FIXTURE.patienceSec * TICKS_PER_SEC);
    expect(ticketPatienceTicks(FIXTURE, { kind: 'special' })).toBe(Math.round(full * MODIFIERS.special.patienceMult));
    expect(ticketPatienceTicks(FIXTURE, { kind: 'extra', ingredient: 'cheese' })).toBe(full);
    expect(ticketPatienceTicks(FIXTURE, undefined)).toBe(full);
  });

  it('a spawned special ticket gets the shortened patience', () => {
    LEVELS['mod-special'] = { ...FIXTURE, id: 'mod-special', modifiers: { allowed: ['special'], chance: 1, maxOpen: 3 } };
    try {
      const t = idle(createGame('mod-special', 3), 4 * TICKS_PER_SEC).state.tickets[0]!;
      expect(t.modifier).toEqual({ kind: 'special' });
      expect(t.patienceTicks).toBe(ticketPatienceTicks(LEVELS['mod-special'], { kind: 'special' }));
    } finally {
      delete LEVELS['mod-special'];
    }
  });
});

describe('spawning', () => {
  it('twists tickets, announces them in events, and respects the open cap', () => {
    let s = createGame('mod-test', 11);
    const announced: Array<TicketModifier | undefined> = [];
    for (let i = 0; i < 90 * TICKS_PER_SEC; i++) {
      const r = step(s, []);
      s = r.state;
      for (const e of r.events) if (e.type === 'ticketNew') announced.push(e.modifier);
      expect(s.tickets.filter((t) => t.modifier).length).toBeLessThanOrEqual(2);
    }
    expect(announced.some((m) => m)).toBe(true);
    // The cap leaves room for plain tickets once two twisted ones are open.
    expect(announced.some((m) => !m)).toBe(true);
    for (const t of s.tickets) {
      if (t.modifier?.kind === 'extra') expect(['cheese', 'lettuce']).toContain(t.modifier.ingredient);
    }
  });

  it('same seed and commands replay identically; another seed differs', () => {
    const run = (seed: number): string => JSON.stringify(idle(createGame('mod-test', seed), 60 * TICKS_PER_SEC));
    expect(run(5)).toBe(run(5));
    expect(run(5)).not.toBe(run(6));
  });

  it('step does not mutate its input on a twisted level', () => {
    const s = idle(createGame('mod-test', 2), 5 * TICKS_PER_SEC).state;
    const before = JSON.stringify(s);
    step(s, [{ type: 'tapStation', chef: 0, stationId: 'hatch-1' }]);
    expect(JSON.stringify(s)).toBe(before);
  });
});
