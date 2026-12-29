import { describe, expect, it } from 'vitest';
import { TICKS_PER_SEC } from './constants.js';
import { createGame } from './init.js';
import { doTaps, idle, withTicket } from './testing/helpers.js';
import type { GameState } from './types.js';

/**
 * Build a plate in chef 0's hands: cook a patty, then add plain toppings from crates.
 * @param s - start state on level 3
 * @param toppings - crate ingredient ids to add besides the patty
 * @returns state with the finished plate held
 */
function buildPlate(s: GameState, toppings: string[]): GameState {
  let r = doTaps(s, ['crate-patty', 'grill-0']).state;
  r = doTaps(r, ['plates', ...toppings.map((t) => `crate-${t}`)]).state;
  r = idle(r, 5 * TICKS_PER_SEC).state;
  return doTaps(r, ['grill-0']).state;
}

describe('recipe variants (level 3)', () => {
  it('a plain burger does not satisfy a cheeseburger ticket', () => {
    const s = buildPlate(withTicket(createGame('3', 1), 'cheeseburger'), ['bun']);
    const r = doTaps(s, ['hatch-0']);
    expect(r.events.some((e) => e.type === 'rejected')).toBe(true);
    expect(r.state.chefs[0]!.held).toMatchObject({ kind: 'plate' });
  });

  it('serves the ticket the plate matches, and an out-of-order serve resets the streak', () => {
    let s = withTicket(withTicket(createGame('3', 1), 'burger'), 'cheeseburger');
    s.streak = 2;
    s = buildPlate(s, ['bun', 'cheese']);
    const r = doTaps(s, ['hatch-0']);
    const served = r.events.find((e) => e.type === 'served');
    expect(served).toMatchObject({ inOrder: false, multiplier: 1 });
    expect(r.state.streak).toBe(0);
    expect(r.state.tickets.map((t) => t.recipeId)).toEqual(['burger']);
  });

  it('topping order on the plate does not matter', () => {
    const s = buildPlate(withTicket(createGame('3', 1), 'cheeseburger'), ['cheese', 'bun']);
    const r = doTaps(s, ['hatch-0']);
    expect(r.events.find((e) => e.type === 'served')).toMatchObject({ inOrder: true });
  });
});
