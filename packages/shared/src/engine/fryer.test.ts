import { describe, expect, it } from 'vitest';
import { getIngredient } from '../content/ingredients.js';
import { TICKS_PER_SEC } from './constants.js';
import { createGame } from './init.js';
import { doTaps, idle, withTicket } from './testing/helpers.js';

const FRY = getIngredient('fries').cook!;

describe('fryer (level 4)', () => {
  it('refuses a patty, and the grill refuses fries', () => {
    const patty = doTaps(createGame('4', 1), ['crate-patty', 'fryer-0']);
    expect(patty.events).toContainEqual({ type: 'blocked', chef: 0, reason: 'invalid' });
    const fries = doTaps(createGame('4', 1), ['crate-fries', 'grill-0']);
    expect(fries.events).toContainEqual({ type: 'blocked', chef: 0, reason: 'invalid' });
  });

  it('runs alongside the grill: two timers, each finishing on its own clock', () => {
    let s = doTaps(createGame('4', 1), ['crate-fries', 'fryer-0']).state;
    s = doTaps(s, ['crate-patty', 'grill-0']).state;
    const r = idle(s, FRY.cookSec * TICKS_PER_SEC);
    const cooked = r.events.filter((e) => e.type === 'cooked').map((e) => (e.type === 'cooked' ? e.stationId : ''));
    // The patty went on later but cooks faster, so both finish within the fries' cook time.
    expect(cooked).toEqual(expect.arrayContaining(['grill-0', 'fryer-0']));
    const burnt = idle(r.state, (FRY.burnSec - FRY.cookSec) * TICKS_PER_SEC);
    expect(burnt.state.stations['fryer-0']!.thing).toMatchObject({ item: { cook: 'burnt' } });
  });

  it('serves fries plated straight from the fryer', () => {
    let s = withTicket(createGame('4', 1), 'fries');
    s = doTaps(s, ['crate-fries', 'fryer-0', 'plates']).state;
    while (s.stations['fryer-0']!.progressTicks < FRY.cookSec * TICKS_PER_SEC) s = idle(s, 1).state;
    s = doTaps(s, ['fryer-0']).state;
    expect(s.chefs[0]!.held).toMatchObject({ kind: 'plate', items: [{ id: 'fries', cook: 'cooked' }] });
    const r = doTaps(s, ['hatch-1']);
    expect(r.events.find((e) => e.type === 'served')).toMatchObject({ inOrder: true });
  });
});
