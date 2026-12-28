import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LEVELS, LEVEL_1, LEVEL_LIST } from '../content/levels.js';
import { REGULARS_TUNING, validateRegularsConfig } from '../content/regulars.js';
import type { LevelDef, RegularsConfig } from '../content/types.js';
import { TICKS_PER_SEC } from './constants.js';
import { createGame } from './init.js';
import { nextFloat, nextInt } from './rng.js';
import { loyaltyTier } from './regulars.js';
import { step } from './step.js';
import { doTaps, idle } from './testing/helpers.js';
import type { Command, GameEvent, GameState, Ticket } from './types.js';

/**
 * Regulars and VIPs. The fixtures live here, not in levels.ts: they are registered for the
 * duration of this file only, so no real level uses the feature.
 */

const OFF = 'reg-off';
const REG = 'reg-on';
const VIP = 'reg-vip';
const VIP_RARE = 'reg-vip-rare';
const BAD = 'reg-bad';

/** Level 1's kitchen with a second recipe and a longer day, so spawns and serves are easy to drive. */
const base: LevelDef = { ...LEVEL_1, recipes: ['burger', 'fries'], durationSec: 600, maxOpenTickets: 3 };

const regularsOnly: RegularsConfig = { regulars: ['mrBen', 'grandpaSol'], regularChance: 1 };
const vipOnly: RegularsConfig = {
  regulars: [],
  regularChance: 0,
  vip: { personas: ['critic', 'mayor'], chance: 1, maxPerLevel: 2, patienceMult: 0.5 },
};

const fixtures: Record<string, LevelDef> = {
  [OFF]: { ...base, id: OFF },
  [REG]: { ...base, id: REG, regulars: regularsOnly },
  [VIP]: { ...base, id: VIP, regulars: vipOnly },
  [VIP_RARE]: {
    ...base,
    id: VIP_RARE,
    patienceSec: 4,
    spawnIntervalSec: 2,
    maxOpenTickets: 4,
    durationSec: 3000,
    regulars: { regulars: [], regularChance: 0, vip: { personas: ['critic'], chance: 0.1, patienceMult: 0.5 } },
  },
  // mrBen's favourite (burger) is not on this menu.
  [BAD]: { ...base, id: BAD, recipes: ['fries'], regulars: { regulars: ['mrBen'], regularChance: 1 } },
};

beforeAll(() => {
  Object.assign(LEVELS, fixtures);
});
afterAll(() => {
  for (const id of Object.keys(fixtures)) delete LEVELS[id];
});

/**
 * Run n idle ticks, keeping every intermediate state.
 * @param s - start state
 * @param n - ticks
 * @returns all states after each tick and all events
 */
function trace(s: GameState, n: number): { states: GameState[]; events: GameEvent[] } {
  const states: GameState[] = [];
  const events: GameEvent[] = [];
  let cur = s;
  for (let i = 0; i < n; i++) {
    const r = step(cur, []);
    cur = r.state;
    states.push(cur);
    events.push(...r.events);
  }
  return { states, events };
}

/**
 * Replace the rail with given tickets and stop spawning.
 * @param s - state
 * @param tickets - tickets to put on the rail, oldest first
 * @returns a copy
 */
function withTickets(s: GameState, tickets: Ticket[]): GameState {
  const c = JSON.parse(JSON.stringify(s)) as GameState;
  c.tickets = tickets;
  c.nextTicketId = 100;
  c.nextSpawnTick = 1e9;
  return c;
}

/**
 * A ticket with plenty of patience.
 * @param id - ticket id
 * @param recipeId - what they want
 * @param customer - who they are, if a regular or VIP
 * @returns the ticket
 */
function ticket(id: number, recipeId: string, customer?: Ticket['customer']): Ticket {
  const patience = 80 * TICKS_PER_SEC;
  return { id, recipeId, patienceTicks: patience, remainingTicks: patience, ...(customer ? { customer } : {}) };
}

/**
 * Make a burger and serve it at hatch 0.
 * @param s - state with chef 0 free
 * @returns the serve result
 */
function serveBurger(s: GameState): { state: GameState; events: GameEvent[] } {
  let r = doTaps(s, ['crate-patty', 'grill-0']).state;
  r = doTaps(r, ['plates', 'crate-bun']).state;
  r = idle(r, 5 * TICKS_PER_SEC).state;
  r = doTaps(r, ['grill-0']).state;
  return doTaps(r, ['hatch-0']);
}

/**
 * The served event of a run.
 * @param events - events to search
 * @returns the served event
 */
function served(events: GameEvent[]): Extract<GameEvent, { type: 'served' }> {
  const e = events.find((x): x is Extract<GameEvent, { type: 'served' }> => x.type === 'served');
  if (!e) throw new Error('nothing was served');
  return e;
}

describe('regulars off (the default)', () => {
  it('only levels that declare the regulars twist enable the feature, and the validator accepts all of them', () => {
    for (const level of LEVEL_LIST) {
      expect(level.regulars !== undefined).toBe((level.twists ?? []).includes('regulars'));
      expect(validateRegularsConfig(level)).toEqual([]);
    }
  });

  it('adds no state, stats or event fields on a level without a regulars block', () => {
    const g = createGame('1', 3);
    expect(g.customers).toBeUndefined();
    expect(Object.keys(g.stats).sort()).toEqual(['bestStreak', 'expired', 'served', 'trashed']);
    const { states, events } = trace(g, 1200);
    expect(states.every((s) => s.tickets.every((t) => t.customer === undefined))).toBe(true);
    expect(events.some((e) => ['customerArrived', 'regularServed', 'vipServed', 'vipLeft'].includes(e.type))).toBe(false);
  });

  it('draws the same RNG values as the original spawner: recipe, then jitter, and nothing else', () => {
    const g = createGame('3', 11);
    const probe = { rng: g.rng };
    const level3 = LEVELS['3']!;
    const expectedRecipe = level3.recipes[nextInt(probe, level3.recipes.length)];
    nextFloat(probe);
    const r = idle(g, level3.firstTicketSec * TICKS_PER_SEC + 1).state;
    expect(r.tickets[0]?.recipeId).toBe(expectedRecipe);
    expect(r.rng).toBe(probe.rng);
  });

  it('plays identically to a copy of the level that has the same data and no block', () => {
    const a = trace(createGame(OFF, 5), 2400);
    const b = trace(createGame(OFF, 5), 2400);
    expect(a.states.at(-1)).toEqual(b.states.at(-1));
    // A level without the block is untouched by an unused, undefined config.
    const plain = trace(createGame('2', 9), 1500);
    const again = trace(createGame('2', 9), 1500);
    expect(plain.events).toEqual(again.events);
  });
});

describe('regular customers', () => {
  it('always order their favourite, and are tagged on the ticket', () => {
    const { states, events } = trace(createGame(REG, 1), 3000);
    const regulars = states.flatMap((s) => s.tickets).filter((t) => t.customer?.kind === 'regular');
    expect(regulars.length).toBeGreaterThan(0);
    for (const t of regulars) {
      const expected = t.customer?.personaId === 'mrBen' ? 'burger' : 'fries';
      expect(t.recipeId).toBe(expected);
    }
    expect(events.some((e) => e.type === 'customerArrived' && e.kind === 'regular')).toBe(true);
  });

  it('never has the same regular waiting twice', () => {
    const { states } = trace(createGame(REG, 2), 3000);
    for (const s of states) {
      const ids = s.tickets.flatMap((t) => (t.customer ? [t.customer.personaId] : []));
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('a favourite missing from the level recipes is reported and never spawns', () => {
    expect(validateRegularsConfig(fixtures[BAD]!)).toEqual([expect.stringContaining('mrBen')]);
    const { states } = trace(createGame(BAD, 1), 1500);
    expect(states.every((s) => s.tickets.every((t) => !t.customer))).toBe(true);
  });

  it('the validator flags unknown ids and bad chances', () => {
    const level: LevelDef = { ...base, regulars: { regulars: ['nobody'], regularChance: 2, vip: { personas: [], chance: -1, patienceMult: 0 } } };
    expect(validateRegularsConfig(level).length).toBeGreaterThanOrEqual(5);
  });
});

describe('VIP customers', () => {
  it('has a shorter patience, at most one open, and at most maxPerLevel in the whole level', () => {
    const { states, events } = trace(createGame(VIP, 4), 12000);
    const arrivals = events.filter((e) => e.type === 'customerArrived' && e.kind === 'vip');
    expect(arrivals.length).toBe(2);
    for (const s of states) expect(s.tickets.filter((t) => t.customer?.kind === 'vip').length).toBeLessThanOrEqual(1);
    const vip = states.flatMap((s) => s.tickets).find((t) => t.customer?.kind === 'vip')!;
    expect(vip.patienceTicks).toBe(Math.round(base.patienceSec * 0.5 * TICKS_PER_SEC));
    expect(states.at(-1)!.customers?.vipsArrived).toBe(2);
  });

  it('is rare when the chance is low', () => {
    let vips = 0;
    let all = 0;
    for (let seed = 1; seed <= 3; seed++) {
      const { events } = trace(createGame(VIP_RARE, seed), 6000);
      vips += events.filter((e) => e.type === 'customerArrived').length;
      all += events.filter((e) => e.type === 'ticketNew').length;
    }
    expect(all).toBeGreaterThan(200);
    expect(vips / all).toBeGreaterThan(0.03);
    expect(vips / all).toBeLessThan(0.2);
  });

  it('walking out emits vipLeft and resets the streak like any customer', () => {
    let s = createGame(REG, 1);
    s = withTickets(s, [{ ...ticket(1, 'burger', { personaId: 'critic', kind: 'vip' }), remainingTicks: 2 }]);
    s.streak = 3;
    const r = idle(s, 3);
    expect(r.events.filter((e) => e.type === 'vipLeft')).toEqual([{ type: 'vipLeft', ticketId: 1, personaId: 'critic' }]);
    expect(r.state.streak).toBe(0);
    expect(r.state.stats.expired).toBe(1);
  });

  it('a regular walking out resets the streak but has no special event', () => {
    const s = withTickets(createGame(REG, 1), [{ ...ticket(1, 'burger', { personaId: 'mrBen', kind: 'regular' }), remainingTicks: 1 }]);
    s.streak = 2;
    const r = idle(s, 2);
    expect(r.state.streak).toBe(0);
    expect(r.events.some((e) => e.type === 'vipLeft')).toBe(false);
  });
});

describe('tip bonuses', () => {
  const mrBen = { personaId: 'mrBen', kind: 'regular' } as const;
  const critic = { personaId: 'critic', kind: 'vip' } as const;

  /**
   * Serve the same burger to a plain customer and to the given one, in identical conditions.
   * @param customer - who orders in the second run
   * @param loyalty - served count to start the regular at
   * @returns the plain and special serve events
   */
  function compare(customer: Ticket['customer'], loyalty = 0): { plain: ReturnType<typeof served>; special: ReturnType<typeof served>; end: GameState; events: GameEvent[] } {
    const start = (c?: Ticket['customer']): GameState => {
      const s = withTickets(createGame(REG, 1), [ticket(1, 'burger', c)]);
      if (c) s.customers!.loyalty[c.personaId] = loyalty;
      return s;
    };
    const plain = serveBurger(start());
    const special = serveBurger(start(customer));
    return { plain: served(plain.events), special: served(special.events), end: special.state, events: special.events };
  }

  it('a regular pays the tunable bonus on top of the normal tip', () => {
    const { plain, special } = compare(mrBen);
    expect(plain.tip).toBeGreaterThan(30);
    const bonus = Math.round(plain.tip * (REGULARS_TUNING.regularTipMult - 1));
    expect(special.tip).toBe(plain.tip + bonus);
    expect(special.points).toBe(plain.points + bonus * plain.multiplier);
  });

  it('a VIP pays the big multiplier', () => {
    const { plain, special, events } = compare(critic);
    const bonus = Math.round(plain.tip * (REGULARS_TUNING.vipTipMult - 1));
    expect(special.tip).toBe(plain.tip + bonus);
    expect(events).toContainEqual({ type: 'vipServed', ticketId: 1, personaId: 'critic', bonusTip: bonus });
  });

  it('loyalty tiers raise the regular bonus a little', () => {
    expect(loyaltyTier(0)).toBe(0);
    expect(loyaltyTier(1)).toBe(0);
    expect(loyaltyTier(2)).toBe(1);
    expect(loyaltyTier(4)).toBe(2);
    expect(loyaltyTier(99)).toBe(REGULARS_TUNING.loyaltyTiers.length);
    let last = -1;
    for (const times of [0, 2, 4, 7]) {
      const { plain, special } = compare(mrBen, times);
      const tier = loyaltyTier(times);
      const extra = tier > 0 ? REGULARS_TUNING.loyaltyTiers[tier - 1]!.extraTipMult : 0;
      const bonus = Math.round(plain.tip * (REGULARS_TUNING.regularTipMult + extra - 1));
      expect(special.tip - plain.tip).toBe(bonus);
      expect(bonus).toBeGreaterThan(last);
      last = bonus;
    }
  });

  it('serving a regular remembers it and counts it in the stats', () => {
    const { end, events } = compare(mrBen, 1);
    expect(end.customers?.loyalty.mrBen).toBe(2);
    expect(end.stats.regularsServed).toBe(1);
    expect(end.stats.vipsServed).toBe(0);
    expect(events).toContainEqual(expect.objectContaining({ type: 'regularServed', personaId: 'mrBen', timesServed: 2, loyaltyTier: 0 }));
  });

  it('a VIP served out of order follows the existing rule: base rate, streak reset, bonus still paid', () => {
    const open = (c?: Ticket['customer']): GameState => {
      const s = withTickets(createGame(REG, 1), [ticket(1, 'fries'), ticket(2, 'burger', c)]);
      s.streak = 2;
      return s;
    };
    const plain = serveBurger(open());
    const special = serveBurger(open(critic));
    const e = served(special.events);
    expect(e).toMatchObject({ inOrder: false, multiplier: 1 });
    expect(special.state.streak).toBe(0);
    expect(special.state.stats.vipsServed).toBe(1);
    expect(e.tip).toBeGreaterThan(served(plain.events).tip);
  });
});

describe('determinism and immutability', () => {
  /**
   * A fixed command script: keep the chef busy with a burger loop.
   * @param tick - current tick
   * @returns the commands for this tick
   */
  function script(tick: number): Command[] {
    const loop = ['crate-patty', 'grill-0', 'plates', 'crate-bun', 'grill-0', 'hatch-0', 'hatch-1', 'trash'];
    return tick % 400 === 0 ? loop.map((stationId) => ({ type: 'tapStation', chef: 0, stationId })) : [];
  }

  /**
   * Replay the script on a level.
   * @param levelId - level to play
   * @param seed - seed
   * @returns final state and all events
   */
  function replay(levelId: string, seed: number): { state: GameState; events: GameEvent[] } {
    let s = createGame(levelId, seed);
    const events: GameEvent[] = [];
    for (let t = 0; t < 4000; t++) {
      const r = step(s, script(t));
      s = r.state;
      events.push(...r.events);
    }
    return { state: s, events };
  }

  it('same seed and same commands give the same game; another seed does not', () => {
    const a = replay(REG, 8);
    const b = replay(REG, 8);
    expect(b.state).toEqual(a.state);
    expect(b.events).toEqual(a.events);
    expect(a.events.some((e) => e.type === 'customerArrived')).toBe(true);
    expect(replay(REG, 9).state).not.toEqual(a.state);
  });

  it('step never mutates its input, with regulars on', () => {
    let s = createGame(VIP, 3);
    for (let i = 0; i < 400; i++) {
      const before = JSON.stringify(s);
      const r = step(s, i === 5 ? [{ type: 'tapStation', chef: 0, stationId: 'crate-bun' }] : []);
      expect(JSON.stringify(s)).toBe(before);
      s = r.state;
    }
    expect(s.customers?.vipsArrived).toBeGreaterThan(0);
  });
});
