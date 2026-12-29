import { describe, expect, it } from 'vitest';
import { INGREDIENTS } from '../content/ingredients.js';
import type { LevelDef, StationDef } from '../content/types.js';
import { TICKS_PER_SEC } from './constants.js';
import { createGame } from './init.js';
import { step } from './step.js';
import type { GameState } from './types.js';
import { doTaps, idle, registerTestLevel } from './testing/helpers.js';

/**
 * Tests for the multi-step recipe model: ingredient chains, combine machines, the toaster and the
 * sauce dispenser. They run on a hand-built kitchen so they do not depend on any campaign level.
 */

// A chain: knife work first, then the fryer. Registered here only; no campaign level uses it yet.
INGREDIENTS['wedge'] = {
  id: 'wedge',
  name: 'Wedge',
  steps: [
    { kind: 'chop', chopSec: 1 },
    { kind: 'cook', station: 'fryer', cookSec: 4, burnSec: 8, perfectSec: 1 },
  ],
};

const stations: StationDef[] = [
  { id: 'hatch-0', kind: 'hatch', pos: { x: 3, y: 0 } },
  { id: 'crate-wedge', kind: 'crate', pos: { x: 0, y: 2 }, ingredient: 'wedge' },
  { id: 'board-0', kind: 'board', pos: { x: 1, y: 2 } },
  { id: 'fryer-0', kind: 'fryer', pos: { x: 2, y: 2 } },
  { id: 'plates', kind: 'plateRack', pos: { x: 3, y: 2 } },
  { id: 'toaster-0', kind: 'toaster', pos: { x: 4, y: 2 } },
  { id: 'crate-toast', kind: 'crate', pos: { x: 5, y: 2 }, ingredient: 'toastedBun' },
  { id: 'sauce', kind: 'sauce', pos: { x: 6, y: 2 }, ingredient: 'sauce' },
  { id: 'grill-0', kind: 'grill', pos: { x: 7, y: 2 } },
  { id: 'trash', kind: 'trash', pos: { x: 8, y: 2 } },
  { id: 'tap', kind: 'tap', pos: { x: 0, y: 4 } },
  { id: 'crate-cup', kind: 'crate', pos: { x: 1, y: 4 }, ingredient: 'cup' },
  { id: 'crate-lemon', kind: 'crate', pos: { x: 2, y: 4 }, ingredient: 'lemon' },
  { id: 'board-1', kind: 'board', pos: { x: 3, y: 4 } },
  { id: 'blender', kind: 'blender', pos: { x: 5, y: 4 } },
  { id: 'crate-ice', kind: 'crate', pos: { x: 6, y: 4 }, ingredient: 'iceCream' },
  { id: 'crate-straw', kind: 'crate', pos: { x: 7, y: 4 }, ingredient: 'strawberry' },
  { id: 'crate-patty', kind: 'crate', pos: { x: 8, y: 4 }, ingredient: 'patty' },
];

const LEVEL: LevelDef = registerTestLevel({
  id: 'test-multistep',
  name: 'Test kitchen',
  cols: 9,
  rows: 6,
  stations,
  chefSpawns: [{ x: 4, y: 3 }],
  durationSec: 600,
  recipes: ['burger', 'specialBurger', 'lemonade'],
  patienceSec: 600,
  firstTicketSec: 600,
  spawnIntervalSec: 600,
  rushSec: 0,
  rushSpawnIntervalSec: 600,
  maxOpenTickets: 1,
  starScores: [1, 2, 3],
});

/** A fresh game on the test kitchen. */
function fresh(): GameState {
  return createGame(LEVEL.id, 1);
}

describe('ingredient chains', () => {
  it('refuses heat before the knife step, then accepts it after', () => {
    const early = doTaps(fresh(), ['crate-wedge', 'fryer-0']);
    expect(early.events).toContainEqual({ type: 'blocked', chef: 0, reason: 'invalid' });

    // Chop on the board (the chef stays until done), pick it up, fry it.
    let s = doTaps(fresh(), ['crate-wedge', 'board-0']).state;
    expect(s.stations['board-0']!.thing).toMatchObject({ item: { chopped: true, stage: 1 } });
    s = doTaps(s, ['board-0', 'fryer-0']).state;
    expect(s.stations['fryer-0']!.thing).toMatchObject({ item: { chopped: true, cook: 'raw', stage: 1 } });
    s = idle(s, 4 * TICKS_PER_SEC).state;
    expect(s.stations['fryer-0']!.thing).toMatchObject({ item: { cook: 'cooked', stage: 2 } });
  });

  it('will not plate a chopped but still raw chain item', () => {
    let s = doTaps(fresh(), ['crate-wedge', 'board-0']).state;
    s = doTaps(s, ['plates', 'board-0']).state;
    expect(s.chefs[0]!.held).toMatchObject({ kind: 'plate', items: [] });
    expect(s.stations['board-0']!.thing).not.toBeNull();
  });

  it('burns like any cooked item once the window passes', () => {
    let s = doTaps(fresh(), ['crate-wedge', 'board-0']).state;
    s = doTaps(s, ['board-0', 'fryer-0']).state;
    s = idle(s, 8 * TICKS_PER_SEC).state;
    expect(s.stations['fryer-0']!.thing).toMatchObject({ item: { cook: 'burnt' } });
  });

  it('single-step ingredients never grow a stage field', () => {
    let s = doTaps(fresh(), ['crate-patty', 'grill-0']).state;
    s = idle(s, 6 * TICKS_PER_SEC).state;
    const item = (s.stations['grill-0']!.thing as unknown as { item: Record<string, unknown> }).item;
    expect(item['cook']).toBe('cooked');
    expect('stage' in item).toBe(false);
  });
});

describe('toaster and sauce', () => {
  it('toasts a bun on its own clock and burns it later; the grill refuses it', () => {
    expect(doTaps(fresh(), ['crate-toast', 'grill-0']).events).toContainEqual({ type: 'blocked', chef: 0, reason: 'invalid' });
    let s = doTaps(fresh(), ['crate-toast', 'toaster-0']).state;
    s = idle(s, 3.5 * TICKS_PER_SEC).state;
    expect(s.stations['toaster-0']!.thing).toMatchObject({ item: { id: 'toastedBun', cook: 'cooked' } });
    s = idle(s, 3.5 * TICKS_PER_SEC).state;
    expect(s.stations['toaster-0']!.thing).toMatchObject({ item: { cook: 'burnt' } });
  });

  it('a sauce dispenser puts sauce straight on a plate, or into empty hands', () => {
    let s = doTaps(fresh(), ['plates', 'sauce']).state;
    expect(s.chefs[0]!.held).toMatchObject({ kind: 'plate', items: [{ id: 'sauce' }] });
    s = doTaps(fresh(), ['sauce']).state;
    expect(s.chefs[0]!.held).toMatchObject({ kind: 'ingredient', item: { id: 'sauce' } });
  });
});

describe('attended machine (tap)', () => {
  /** Cup and chopped lemon loaded, chef at the tap with empty hands, work not started. */
  function loadedTap(): GameState {
    let s = doTaps(fresh(), ['crate-cup', 'tap']).state;
    s = doTaps(s, ['crate-lemon', 'board-1']).state;
    // Chopped: pick it up. The next tap (on the tap) would place it and start the work.
    s = doTaps(s, ['board-1']).state;
    expect(s.chefs[0]!.held).toMatchObject({ item: { id: 'lemon', chopped: true } });
    return s;
  }

  it('refuses an unprepared input and anything the machine cannot use', () => {
    const raw = doTaps(fresh(), ['crate-lemon', 'tap']);
    expect(raw.events).toContainEqual({ type: 'blocked', chef: 0, reason: 'invalid' });
    const wrong = doTaps(fresh(), ['crate-patty', 'tap']);
    expect(wrong.events).toContainEqual({ type: 'blocked', chef: 0, reason: 'invalid' });
  });

  it('works only while the chef stays, pauses when the queue is cleared, then finishes', () => {
    let s = loadedTap();
    let r = step(s, [{ type: 'tapStation', chef: 0, stationId: 'tap' }]);
    s = r.state;
    // Walk there and place the lemon; the work starts and the chef is held at the tap.
    const events = [...r.events];
    for (let i = 0; i < 200 && !events.some((e) => e.type === 'workStarted'); i++) {
      r = step(s, []);
      s = r.state;
      events.push(...r.events);
    }
    expect(events).toContainEqual({ type: 'workStarted', stationId: 'tap' });
    s = idle(s, 10).state;
    const midway = s.stations['tap']!.progressTicks;
    expect(midway).toBeGreaterThan(0);
    // Walk away: progress freezes.
    s = step(s, [{ type: 'clearQueue', chef: 0 }]).state;
    s = idle(s, 60).state;
    expect(s.stations['tap']!.progressTicks).toBe(midway);
    expect(s.stations['tap']!.thing).toBeNull();
    // Come back: it finishes and a lemonade waits in the tap.
    const done = doTaps(s, ['tap']);
    expect(done.events).toContainEqual({ type: 'workDone', stationId: 'tap' });
    expect(done.state.stations['tap']!.thing).toMatchObject({ item: { id: 'lemonade' } });
    expect(done.state.stations['tap']!.inputs).toEqual([]);
    // Take it, or plate it from the tap.
    const plated = doTaps(done.state, ['plates', 'tap']);
    expect(plated.state.chefs[0]!.held).toMatchObject({ kind: 'plate', items: [{ id: 'lemonade' }] });
  });

  it('gives a wrong input back to an empty hand', () => {
    let s = doTaps(fresh(), ['crate-cup', 'tap']).state;
    expect(s.stations['tap']!.inputs).toHaveLength(1);
    s = doTaps(s, ['tap']).state;
    expect(s.stations['tap']!.inputs).toHaveLength(0);
    expect(s.chefs[0]!.held).toMatchObject({ item: { id: 'cup' } });
  });
});

describe('unattended machine (blender)', () => {
  /** Ice cream and chopped strawberry loaded into the blender; chef free. */
  function blending(): GameState {
    let s = doTaps(fresh(), ['crate-ice', 'blender']).state;
    s = doTaps(s, ['crate-straw', 'board-1']).state;
    s = doTaps(s, ['board-1', 'blender']).state;
    return s;
  }

  it('runs by itself while the chef walks away, and the product waits', () => {
    let s = blending();
    expect(s.stations['blender']!.progressTicks).toBeGreaterThanOrEqual(0);
    expect(s.stations['blender']!.thing).toBeNull();
    const r = idle(s, 4 * TICKS_PER_SEC);
    expect(r.events).toContainEqual({ type: 'workDone', stationId: 'blender' });
    s = r.state;
    expect(s.stations['blender']!.thing).toMatchObject({ item: { id: 'strawberryShake' } });
    // Nothing burns: it just waits.
    s = idle(s, 30 * TICKS_PER_SEC).state;
    expect(s.stations['blender']!.thing).toMatchObject({ item: { id: 'strawberryShake', cook: 'raw' } });
  });

  it('is deterministic: the same commands replay to the same state', () => {
    const a = blending();
    const b = blending();
    expect(JSON.stringify(idle(a, 100).state)).toBe(JSON.stringify(idle(b, 100).state));
  });

  it('refuses a cup and will not take a second batch while the shake is waiting', () => {
    expect(doTaps(fresh(), ['crate-cup', 'blender']).events).toContainEqual({ type: 'blocked', chef: 0, reason: 'invalid' });
    let s = idle(blending(), 4 * TICKS_PER_SEC).state;
    s = doTaps(s, ['crate-ice', 'blender']).state;
    // Hands full of ice cream, the shake still inside: refused, nothing lost.
    expect(s.chefs[0]!.held).toMatchObject({ item: { id: 'iceCream' } });
    expect(s.stations['blender']!.thing).toMatchObject({ item: { id: 'strawberryShake' } });
  });
});
