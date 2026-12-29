import { describe, expect, it } from 'vitest';
import { TICKS_PER_SEC } from './constants.js';
import { createGame } from './init.js';
import { step } from './step.js';
import { doTaps, idle, withTicket } from './testing/helpers.js';

const LETTUCE_TICKS = 2 * TICKS_PER_SEC;

describe('cutting board', () => {
  it('chops an ingredient while the chef stays, then the queue moves on', () => {
    const r = doTaps(createGame('2', 1), ['crate-lettuce', 'board-0']);
    const board = r.state.stations['board-0']!;
    expect(board.thing).toMatchObject({ kind: 'ingredient', item: { id: 'lettuce', chopped: true } });
    expect(board.progressTicks).toBe(LETTUCE_TICKS);
    expect(r.events).toContainEqual({ type: 'chopStarted', chef: 0, stationId: 'board-0' });
    expect(r.events).toContainEqual({ type: 'chopped', stationId: 'board-0' });
    expect(r.state.chefs[0]!.held).toBeNull();
  });

  it('pauses when the chef walks away and resumes on the next tap', () => {
    let s = doTaps(createGame('2', 1), ['crate-lettuce']).state;
    s = step(s, [{ type: 'tapStation', chef: 0, stationId: 'board-0' }]).state;
    // Walk there and chop for a little while, then long-press to stop.
    while (s.stations['board-0']!.progressTicks < 10) s = idle(s, 1).state;
    s = step(s, [{ type: 'clearQueue', chef: 0 }]).state;
    const paused = s.stations['board-0']!.progressTicks;
    s = idle(s, 3 * TICKS_PER_SEC).state;
    expect(s.stations['board-0']!.progressTicks).toBe(paused);
    expect(s.stations['board-0']!.thing).toMatchObject({ item: { chopped: false } });

    s = doTaps(s, ['board-0']).state;
    expect(s.stations['board-0']!.thing).toMatchObject({ item: { chopped: true } });
  });

  it('only takes raw choppable ingredients, and needs empty hands to chop', () => {
    const bun = doTaps(createGame('2', 1), ['crate-bun', 'board-0']);
    expect(bun.events).toContainEqual({ type: 'blocked', chef: 0, reason: 'invalid' });

    let s = doTaps(createGame('2', 1), ['crate-lettuce']).state;
    s = step(s, [{ type: 'tapStation', chef: 0, stationId: 'board-0' }]).state;
    while (s.stations['board-0']!.progressTicks < 5) s = idle(s, 1).state;
    s = step(s, [{ type: 'clearQueue', chef: 0 }]).state;
    s = idle(s, 5).state;
    const full = doTaps(s, ['crate-bun', 'board-0']);
    expect(full.events).toContainEqual({ type: 'blocked', chef: 0, reason: 'handsFull' });
  });

  it('will not plate unchopped food, but plates chopped food straight from the board', () => {
    const raw = doTaps(createGame('2', 1), ['plates', 'counter-0', 'crate-tomato']);
    const refused = doTaps(raw.state, ['counter-0']);
    expect(refused.events).toContainEqual({ type: 'blocked', chef: 0, reason: 'cantPlate' });

    let s = doTaps(createGame('2', 1), ['crate-tomato', 'board-1']).state;
    s = doTaps(s, ['plates', 'board-1']).state;
    expect(s.chefs[0]!.held).toMatchObject({ kind: 'plate', items: [{ id: 'tomato', chopped: true }] });
    expect(s.stations['board-1']!.thing).toBeNull();
  });

  it('serves a lettuce burger built from grill, crate and board', () => {
    let s = withTicket(createGame('2', 1), 'lettuceBurger');
    // Chop first, then start the patty: on a wide truck a patty put down first would burn while
    // the chef is away at the board, and this test is about the mechanics, not the walking.
    s = doTaps(s, ['crate-lettuce', 'board-0']).state;
    s = doTaps(s, ['crate-patty', 'grill-0']).state;
    s = doTaps(s, ['plates', 'board-0', 'crate-bun']).state;
    while (s.stations['grill-0']!.thing?.kind === 'ingredient' && s.stations['grill-0']!.thing.item.cook === 'raw') {
      s = idle(s, 1).state;
    }
    s = doTaps(s, ['grill-0']).state;
    const r = doTaps(s, ['hatch-0']);
    expect(r.events.find((e) => e.type === 'served')).toMatchObject({ inOrder: true });
    expect(r.state.score).toBeGreaterThanOrEqual(140);
  });
});
