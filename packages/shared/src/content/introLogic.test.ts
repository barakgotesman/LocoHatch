import { describe, expect, it } from 'vitest';
import { INGREDIENTS } from './ingredients.js';
import { introCards, introKey, missingIntros, newInLevel } from './introLogic.js';
import { INTRO_LESSONS, INTRO_MAX_STEPS, INTRO_TOKENS } from './introLessons.js';
import { LEVEL_ORDER } from './levels.js';
import { RECIPES } from './recipes.js';
import type { StationKind } from './types.js';

const STATION_KINDS: readonly StationKind[] = [
  'crate',
  'sauce',
  'sink',
  'counter',
  'grill',
  'fryer',
  'toaster',
  'oven',
  'tap',
  'blender',
  'pizzaTable',
  'generator',
  'fuseBox',
  'board',
  'plateRack',
  'hatch',
  'trash',
  'extinguisher',
  'cart',
];

/**
 * New elements of a level as sorted keys, so assertions ignore order.
 * @param levelId - level id
 * @returns sorted "kind:id" keys
 */
function newKeys(levelId: string): string[] {
  return newInLevel(levelId).map(introKey).sort();
}

describe('newInLevel', () => {
  it('level 1 introduces the basics', () => {
    expect(newKeys('1')).toEqual(
      [
        'recipe:burger',
        'ingredient:bun',
        'ingredient:patty',
        'station:hatch',
        'station:crate',
        'station:plateRack',
        'station:grill',
        'station:counter',
        'station:trash',
      ].sort(),
    );
  });

  it('level 2 introduces the board, lettuce, tomato and their burgers', () => {
    expect(newKeys('2')).toEqual(
      ['recipe:lettuceBurger', 'recipe:tomatoBurger', 'ingredient:lettuce', 'ingredient:tomato', 'station:board'].sort(),
    );
  });

  it('level 3 introduces cheese and its dishes', () => {
    expect(newKeys('3')).toEqual(['recipe:cheeseburger', 'recipe:deluxe', 'ingredient:cheese'].sort());
  });

  it('level 4 introduces the fryer and fries', () => {
    expect(newKeys('4')).toEqual(['recipe:fries', 'ingredient:fries', 'station:fryer'].sort());
  });
});

describe('levels 5 and 6', () => {
  it('level 5 introduces the tap, sauce, onion and lemonade dishes', () => {
    expect(newKeys('5')).toEqual(
      [
        'recipe:onionBurger',
        'recipe:specialBurger',
        'recipe:lemonade',
        'recipe:burgerAndLemonade',
        'ingredient:onion',
        'ingredient:sauce',
        'ingredient:lemonade',
        'station:sauce',
        'station:tap',
      ].sort(),
    );
  });

  it('level 6 introduces the toaster, blender, steak, salad and shakes', () => {
    expect(newKeys('6')).toEqual(
      [
        'recipe:steakBurger',
        'recipe:salad',
        'recipe:strawberryShake',
        'recipe:chocolateShake',
        'ingredient:toastedBun',
        'ingredient:steak',
        'ingredient:strawberryShake',
        'ingredient:chocolateShake',
        'station:toaster',
        'station:blender',
      ].sort(),
    );
  });
});

describe('introCards', () => {
  it('every new element of every level has a card', () => {
    for (const id of LEVEL_ORDER) {
      expect(missingIntros(id), `level ${id}`).toEqual([]);
      const covered = new Set<string>();
      for (const card of introCards(id)) {
        if (card.type === 'menu') card.recipes.forEach((r) => covered.add(`recipe:${r}`));
        else card.elements.forEach((e) => covered.add(introKey(e)));
      }
      expect([...covered].sort(), `level ${id}`).toEqual(newKeys(id));
    }
  });

  it('a station and the ingredients it prepares share one card', () => {
    const cards = introCards('2');
    expect(cards.map((c) => (c.type === 'menu' ? 'menu' : c.lessonId))).toEqual(['menu', 'board']);
    const board = cards[1];
    expect(board?.type === 'lesson' && board.elements.map(introKey)).toEqual([
      'station:board',
      'ingredient:lettuce',
      'ingredient:tomato',
    ]);
  });

  it('level 4 shows the fries menu card then the fryer lesson', () => {
    const cards = introCards('4');
    expect(cards[0]).toEqual({ type: 'menu', recipes: ['fries'] });
    expect(cards[1]?.type === 'lesson' && cards[1].lessonId).toBe('fryer');
    expect(cards).toHaveLength(2);
  });
});

describe('intro lesson data', () => {
  it('every step names a real station and a real item, and fits one row', () => {
    const items = new Set<string>([...Object.keys(INGREDIENTS), ...INTRO_TOKENS]);
    for (const lesson of INTRO_LESSONS) {
      expect(lesson.steps.length, lesson.id).toBeGreaterThan(0);
      expect(lesson.steps.length, lesson.id).toBeLessThanOrEqual(INTRO_MAX_STEPS);
      for (const s of lesson.steps) {
        expect(STATION_KINDS, lesson.id).toContain(s.station);
        if (s.item) expect(items.has(s.item), `${lesson.id}: ${s.item}`).toBe(true);
        if (s.holding) expect(items.has(s.holding), `${lesson.id}: ${s.holding}`).toBe(true);
      }
    }
  });

  it('lessons only teach elements that exist', () => {
    for (const lesson of INTRO_LESSONS) {
      for (const e of lesson.teaches) {
        if (e.kind === 'station') expect(STATION_KINDS).toContain(e.id);
        if (e.kind === 'ingredient') expect(INGREDIENTS[e.id], e.id).toBeDefined();
        if (e.kind === 'recipe') expect(RECIPES[e.id], e.id).toBeDefined();
      }
    }
  });
});
