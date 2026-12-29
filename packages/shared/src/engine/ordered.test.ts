import { describe, expect, it } from 'vitest';
import { LEVEL_LIST } from '../content/levels.js';
import { RECIPES } from '../content/recipes.js';
import type { LevelDef, StationDef } from '../content/types.js';
import { canAddLayer, matchesOrder } from './layers.js';
import { createGame } from './init.js';
import { ticketAccepts } from './tickets.js';
import type { GameEvent, GameState, IngredientItem } from './types.js';
import { doTaps, registerTestLevel, withTicket } from './testing/helpers.js';

/**
 * Ordered assembly: a recipe with `ordered: true` is built layer by layer, and a wrong layer is
 * refused with `blocked: invalid` plus a `layerRejected` event. Hand-built kitchen, so no campaign
 * level is involved. Dishes use ingredients that need no preparation: bun, cheese, sauce.
 */

RECIPES['testStack'] = { id: 'testStack', name: 'Test stack', items: ['bun', 'cheese', 'sauce'], value: 100, ordered: true, order: ['bun', 'cheese', 'sauce'] };

const stations: StationDef[] = [
  { id: 'hatch-0', kind: 'hatch', pos: { x: 2, y: 0 } },
  { id: 'plates', kind: 'plateRack', pos: { x: 0, y: 2 } },
  { id: 'crate-bun', kind: 'crate', pos: { x: 1, y: 2 }, ingredient: 'bun' },
  { id: 'crate-cheese', kind: 'crate', pos: { x: 2, y: 2 }, ingredient: 'cheese' },
  { id: 'sauce', kind: 'sauce', pos: { x: 3, y: 2 }, ingredient: 'sauce' },
  { id: 'counter-0', kind: 'counter', pos: { x: 4, y: 2 } },
  { id: 'trash', kind: 'trash', pos: { x: 5, y: 2 } },
];

registerTestLevel({
  id: 'test-ordered',
  name: 'Ordered kitchen',
  cols: 7,
  rows: 5,
  stations,
  chefSpawns: [{ x: 2, y: 3 }],
  durationSec: 600,
  recipes: ['testStack'],
  patienceSec: 600,
  firstTicketSec: 600,
  spawnIntervalSec: 600,
  rushSec: 0,
  rushSpawnIntervalSec: 600,
  maxOpenTickets: 1,
  starScores: [1, 2, 3],
} satisfies LevelDef);

/**
 * Plate the given dispenser stations in order onto a plate taken from the rack.
 * @param s - state
 * @param ids - dispenser stations to tap with the plate in hand
 * @returns the state and every event
 */
function build(s: GameState, ids: string[]): { state: GameState; events: GameEvent[] } {
  // The queue holds three taps, so send them in chunks.
  const first = doTaps(s, ['plates', ...ids.slice(0, 2)]);
  const rest = ids.slice(2);
  if (rest.length === 0) return first;
  const more = doTaps(first.state, rest);
  return { state: more.state, events: [...first.events, ...more.events] };
}

/**
 * The item ids on the held plate.
 * @param s - state
 * @returns ids, bottom first
 */
function plateIds(s: GameState): string[] {
  const held = s.chefs[0]!.held;
  return held?.kind === 'plate' ? held.items.map((i) => i.id) : [];
}

describe('ordered assembly', () => {
  it('accepts the layers in order and serves the dish', () => {
    const s0 = withTicket(createGame('test-ordered', 1), 'testStack');
    const built = build(s0, ['crate-bun', 'crate-cheese', 'sauce']);
    expect(plateIds(built.state)).toEqual(['bun', 'cheese', 'sauce']);
    expect(built.events.some((e) => e.type === 'layerRejected')).toBe(false);
    const served = doTaps(built.state, ['hatch-0']);
    expect(JSON.stringify(served.events)).toContain('served');
  });

  it('refuses a wrong layer with blocked invalid and a layerRejected event, and leaves the plate alone', () => {
    const s0 = withTicket(createGame('test-ordered', 1), 'testStack');
    const r = build(s0, ['crate-bun', 'sauce']);
    expect(plateIds(r.state)).toEqual(['bun']);
    expect(r.events).toContainEqual({ type: 'blocked', chef: 0, reason: 'invalid' });
    expect(r.events).toContainEqual({ type: 'layerRejected', chef: 0, stationId: 'sauce', ingredient: 'sauce' });
  });

  it('refuses a wrong layer that comes from a counter too', () => {
    const s0 = withTicket(createGame('test-ordered', 1), 'testStack');
    // Put a sauce on the counter, then try to plate it over a bun.
    const a = doTaps(s0, ['sauce', 'counter-0']);
    const b = doTaps(a.state, ['plates', 'crate-bun', 'counter-0']);
    expect(plateIds(b.state)).toEqual(['bun']);
    expect(b.events.some((e) => e.type === 'layerRejected')).toBe(true);
    expect(b.state.stations['counter-0']!.thing).not.toBeNull();
  });

  it('lets the chef recover by trashing the plate and starting again', () => {
    const s0 = withTicket(createGame('test-ordered', 1), 'testStack');
    const wrong = build(s0, ['crate-bun', 'sauce']);
    const plates = wrong.state.plates;
    const reset = doTaps(wrong.state, ['trash']);
    expect(reset.state.chefs[0]!.held).toBeNull();
    expect(reset.state.plates).toBe(plates + 1);
    const again = build(reset.state, ['crate-bun', 'crate-cheese', 'sauce']);
    expect(plateIds(again.state)).toEqual(['bun', 'cheese', 'sauce']);
  });

  it('never serves a plate whose layers are the right ones in the wrong order', () => {
    const item = (id: string): IngredientItem => ({ id, cook: 'raw', perfect: false, chopped: false });
    const ticket = { id: 1, recipeId: 'testStack', patienceTicks: 10, remainingTicks: 10 };
    expect(ticketAccepts(ticket, ['bun', 'cheese', 'sauce'].map(item))).toBe(true);
    expect(ticketAccepts(ticket, ['bun', 'sauce', 'cheese'].map(item))).toBe(false);
    expect(ticketAccepts(ticket, ['bun', 'cheese'].map(item))).toBe(false);
    expect(matchesOrder(RECIPES['testStack']!, ['cheese', 'bun', 'sauce'].map(item))).toBe(false);
  });

  it('is deterministic: the same seed and commands, with refused layers in them, replay identically', () => {
    const run = (): string => {
      const s0 = withTicket(createGame('test-ordered', 7), 'testStack');
      const r = build(s0, ['crate-bun', 'sauce', 'crate-cheese', 'sauce']);
      return JSON.stringify({ state: r.state, events: r.events });
    };
    expect(run()).toBe(run());
  });

  it('does not touch levels without an ordered dish', () => {
    const level1 = LEVEL_LIST[0]!;
    expect(canAddLayer(level1, [], 'patty')).toBe(true);
    expect(canAddLayer(level1, [{ id: 'bun', cook: 'raw', perfect: false, chopped: false }], 'patty')).toBe(true);
    // A second copy of what a dish lists once is refused on every level, not only ordered ones.
    expect(canAddLayer(level1, [{ id: 'bun', cook: 'raw', perfect: false, chopped: false }], 'bun')).toBe(false);
  });
});

describe('ordered recipes in the campaign', () => {
  it('declare an order that is a permutation of their items', () => {
    for (const recipe of Object.values(RECIPES).filter((r) => r.ordered)) {
      expect([...(recipe.order ?? [])].sort(), recipe.id).toEqual([...recipe.items].sort());
    }
  });

  it('on a menu with sabich, a falafel pita still takes its layers in any order', () => {
    const l11 = LEVEL_LIST.find((l) => l.recipes.includes('sabich'))!;
    const it = (id: string): IngredientItem => ({ id, cook: 'cooked', perfect: false, chopped: false });
    expect(canAddLayer(l11, [it('pita'), it('hummus')], 'falafel')).toBe(true);
    expect(canAddLayer(l11, [it('pita')], 'falafel')).toBe(true);
    // Eggplant right after pita is neither a sabich start nor a falafel pita part.
    expect(canAddLayer(l11, [it('pita')], 'eggplant')).toBe(false);
    expect(canAddLayer(l11, [it('pita'), it('hummus'), it('eggplant')], 'tahini')).toBe(false);
    expect(canAddLayer(l11, [it('pita'), it('hummus'), it('eggplant')], 'egg')).toBe(true);
  });
});
